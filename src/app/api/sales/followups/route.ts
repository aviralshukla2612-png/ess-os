import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { parsePaginationParams } from "@/lib/validations";
import { z } from "zod";

const updateFollowupSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]),
  result: z.string().trim().max(300).optional(),
});

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const filter = searchParams.get("status") || "ALL";
    const now = new Date();

    const where: any = {};
    if (authRes.activeRole === "SALES") {
      where.OR = [
        { salespersonId: authRes.id },
        { lead: { assignedSalespersonId: authRes.id } },
        { lead: { createdById: authRes.id } },
      ];
    }

    if (filter === "COMPLETED") {
      where.status = "COMPLETED";
    } else if (filter === "OVERDUE") {
      where.status = "PENDING";
      where.scheduledAt = { lt: now };
    } else if (filter === "UPCOMING") {
      where.status = "PENDING";
      where.scheduledAt = { gte: now };
    }

    const [total, followups] = await Promise.all([
      prisma.leadFollowup.count({ where }),
      prisma.leadFollowup.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ status: "asc" }, { scheduledAt: "asc" }],
        include: {
          lead: {
            select: {
              id: true,
              leadNumber: true,
              companyName: true,
              contactPerson: true,
              mobile: true,
              interestedService: true,
              status: true,
              priority: true,
            },
          },
          salesperson: { select: { id: true, name: true } },
        },
      }),
    ]);

    const formatted = followups.map((f) => {
      const isOverdue = f.status === "PENDING" && new Date(f.scheduledAt) < now;
      const computedStatus =
        f.status === "COMPLETED" ? "COMPLETED" : isOverdue ? "OVERDUE" : "UPCOMING";

      return {
        id: f.id,
        leadId: f.leadId,
        leadNumber: f.lead.leadNumber,
        clientName: f.lead.companyName || f.lead.contactPerson,
        contactPerson: f.lead.contactPerson,
        phone: f.lead.mobile,
        projectScope: f.lead.interestedService,
        salespersonName: f.salesperson?.name || "Sales",
        communicationType: f.communicationType,
        notes: f.notes || "",
        result: f.result || "",
        nextAction: f.nextAction || "",
        scheduledAt: f.scheduledAt.toISOString(),
        status: computedStatus,
        rawStatus: f.status,
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/sales/followups error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch follow-ups" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = updateFollowupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid follow-up update" }, { status: 400 });
    }

    const existing = await prisma.leadFollowup.findUnique({
      where: { id: parsed.data.id },
      include: { lead: { select: { assignedSalespersonId: true, createdById: true } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Follow-up not found" }, { status: 404 });
    }

    if (
      authRes.activeRole === "SALES" &&
      existing.salespersonId !== authRes.id &&
      existing.lead.assignedSalespersonId !== authRes.id &&
      existing.lead.createdById !== authRes.id
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.leadFollowup.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status,
        result: parsed.data.result ?? existing.result,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/sales/followups error:", error);
    return NextResponse.json({ success: false, error: "Failed to update follow-up" }, { status: 500 });
  }
}
