import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { getISTDayRange, formatTimeIST, isSecondHalfArrival } from "@/lib/attendance/dateUtils";
import { parsePaginationParams } from "@/lib/validations";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER"], "attendance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip } = parsePaginationParams(req.url, 50, 100);
    const { startOfDay, endOfDay, dateKey } = getISTDayRange();
    const nowMs = Date.now();

    const where = { status: "ACTIVE", user: { isActive: true } };

    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          employeeIdCode: true,
          user: {
            select: { id: true, name: true, email: true, department: true, designation: true, avatarUrl: true },
          },
          attendances: {
            where: { OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }] },
            orderBy: { punchIn: "desc" },
            take: 1,
          },
          statusEvents: {
            where: { endedAt: null, startedAt: { gte: startOfDay, lte: endOfDay } },
            orderBy: { startedAt: "desc" },
            take: 1,
          },
          workSessions: {
            where: { endedAt: null, startedAt: { gte: startOfDay, lte: endOfDay } },
            include: { project: { select: { name: true } } },
            orderBy: { startedAt: "desc" },
            take: 1,
          },
        },
        orderBy: { user: { name: "asc" } },
      }),
    ]);

    const teamStatus = employees.map((emp) => {
      const todayAttendance = emp.attendances[0];
      const activeEvent = emp.statusEvents[0];
      const activeSession = emp.workSessions[0];

      let status = "OFFLINE";
      let breakReason = "";
      let activeDuration = "";
      let projectName = "";

      if (todayAttendance?.punchOut) {
        status = "SHIFT_COMPLETED";
        const mins = todayAttendance.totalMinutes || 0;
        activeDuration = `${Math.floor(mins / 60)}h ${mins % 60}m`;
      } else if (todayAttendance && !todayAttendance.punchOut) {
        if (activeEvent && activeEvent.statusType !== "WORKING") {
          status = "ON_BREAK";
          breakReason = activeEvent.notes || activeEvent.statusType;
          const elapsedMin = Math.max(0, Math.floor((nowMs - new Date(activeEvent.startedAt).getTime()) / 60_000));
          activeDuration = `${Math.floor(elapsedMin / 60)}h ${elapsedMin % 60}m`;
        } else {
          status = "WORKING";
          projectName = activeSession?.project?.name || "Active Shift";
          const startRef = activeEvent?.startedAt || todayAttendance.punchIn;
          const elapsedMin = Math.max(0, Math.floor((nowMs - new Date(startRef).getTime()) / 60_000));
          activeDuration = `${Math.floor(elapsedMin / 60)}h ${elapsedMin % 60}m`;
        }
      }

      const isSecondHalf =
        todayAttendance?.status === "HALF_DAY" ||
        (todayAttendance?.punchIn ? isSecondHalfArrival(todayAttendance.punchIn) : false);

      return {
        id: emp.id,
        employeeCode: emp.employeeIdCode,
        name: emp.user.name,
        email: emp.user.email,
        department: emp.user.department,
        designation: emp.user.designation || "Team Member",
        avatar: emp.user.avatarUrl,
        status,
        attendanceStatus: isSecondHalf ? "HALF_DAY" : todayAttendance?.status || null,
        isSecondHalf,
        breakReason,
        project: projectName,
        duration: activeDuration,
        punchIn: todayAttendance?.punchIn || null,
        punchInIST: todayAttendance?.punchIn ? formatTimeIST(todayAttendance.punchIn) : null,
        punchOut: todayAttendance?.punchOut || null,
      };
    });

    return NextResponse.json({
      success: true,
      data: teamStatus,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/attendance/team-status error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch live team status" }, { status: 500 });
  }
}
