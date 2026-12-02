import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { quoteCreateSchema, parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const search = (searchParams.get("search") || "").trim();
    const status = searchParams.get("status") || "ALL";
    const leadId = (searchParams.get("leadId") || "").trim();
    const clientId = (searchParams.get("clientId") || "").trim();

    const where: any = {};
    if (authRes.activeRole === "SALES") {
      where.OR = [
        { createdById: authRes.id },
        { lead: { assignedSalespersonId: authRes.id } },
        { client: { createdById: authRes.id } },
      ];
    }
    if (status !== "ALL") where.status = status;
    if (leadId) where.leadId = leadId;
    if (clientId) where.clientId = clientId;
    if (search) {
      const searchCond = [
        { quoteNumber: { contains: search } },
        { clientName: { contains: search } },
        { title: { contains: search } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }];
        delete where.OR;
      } else {
        where.OR = searchCond;
      }
    }

    const [total, quotes] = await Promise.all([
      prisma.quote.count({ where }),
      prisma.quote.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: { select: { id: true, name: true } },
          lead: { select: { id: true, leadNumber: true, companyName: true } },
        },
      }),
    ]);

    const formatted = quotes.map((q) => {
      let items: any[] = [];
      try {
        items = JSON.parse(q.itemsJson || "[]");
      } catch {
        items = [];
      }
      return {
        id: q.id,
        quoteNumber: q.quoteNumber,
        leadId: q.leadId,
        leadNumber: q.lead?.leadNumber || null,
        clientId: q.clientId,
        clientName: q.clientName,
        title: q.title,
        items,
        subtotal: q.subtotal,
        taxRate: q.taxRate,
        taxAmount: q.taxAmount,
        grandTotal: q.grandTotal,
        status: q.status,
        validUntil: q.validUntil ? q.validUntil.toISOString() : null,
        notes: q.notes || "",
        createdBy: q.createdBy?.name || "Sales",
        createdAt: q.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/quotes error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch quotes" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = quoteCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid quote payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Verify ownership if linking to an existing Lead or Client
    if (data.leadId) {
      const lead = await prisma.lead.findUnique({
        where: { id: data.leadId },
        select: { id: true, assignedSalespersonId: true, createdById: true },
      });
      if (!lead) {
        return NextResponse.json({ success: false, error: "Linked lead not found" }, { status: 404 });
      }
      if (
        authRes.activeRole === "SALES" &&
        lead.assignedSalespersonId !== authRes.id &&
        lead.createdById !== authRes.id
      ) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }
    if (data.clientId) {
      const client = await prisma.client.findUnique({
        where: { id: data.clientId },
        select: { id: true, createdById: true },
      });
      if (!client) {
        return NextResponse.json({ success: false, error: "Linked client not found" }, { status: 404 });
      }
      if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }

    const subtotalPaise = data.items.reduce(
      (sum, item) => sum + Math.round(item.qty * item.rate * 100),
      0
    );
    const taxPaise = Math.round((subtotalPaise * data.taxRate) / 100);
    const grandTotalPaise = subtotalPaise + taxPaise;

    const quoteNumber = `QUO-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;
    const validUntil = data.validUntil ?? new Date(Date.now() + 30 * 86_400_000);

    const created = await prisma.quote.create({
      data: {
        quoteNumber,
        leadId: data.leadId || null,
        clientId: data.clientId || null,
        clientName: data.clientName,
        title: data.title,
        itemsJson: JSON.stringify(data.items),
        subtotal: subtotalPaise / 100,
        taxRate: data.taxRate,
        taxAmount: taxPaise / 100,
        grandTotal: grandTotalPaise / 100,
        status: "DRAFT",
        validUntil,
        notes: data.notes || null,
        createdById: authRes.id,
      },
    });

    if (created.leadId) {
      await prisma.leadActivity
        .create({
          data: {
            leadId: created.leadId,
            actorId: authRes.id,
            action: "QUOTE_CREATED",
            detailsJson: JSON.stringify({
              text: `Created proposal ${quoteNumber} (₹${created.grandTotal.toLocaleString("en-IN")})`,
              author: authRes.name,
              quoteId: created.id,
            }),
          },
        })
        .catch(() => {});
    }

    await logActivityEvent({
      eventType: "QUOTE_CREATED",
      actorId: authRes.id,
      entityType: "QUOTE",
      entityId: created.id,
      metadata: {
        quoteNumber,
        leadId: created.leadId,
        clientName: created.clientName,
        grandTotal: created.grandTotal,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          ...created,
          items: data.items,
          validUntil: created.validUntil?.toISOString() || null,
          createdAt: created.createdAt.toISOString(),
          createdBy: authRes.name,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/quotes error:", error);
    return NextResponse.json({ success: false, error: "Failed to create quote" }, { status: 500 });
  }
}
