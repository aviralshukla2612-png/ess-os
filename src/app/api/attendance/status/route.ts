import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { hasAdminAttendanceAccess, getAttendanceShiftConfig } from "@/lib/attendance/attendanceService";
import {
  getISTDayRange,
  isNonPenaltyBreak,
  isSecondHalfArrival,
} from "@/lib/attendance/dateUtils";
import { formatBreakLabel } from "@/lib/attendance/types";

export async function GET(req: NextRequest) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const employeeIdParam = req.nextUrl.searchParams.get("employeeId")?.trim();
    const isAdmin = hasAdminAttendanceAccess(authRes);

    let employee: { id: string; userId: string } | null = null;
    if (!employeeIdParam) {
      employee = await prisma.employee.findFirst({
        where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
        select: { id: true, userId: true },
      });
    } else {
      employee = await prisma.employee.findFirst({
        where: {
          OR: [{ id: employeeIdParam }, { employeeIdCode: employeeIdParam }, { userId: employeeIdParam }],
        },
        select: { id: true, userId: true },
      });
    }

    const isSelf = Boolean(
      employee && (authRes.employeeId === employee.id || authRes.id === employee.userId)
    );

    if (!isAdmin && !isSelf) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You cannot view another employee's status" },
        { status: 403 }
      );
    }

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    const [shiftCfg] = await Promise.all([getAttendanceShiftConfig()]);
    const { startOfDay, endOfDay, dateKey } = getISTDayRange();

    const attendance = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      orderBy: { punchIn: "desc" },
    });

    if (!attendance) {
      return NextResponse.json({
        success: true,
        data: {
          status: "NOT_PUNCHED_IN",
          requiredWorkSeconds: shiftCfg.requiredWorkSeconds,
        },
      });
    }

    const events = await prisma.employeeStatusEvent.findMany({
      where: {
        employeeId: employee.id,
        startedAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { startedAt: "asc" },
    });

    const isPendingEarlyOut = !attendance.punchOut && attendance.punchOutRequestStatus === "PENDING";

    // Freeze time calculation at punchOut OR punchOutRequestedAt while early punch-out is pending approval
    const ceilingMs = attendance.punchOut
      ? new Date(attendance.punchOut).getTime()
      : isPendingEarlyOut && attendance.punchOutRequestedAt
      ? new Date(attendance.punchOutRequestedAt).getTime()
      : Date.now();

    let serverWorkSeconds = 0;
    let serverBreakSeconds = 0; // Lunch + Tea + Personal (counts toward 55m allowance)
    let usedLunchSeconds = 0;
    let usedTeaSeconds = 0;
    let usedCallSeconds = 0;

    let lastWorkingEnd = 0;
    let lastBreakEnd = 0;

    for (const ev of events) {
      const start = new Date(ev.startedAt).getTime();
      if (start >= ceilingMs) continue;
      const rawEnd = ev.endedAt ? new Date(ev.endedAt).getTime() : ceilingMs;
      const end = Math.min(rawEnd, ceilingMs);
      if (end <= start) continue;

      if (ev.statusType === "WORKING") {
        const effectiveStart = Math.max(start, lastWorkingEnd);
        if (end > effectiveStart) {
          serverWorkSeconds += Math.floor((end - effectiveStart) / 1000);
          lastWorkingEnd = end;
        }
      } else {
        const effectiveStart = Math.max(start, lastBreakEnd);
        if (end > effectiveStart) {
          const dedupSec = Math.floor((end - effectiveStart) / 1000);
          lastBreakEnd = end;

          const nonPenalty = isNonPenaltyBreak(ev.statusType, ev.notes);
          const notesOrType = `${ev.notes || ""} ${ev.statusType || ""}`.toLowerCase();

          if (nonPenalty) {
            usedCallSeconds += dedupSec;
          } else {
            serverBreakSeconds += dedupSec;
            if (notesOrType.includes("lunch") || ev.statusType === "LUNCH") {
              usedLunchSeconds += dedupSec;
            } else if (notesOrType.includes("tea") || ev.statusType === "TEA") {
              usedTeaSeconds += dedupSec;
            }
          }
        }
      }
    }

    const latestOpenEvent = [...events].reverse().find((e) => !e.endedAt);

    let finalStatus: string;
    let activeBreakType: string | null = null;
    if (attendance.punchOut) {
      finalStatus = "DAY_COMPLETE";
    } else if (isPendingEarlyOut) {
      finalStatus = "PUNCH_OUT_PENDING";
    } else if (latestOpenEvent) {
      if (latestOpenEvent.statusType === "WORKING") {
        finalStatus = "WORKING";
      } else {
        finalStatus = "ON_BREAK";
        activeBreakType = formatBreakLabel(latestOpenEvent.statusType, latestOpenEvent.notes);
      }
    } else {
      finalStatus = "WORKING";
    }

    const isSecondHalf =
      attendance.status === "HALF_DAY" ||
      (attendance.punchIn
        ? isSecondHalfArrival(
            attendance.punchIn,
            shiftCfg.halfDayCutoffHour,
            shiftCfg.halfDayCutoffMinute
          )
        : false);
    const effectiveRequiredSeconds = isSecondHalf
      ? Math.max(14400, Math.round(shiftCfg.requiredWorkSeconds / 2))
      : shiftCfg.requiredWorkSeconds;

    return NextResponse.json({
      success: true,
      data: {
        status: finalStatus,
        attendanceStatus: isSecondHalf ? "HALF_DAY" : attendance.status,
        isSecondHalf,
        activeBreakType,
        punchOutRequestStatus: attendance.punchOutRequestStatus,
        punchOutRequestedAt: attendance.punchOutRequestedAt,
        punchOutReason: attendance.punchOutReason,
        punchOutRejectionReason: attendance.punchOutRejectionReason,
        punchOut: attendance.punchOut,
        punchIn: attendance.punchIn,
        requiredWorkSeconds: effectiveRequiredSeconds,
        workSeconds: serverWorkSeconds,
        breakSeconds: serverBreakSeconds,
        usedLunchSeconds,
        usedTeaSeconds,
        usedCallSeconds,
        todayEvents: events.map((ev) => ({
          id: ev.id,
          statusType: ev.statusType,
          startedAt: ev.startedAt.toISOString(),
          endedAt: ev.endedAt ? ev.endedAt.toISOString() : null,
          notes: ev.notes,
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/attendance/status error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
