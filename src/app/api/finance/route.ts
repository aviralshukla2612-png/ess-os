import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { invoiceCreateSchema, parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER"], "finance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const statusFilter = searchParams.get("status") || "ALL";
    const search = (searchParams.get("search") || "").trim();
    const now = new Date();

    const where: any = {};
    if (statusFilter === "OVERDUE") {
      where.OR = [
        { status: "OVERDUE" },
        { status: "UNPAID", dueDate: { lt: now } },
      ];
    } else if (statusFilter !== "ALL") {
      where.status = statusFilter;
    }

    if (search) {
      const searchCond = [
        { invoiceNumber: { contains: search } },
        { client: { companyName: { contains: search } } },
        { project: { name: { contains: search } } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }];
        delete where.OR;
      } else {
        where.OR = searchCond;
      }
    }

    const [total, invoices, allInvoicesForMetrics, pipelineAggregation] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { issueDate: "desc" },
        include: {
          client: { select: { id: true, companyName: true } },
          project: { select: { id: true, name: true, projectNumber: true } },
        },
      }),
      prisma.invoice.findMany({
        select: { status: true, grandTotal: true, dueDate: true },
      }),
      prisma.lead.aggregate({
        where: { status: { notIn: ["LOST", "WON"] } },
        _sum: { expectedValue: true },
      }),
    ]);

    let totalBilling = 0;
    let paidBilling = 0;
    let pendingBilling = 0;
    let overdueBilling = 0;

    for (const inv of allInvoicesForMetrics) {
      if (inv.status === "CANCELLED") continue;
      const amt = inv.grandTotal || 0;
      totalBilling += amt;
      if (inv.status === "PAID") {
        paidBilling += amt;
      } else if (inv.status === "OVERDUE" || (inv.status === "UNPAID" && new Date(inv.dueDate) < now)) {
        overdueBilling += amt;
      } else {
        pendingBilling += amt;
      }
    }

    const formattedInvoices = invoices.map((inv) => {
      const effectiveStatus =
        inv.status === "UNPAID" && new Date(inv.dueDate) < now ? "OVERDUE" : inv.status;
      let title = `Invoice ${inv.invoiceNumber}`;
      try {
        const items = JSON.parse(inv.itemsJson || "[]");
        if (Array.isArray(items) && items[0]?.description) {
          title = items[0].description;
        }
      } catch {
        // Use fallback title
      }

      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title,
        companyName: inv.client.companyName,
        client: inv.client,
        project: inv.project,
        projectName: inv.project.name,
        amount: inv.totalAmount,
        taxAmount: inv.taxAmount,
        grandTotal: inv.grandTotal,
        issueDate: inv.issueDate.toISOString(),
        dueDate: inv.dueDate.toISOString(),
        status: effectiveStatus,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        invoices: formattedInvoices,
        metrics: {
          totalBilling: Math.round(totalBilling * 100) / 100,
          paidBilling: Math.round(paidBilling * 100) / 100,
          pendingBilling: Math.round(pendingBilling * 100) / 100,
          overdueBilling: Math.round(overdueBilling * 100) / 100,
          pipelineValue: Math.round((pipelineAggregation._sum.expectedValue || 0) * 100) / 100,
        },
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      },
    });
  } catch (error) {
    console.error("GET /api/finance error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch financial data" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "finance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = invoiceCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid invoice payload" },
        { status: 400 }
      );
    }

    const { projectId, title, amount, taxRate, dueDate, notes } = parsed.data;
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, clientId: true, name: true },
    });

    if (!project) {
      return NextResponse.json({ success: false, error: "Selected project not found" }, { status: 404 });
    }

    // Integer-paise rounding to avoid IEEE-754 drift
    const amountPaise = Math.round(amount * 100);
    const taxPaise = Math.round((amountPaise * taxRate) / 100);
    const grandTotalPaise = amountPaise + taxPaise;

    const totalAmount = amountPaise / 100;
    const taxAmount = taxPaise / 100;
    const grandTotal = grandTotalPaise / 100;

    const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

    const created = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.create({
        data: {
          invoiceNumber,
          projectId: project.id,
          clientId: project.clientId,
          dueDate: dueDate!,
          totalAmount,
          taxAmount,
          grandTotal,
          status: "UNPAID",
          itemsJson: JSON.stringify([{ description: title, amount: totalAmount, notes: notes || undefined }]),
        },
        include: {
          client: { select: { id: true, companyName: true } },
          project: { select: { id: true, name: true } },
        },
      });

      await tx.client.update({
        where: { id: project.clientId },
        data: {
          totalBusiness: { increment: grandTotal },
          outstandingBalance: { increment: grandTotal },
        },
      });

      return inv;
    });

    await logActivityEvent({
      eventType: "INVOICE_CREATED",
      actorId: authRes.id,
      entityType: "INVOICE",
      entityId: created.id,
      clientId: project.clientId,
      projectId: project.id,
      metadata: { invoiceNumber, grandTotal },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/finance error:", error);
    return NextResponse.json({ success: false, error: "Failed to create invoice" }, { status: 500 });
  }
}
