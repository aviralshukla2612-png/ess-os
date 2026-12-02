import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { notifyAdmins } from "@/lib/notifications";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const punchOutReqSchema = z.object({
  reason: z.string().trim().min(3, "A reason for early punch-out is required").max(500),
});

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = punchOutReqSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Reason is required" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findFirst({
      where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "No employee profile linked to your account" },
        { status: 403 }
      );
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange();

    const activeAttendance = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        punchOut: null,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      orderBy: { punchIn: "desc" },
    });

    if (!activeAttendance) {
      return NextResponse.json(
        { success: false, error: "No active open shift found for today. You must be punched in first." },
        { status: 400 }
      );
    }

    if (activeAttendance.punchOutRequestStatus === "PENDING") {
      return NextResponse.json(
        { success: false, error: "An early punch-out request is already pending approval." },
        { status: 409 }
      );
    }

    const requestedAt = new Date();

    // Atomically freeze the active shift: close all open status events at requestedAt
    // so work/break clocks stop immediately and no negative durations can occur on approval.
    const updated = await prisma.$transaction(async (tx) => {
      const openEvents = await tx.employeeStatusEvent.findMany({
        where: {
          employeeId: employee.id,
          endedAt: null,
          startedAt: { gte: startOfDay, lte: endOfDay },
        },
        select: { id: true, startedAt: true },
      });

      for (const ev of openEvents) {
        const safeEnd = ev.startedAt > requestedAt ? ev.startedAt : requestedAt;
        await tx.employeeStatusEvent.update({
          where: { id: ev.id },
          data: { endedAt: safeEnd },
        });
      }

      return tx.attendance.update({
        where: { id: activeAttendance.id },
        data: {
          punchOutReason: parsed.data.reason,
          punchOutRequestStatus: "PENDING",
          punchOutRequestedAt: requestedAt,
          punchOutRejectionReason: null,
        },
      });
    });

    await logActivityEvent({
      eventType: "PUNCH_OUT_REQUEST_SUBMITTED",
      actorId: authRes.id,
      entityType: "ATTENDANCE",
      entityId: updated.id,
      metadata: { employeeId: employee.id, reason: parsed.data.reason, requestedAt: requestedAt.toISOString() },
    });

    const empName = employee.user?.name || authRes.name;
    notifyAdmins({
      title: `Early Punch-Out Request: ${empName}`,
      message: `${empName} requested early punch-out. Reason: "${parsed.data.reason}".`,
      linkUrl: "/attendance-requests",
      type: "PUNCH_OUT_REQUEST",
      urgency: "HIGH",
      metadata: {
        attendanceId: updated.id,
        employeeId: employee.id,
        reason: parsed.data.reason,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Early punch-out request submitted. Your work timer is now paused awaiting admin approval.",
      data: updated,
    });
  } catch (error) {
    console.error("POST /api/attendance/punch-out-request error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit punch-out request" }, { status: 500 });
  }
}

/**
 * DELETE /api/attendance/punch-out-request
 * Allows an employee to withdraw their own PENDING early punch-out request and resume working.
 */
export async function DELETE() {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const employee = await prisma.employee.findFirst({
      where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
      select: { id: true },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "No employee profile linked to your account" },
        { status: 403 }
      );
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange();
    const pendingAttendance = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        punchOut: null,
        punchOutRequestStatus: "PENDING",
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      orderBy: { punchIn: "desc" },
    });

    if (!pendingAttendance) {
      return NextResponse.json(
        { success: false, error: "No pending early punch-out request found to withdraw." },
        { status: 404 }
      );
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.attendance.updateMany({
        where: { id: pendingAttendance.id, punchOut: null, punchOutRequestStatus: "PENDING" },
        data: {
          punchOutRequestStatus: null,
          punchOutRequestedAt: null,
          punchOutReason: null,
          punchOutRejectionReason: null,
        },
      });
      if (res.count === 0) return null;

      await tx.employeeStatusEvent.create({
        data: {
          employeeId: employee.id,
          statusType: "WORKING",
          startedAt: now,
          notes: "Cancelled early punch-out request and resumed shift",
        },
      });

      return tx.attendance.findUnique({ where: { id: pendingAttendance.id } });
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Request was already processed by an admin." },
        { status: 409 }
      );
    }

    await logActivityEvent({
      eventType: "PUNCH_OUT_REQUEST_CANCELLED",
      actorId: authRes.id,
      entityType: "ATTENDANCE",
      entityId: updated.id,
      metadata: { employeeId: employee.id },
    });

    return NextResponse.json({
      success: true,
      message: "Early punch-out request cancelled. Your work clock has resumed.",
      data: updated,
    });
  } catch (error) {
    console.error("DELETE /api/attendance/punch-out-request error:", error);
    return NextResponse.json({ success: false, error: "Failed to cancel punch-out request" }, { status: 500 });
  }
}
