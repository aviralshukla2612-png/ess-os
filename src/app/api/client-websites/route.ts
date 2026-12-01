import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { notifyAdmins } from "@/lib/notifications";
import { clientWebsiteCreateSchema, parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "client-websites");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const search = searchParams.get("search")?.trim() || "";
    const filter = searchParams.get("filter") || "ALL";

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const thirtyDaysFromNow = new Date(startOfToday);
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const where: any = {};

    if (search) {
      where.OR = [
        { clientName: { contains: search } },
        { mobileNumber: { contains: search } },
        { websiteLink: { contains: search } },
        { websiteDetails: { contains: search } },
      ];
    }

    if (filter === "DUE_SOON") {
      where.serverDate = { gte: startOfToday, lte: thirtyDaysFromNow };
    } else if (filter === "EXPIRED") {
      where.serverDate = { lt: startOfToday };
    } else if (filter === "ACTIVE") {
      where.OR = [
        ...(where.OR ? [{ AND: [{ OR: where.OR }, { serverDate: { gt: thirtyDaysFromNow } }] }] : [{ serverDate: { gt: thirtyDaysFromNow } }]),
      ];
      if (!search) {
        where.serverDate = { gt: thirtyDaysFromNow };
        delete where.OR;
      }
    }

    const [total, websites, revenueAgg, totalWebsites, renewalsDueSoon] = await Promise.all([
      prisma.clientWebsite.count({ where }),
      prisma.clientWebsite.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
              designation: true,
              activeRole: true,
            },
          },
        },
      }),
      prisma.clientWebsite.aggregate({
        _sum: { price: true, serverPrice: true },
      }),
      prisma.clientWebsite.count(),
      prisma.clientWebsite.count({
        where: { serverDate: { gte: startOfToday, lte: thirtyDaysFromNow } },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: websites,
      stats: {
        totalWebsites,
        totalWebsiteRevenue: revenueAgg._sum.price || 0,
        totalServerRevenue: revenueAgg._sum.serverPrice || 0,
        renewalsDueSoon,
      },
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/client-websites error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch client websites" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "client-websites");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = clientWebsiteCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid website record" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const newRecord = await prisma.clientWebsite.create({
      data: {
        clientName: data.clientName,
        mobileNumber: data.mobileNumber,
        dateOfDevelopment: data.dateOfDevelopment ?? null,
        websiteLink: data.websiteLink ?? null,
        websiteDetails: data.websiteDetails ?? null,
        price: data.price,
        serverDate: data.serverDate ?? null,
        serverPrice: data.serverPrice,
        status: data.status,
        createdById: authRes.id,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, designation: true, activeRole: true },
        },
      },
    });

    await logActivityEvent({
      eventType: "CLIENT_WEBSITE_CREATED",
      actorId: authRes.id,
      entityType: "CLIENT_WEBSITE",
      entityId: newRecord.id,
      metadata: { clientName: newRecord.clientName, price: newRecord.price },
    });

    notifyAdmins({
      title: `New Client Website: ${newRecord.clientName}`,
      message: `${authRes.name} added website details for ${newRecord.clientName}. Price: ₹${newRecord.price.toLocaleString("en-IN")}, Server: ₹${newRecord.serverPrice.toLocaleString("en-IN")}.`,
      linkUrl: "/client-websites",
      type: "WEBSITE_CREATED",
      urgency: "MEDIUM",
      metadata: { websiteId: newRecord.id, clientName: newRecord.clientName },
    }).catch(() => {});

    return NextResponse.json({ success: true, data: newRecord }, { status: 201 });
  } catch (error) {
    console.error("POST /api/client-websites error:", error);
    return NextResponse.json({ success: false, error: "Failed to save client website details" }, { status: 500 });
  }
}
