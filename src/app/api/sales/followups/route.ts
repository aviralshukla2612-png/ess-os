import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { parsePaginationParams, optionalDateSchema } from "@/lib/validations";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { z } from "zod";

const updateFollowupSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]),
  result: z.string().trim().max(300).optional(),
  nextAction: z.string().trim().max(300).optional(),
  nextFollowupAt: optionalDateSchema.optional(),
  nextCommunicationType: z.enum(["CALL", "MEETING", "EMAIL", "WHATSAPP", "DEMO"]).optional(),
  nextNotes: z.string().trim().max(2000).optional(),
});

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const filter = searchParams.get("status") || "ALL";
    const now = new Date();
    const { startOfDay: todayStart, endOfDay: todayEnd } = getISTDayRange();

    const baseScope: any =
      authRes.activeRole === "SALES"
        ? {
            OR: [
              { salespersonId: authRes.id },
              { lead: { assignedSalespersonId: authRes.id } },
              { lead: { createdById: authRes.id } },
            ],
          }
        : {};

    const where: any = { ...baseScope };
    if (filter === "COMPLETED") {
      where.status = "COMPLETED";
    } else if (filter === "OVERDUE") {
      where.status = "PENDING";
      where.scheduledAt = { lt: now };
    } else if (filter === "TODAY") {
      where.status = "PENDING";
      where.scheduledAt = { gte: now > todayStart ? now : todayStart, lte: todayEnd };
    } else if (filter === "UPCOMING") {
      where.status = "PENDING";
      where.scheduledAt = { gte: now };
    }

    const [total, followups, overdueCount, todayCount, upcomingCount, completedCount] =
      await Promise.all([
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
                whatsapp: true,
                interestedService: true,
                estimatedBudget: true,
                status: true,
                priority: true,
              },
            },
            salesperson: { select: { id: true, name: true } },
          },
        }),
        prisma.leadFollowup.count({
          where: { ...baseScope, status: "PENDING", scheduledAt: { lt: now } },
        }),
        prisma.leadFollowup.count({
          where: {
            ...baseScope,
            status: "PENDING",
            scheduledAt: { gte: now > todayStart ? now : todayStart, lte: todayEnd },
          },
        }),
        prisma.leadFollowup.count({
          where: { ...baseScope, status: "PENDING", scheduledAt: { gte: now } },
        }),
        prisma.leadFollowup.count({
          where: { ...baseScope, status: "COMPLETED" },
        }),
      ]);

    const formatted = followups.map((f) => {
      const sched = new Date(f.scheduledAt);
      const isOverdue = f.status === "PENDING" && sched < now;
      const isToday = !isOverdue && f.status === "PENDING" && sched >= todayStart && sched <= todayEnd;
      const computedStatus =
        f.status === "COMPLETED"
          ? "COMPLETED"
          : isOverdue
          ? "OVERDUE"
          : isToday
          ? "TODAY"
          : "UPCOMING";

      return {
        id: f.id,
        leadId: f.leadId,
        leadNumber: f.lead.leadNumber,
        clientName: f.lead.companyName || f.lead.contactPerson,
        contactPerson: f.lead.contactPerson,
        phone: f.lead.mobile,
        whatsapp: f.lead.whatsapp || null,
        projectScope: f.lead.interestedService,
        leadValue: f.lead.estimatedBudget || 0,
        leadStage: f.lead.status,
        leadPriority: f.lead.priority,
        salespersonName: f.salesperson?.name || "Sales",
        communicationType: f.communicationType,
        notes: f.notes || "",
        result: f.result || "",
        nextAction: f.nextAction || "",
        scheduledAt: sched.toISOString(),
        status: computedStatus,
        rawStatus: f.status,
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      summary: {
        overdue: overdueCount,
        today: todayCount,
        upcoming: upcomingCount,
        completed: completedCount,
      },
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/sales/followups error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch follow-ups" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = updateFollowupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid follow-up update" },
        { status: 400 }
      );
    }

    const existing = await prisma.leadFollowup.findUnique({
      where: { id: parsed.data.id },
      include: { lead: { select: { id: true, assignedSalespersonId: true, createdById: true } } },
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

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.leadFollowup.update({
        where: { id: existing.id },
        data: {
          status: parsed.data.status,
          result: parsed.data.result ?? existing.result,
          nextAction: parsed.data.nextAction ?? existing.nextAction,
          nextFollowupAt: parsed.data.nextFollowupAt ?? existing.nextFollowupAt,
        },
      });

      let nextCreated = null;
      if (parsed.data.status === "COMPLETED" && parsed.data.nextFollowupAt) {
        nextCreated = await tx.leadFollowup.create({
          data: {
            leadId: existing.leadId,
            salespersonId: authRes.id,
            scheduledAt: parsed.data.nextFollowupAt,
            communicationType: parsed.data.nextCommunicationType || "CALL",
            notes:
              parsed.data.nextNotes?.trim() ||
              parsed.data.nextAction?.trim() ||
              "Scheduled next follow-up",
            status: "PENDING",
          },
        });
        await tx.lead.update({
          where: { id: existing.leadId },
          data: { nextFollowupAt: parsed.data.nextFollowupAt },
        });
      }

      if (parsed.data.status === "COMPLETED") {
        await tx.leadActivity.create({
          data: {
            leadId: existing.leadId,
            actorId: authRes.id,
            action: "FOLLOWUP_COMPLETED",
            detailsJson: JSON.stringify({
              text: parsed.data.result
                ? `Completed ${existing.communicationType} follow-up — Outcome: ${parsed.data.result}`
                : `Completed ${existing.communicationType} follow-up`,
              author: authRes.name,
            }),
          },
        });
      }

      return { updated, nextCreated };
    });

    return NextResponse.json({ success: true, data: result.updated, nextFollowup: result.nextCreated });
  } catch (error) {
    console.error("PATCH /api/sales/followups error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update follow-up" },
      { status: 500 }
    );
  }
}
