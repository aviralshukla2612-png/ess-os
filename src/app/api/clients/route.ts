import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { clientSchema, parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const search = (searchParams.get("search") || "").trim();

    const where: any = {};
    if (authRes.activeRole === "SALES") {
      where.createdById = authRes.id;
    }
    if (search) {
      where.OR = [
        { companyName: { contains: search } },
        { clientNumber: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    const [total, clients] = await Promise.all([
      prisma.client.count({ where }),
      prisma.client.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          contacts: true,
          projects: { select: { id: true, status: true, name: true, projectNumber: true } },
          invoices: { select: { id: true, grandTotal: true, status: true } },
          portalTokens: {
            where: { isActive: true, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          clientNotes: {
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 10,
          },
        },
      }),
    ]);

    const formatted = clients.map((c) => {
      const paidBilling = Math.max(0, (c.totalBusiness || 0) - (c.outstandingBalance || 0));
      return {
        id: c.id,
        clientCode: c.clientNumber,
        companyName: c.companyName,
        contactPerson: c.contacts[0]?.name || "Primary Contact",
        email: c.email,
        phone: c.phone,
        billingAddress: c.billingAddress || "",
        taxId: c.taxId || "",
        totalBilling: c.totalBusiness || 0,
        paidBilling,
        pendingBilling: c.outstandingBalance || 0,
        status: "ACTIVE",
        portalToken: c.portalTokens[0]?.token || null,
        activeProjects: c.projects.filter((p) => p.status !== "COMPLETED" && p.status !== "CANCELLED").map((p) => p.id),
        completedProjects: c.projects.filter((p) => p.status === "COMPLETED").map((p) => p.id),
        invoices: c.invoices.map((i) => i.id),
        notes: c.clientNotes.map((n) => ({
          id: n.id,
          author: n.author?.name || "Team Member",
          text: n.content,
          time: n.createdAt.toISOString(),
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/clients error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch clients" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = clientSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    const validData = parsed.data;
    const uniqueCode = `CLT-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

    const newClient = await prisma.client.create({
      data: {
        clientNumber: uniqueCode,
        companyName: validData.companyName,
        email: validData.email,
        phone: validData.phone,
        billingAddress: validData.billingAddress || null,
        taxId: validData.taxId || null,
        notes: validData.notes || null,
        totalBusiness: validData.totalBilling,
        outstandingBalance: validData.totalBilling,
        createdById: authRes.id,
        contacts: {
          create: [
            {
              name: validData.contactPerson,
              designation: "Primary Contact",
              email: validData.email,
              phone: validData.phone,
              isPrimary: true,
            },
          ],
        },
      },
      include: { contacts: true },
    });

    await logActivityEvent({
      eventType: "CLIENT_CREATED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: newClient.id,
      clientId: newClient.id,
      metadata: { clientNumber: newClient.clientNumber, companyName: newClient.companyName },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: newClient.id,
          clientCode: newClient.clientNumber,
          companyName: newClient.companyName,
          contactPerson: newClient.contacts[0]?.name || validData.contactPerson,
          email: newClient.email,
          phone: newClient.phone,
          totalBilling: newClient.totalBusiness,
          paidBilling: 0,
          pendingBilling: newClient.outstandingBalance,
          status: "ACTIVE",
          portalToken: null,
          activeProjects: [],
          completedProjects: [],
          invoices: [],
          notes: [],
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/clients error:", error);
    return NextResponse.json({ success: false, error: "Failed to create client" }, { status: 500 });
  }
}
