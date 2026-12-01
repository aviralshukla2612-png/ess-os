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

    const where: any = {};
    if (authRes.activeRole === "SALES") {
      where.createdById = authRes.id;
    }
    if (status !== "ALL") where.status = status;
    if (search) {
      where.OR = [
        { quoteNumber: { contains: search } },
        { clientName: { contains: search } },
        { title: { contains: search } },
      ];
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

    await logActivityEvent({
      eventType: "QUOTE_CREATED",
      actorId: authRes.id,
      entityType: "QUOTE",
      entityId: created.id,
      metadata: { quoteNumber, clientName: created.clientName, grandTotal: created.grandTotal },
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
