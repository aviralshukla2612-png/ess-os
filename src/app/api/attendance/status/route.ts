import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { hasAdminAttendanceAccess } from "@/lib/attendance/attendanceService";
import { getISTDayRange } from "@/lib/attendance/dateUtils";

export async function GET(req: NextRequest) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const employeeIdParam = req.nextUrl.searchParams.get("employeeId")?.trim();
    const isAdmin = hasAdminAttendanceAccess(authRes);

    // Resolve target employee without leaking existence to unauthorized callers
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

    const { startOfDay, endOfDay, dateKey } = getISTDayRange();

    const attendance = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      orderBy: { punchIn: "desc" },
    });

    if (!attendance) {
      return NextResponse.json({ success: true, data: { status: "NOT_PUNCHED_IN" } });
    }

    const events = await prisma.employeeStatusEvent.findMany({
      where: {
        employeeId: employee.id,
        startedAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { startedAt: "asc" },
    });

    // Cap open events cleanly at attendance.punchOut once shift is completed
    const ceilingMs = attendance.punchOut ? new Date(attendance.punchOut).getTime() : Date.now();
    let serverWorkSeconds = 0;
    let serverBreakSeconds = 0;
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
          serverBreakSeconds += dedupSec;
          lastBreakEnd = end;

          const notesOrType = `${ev.notes || ""} ${ev.statusType || ""}`.toLowerCase();
          if (notesOrType.includes("lunch") || ev.statusType === "LUNCH") {
            usedLunchSeconds += dedupSec;
          } else if (notesOrType.includes("tea") || ev.statusType === "TEA") {
            usedTeaSeconds += dedupSec;
          } else if (notesOrType.includes("call") || ev.statusType === "CLIENT_CALL") {
            usedCallSeconds += dedupSec;
          }
        }
      }
    }

    const latestOpenEvent = [...events].reverse().find((e) => !e.endedAt);

    let finalStatus: string;
    if (attendance.punchOut) {
      finalStatus = "DAY_COMPLETE";
    } else if (latestOpenEvent) {
      finalStatus = latestOpenEvent.statusType === "WORKING" ? "WORKING" : "ON_BREAK";
    } else {
      finalStatus = "WORKING";
    }

    return NextResponse.json({
      success: true,
      data: {
        status: finalStatus,
        punchOutRequestStatus: attendance.punchOutRequestStatus,
        punchOut: attendance.punchOut,
        punchIn: attendance.punchIn,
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
