import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const massBreakSchema = z.object({
  action: z.enum(["START_LUNCH", "RESUME_WORK"]),
});

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "attendance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = massBreakSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid mass-break action" }, { status: 400 });
    }

    const { action } = parsed.data;
    const { startOfDay, endOfDay, dateKey } = getISTDayRange();
    const now = new Date();

    // Strictly scope to employees who have an ACTIVE OPEN shift today (IST)
    const openShifts = await prisma.attendance.findMany({
      where: {
        punchOut: null,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
        employee: { status: "ACTIVE", user: { isActive: true } },
      },
      select: {
        employeeId: true,
        employee: { select: { userId: true } },
      },
    });

    const activeEmpIds = Array.from(new Set(openShifts.map((s) => s.employeeId)));
    const empToUser = new Map(openShifts.map((s) => [s.employeeId, s.employee.userId]));

    if (activeEmpIds.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No employees currently have an active open shift today.",
        affectedCount: 0,
      });
    }

    if (action === "START_LUNCH") {
      const affectedEmpIds = await prisma.$transaction(async (tx) => {
        const activeWorkEvents = await tx.employeeStatusEvent.findMany({
          where: {
            employeeId: { in: activeEmpIds },
            endedAt: null,
            statusType: "WORKING",
            startedAt: { gte: startOfDay, lte: endOfDay },
          },
          select: { employeeId: true },
        });

        const uniqueEmpIds = Array.from(new Set(activeWorkEvents.map((e) => e.employeeId)));
        if (uniqueEmpIds.length === 0) return [];

        await tx.employeeStatusEvent.updateMany({
          where: {
            employeeId: { in: uniqueEmpIds },
            endedAt: null,
            startedAt: { gte: startOfDay, lte: endOfDay },
          },
          data: { endedAt: now },
        });

        await tx.employeeStatusEvent.createMany({
          data: uniqueEmpIds.map((empId) => ({
            employeeId: empId,
            statusType: "LUNCH",
            startedAt: now,
            notes: "Company-wide lunch break initiated by admin",
          })),
        });

        return uniqueEmpIds;
      });

      await Promise.allSettled(
        affectedEmpIds
          .map((empId) => empToUser.get(empId))
          .filter((uid): uid is string => Boolean(uid))
          .map((recipientId) =>
            createAndSendNotification({
              recipientId,
              title: "Company Lunch Break Started",
              message: "Admin has started the scheduled lunch break. Your timer has been paused.",
              type: "MASS_BREAK",
              urgency: "MEDIUM",
              linkUrl: "/attendance",
            })
          )
      );

      await logActivityEvent({
        eventType: "MASS_LUNCH_STARTED",
        actorId: authRes.id,
        entityType: "ATTENDANCE",
        entityId: dateKey,
        metadata: { affectedCount: affectedEmpIds.length },
      });

      return NextResponse.json({
        success: true,
        message: `Lunch break started for ${affectedEmpIds.length} active employee(s).`,
        affectedCount: affectedEmpIds.length,
      });
    }

    // RESUME_WORK — strictly resumes employees currently on LUNCH break today
    const affectedEmpIds = await prisma.$transaction(async (tx) => {
      const activeLunchEvents = await tx.employeeStatusEvent.findMany({
        where: {
          employeeId: { in: activeEmpIds },
          endedAt: null,
          statusType: { in: ["LUNCH", "Lunch"] },
          startedAt: { gte: startOfDay, lte: endOfDay },
        },
        select: { employeeId: true },
      });

      const uniqueEmpIds = Array.from(new Set(activeLunchEvents.map((e) => e.employeeId)));
      if (uniqueEmpIds.length === 0) return [];

      await tx.employeeStatusEvent.updateMany({
        where: {
          employeeId: { in: uniqueEmpIds },
          endedAt: null,
          statusType: { in: ["LUNCH", "Lunch"] },
          startedAt: { gte: startOfDay, lte: endOfDay },
        },
        data: { endedAt: now },
      });

      await tx.employeeStatusEvent.createMany({
        data: uniqueEmpIds.map((empId) => ({
          employeeId: empId,
          statusType: "WORKING",
          startedAt: now,
          notes: "Resumed work after company lunch break",
        })),
      });

      return uniqueEmpIds;
    });

    await Promise.allSettled(
      affectedEmpIds
        .map((empId) => empToUser.get(empId))
        .filter((uid): uid is string => Boolean(uid))
        .map((recipientId) =>
          createAndSendNotification({
            recipientId,
            title: "Lunch Break Ended — Work Resumed",
            message: "Company lunch break has ended and your active work timer has resumed.",
            type: "MASS_RESUME",
            urgency: "MEDIUM",
            linkUrl: "/attendance",
          })
        )
    );

    await logActivityEvent({
      eventType: "MASS_WORK_RESUMED",
      actorId: authRes.id,
      entityType: "ATTENDANCE",
      entityId: dateKey,
      metadata: { affectedCount: affectedEmpIds.length },
    });

    return NextResponse.json({
      success: true,
      message: `Resumed work for ${affectedEmpIds.length} employee(s).`,
      affectedCount: affectedEmpIds.length,
    });
  } catch (error) {
    console.error("POST /api/attendance/mass-break error:", error);
    return NextResponse.json({ success: false, error: "Failed to execute mass break action" }, { status: 500 });
  }
}
