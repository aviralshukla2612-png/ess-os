import { prisma } from "@/lib/prisma";
import { CurrentUserSession } from "@/lib/auth";
import {
  getISTDayRange,
  getISTDateString,
  getISTMonthRange,
  getISTDateTimeAt,
  parseTimeHHMM,
  formatTimeIST,
  isLateArrival,
  isSecondHalfArrival,
  SECOND_HALF_CUTOFF_HOUR,
  SECOND_HALF_CUTOFF_MINUTE,
  calculateNetWorkAndBreakMinutes,
} from "./dateUtils";
import {
  AttendanceQuery,
  MonthlyQuery,
  CheckInInput,
  CheckOutInput,
  PaginationMeta,
} from "./types";
import { notifyAdmins, formatToIST } from "@/lib/notifications";

export class AttendanceServiceError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = "AttendanceServiceError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Validates whether the caller has manager/owner administrative access to attendance.
 */
export function hasAdminAttendanceAccess(user: CurrentUserSession): boolean {
  if (user.activeRole === "OWNER") return true;
  if (user.activeRole === "SUB_ADMIN" && user.subAdminPermissions?.includes("attendance")) {
    return true;
  }
  return false;
}

export interface AttendanceShiftConfig {
  workStartTime: string;
  workEndTime: string;
  graceMinutes: number;
  cutoffHour: number;
  cutoffMinute: number;
  halfDayCutoffHour: number;
  halfDayCutoffMinute: number;
  endHour: number;
  endMinute: number;
  requiredWorkSeconds: number;
}

/**
 * Loads dynamic company shift timings from SystemSetting (with safe 10:00–19:00 + 10m grace defaults).
 */
export async function getAttendanceShiftConfig(): Promise<AttendanceShiftConfig> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: ["workStartTime", "workEndTime", "graceMinutes"] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const workStartTime = map.get("workStartTime") || "10:00";
  const workEndTime = map.get("workEndTime") || "19:00";
  const rawGrace = map.get("graceMinutes");
  const parsedGrace = rawGrace !== undefined ? Number(rawGrace) : NaN;
  const graceMinutes = Number.isNaN(parsedGrace) ? 10 : Math.max(0, Math.min(120, Math.floor(parsedGrace)));

  const start = parseTimeHHMM(workStartTime, 10, 0);
  const end = parseTimeHHMM(workEndTime, 19, 0);

  const cutoffTotalMin = start.hour * 60 + start.minute + graceMinutes;
  const cutoffHour = Math.min(23, Math.floor(cutoffTotalMin / 60));
  const cutoffMinute = cutoffTotalMin % 60;

  // Standard required work duration: shift span minus 60m break window, clamped [4h, 12h] (default 8h)
  const rawSpanMins = end.hour * 60 + end.minute - (start.hour * 60 + start.minute);
  const netRequiredMins = rawSpanMins >= 300 ? Math.min(720, Math.max(240, rawSpanMins - 60)) : 480;

  return {
    workStartTime,
    workEndTime,
    graceMinutes,
    cutoffHour,
    cutoffMinute,
    halfDayCutoffHour: SECOND_HALF_CUTOFF_HOUR,
    halfDayCutoffMinute: SECOND_HALF_CUTOFF_MINUTE,
    endHour: end.hour,
    endMinute: end.minute,
    requiredWorkSeconds: netRequiredMins * 60,
  };
}

/**
 * Safe cleanup of forgotten un-punched-out shifts from previous IST calendar days.
 * Caps auto punch-out at configured company workEndTime (never inflating to 23:59:59)
 * and expires any dangling PENDING early punch-out requests.
 */
export async function closeDanglingPreviousShifts(employeeId?: string): Promise<number> {
  const { startOfDay: todayStartIST } = getISTDayRange();
  const shiftCfg = await getAttendanceShiftConfig();

  const whereClause: any = {
    punchOut: null,
    punchIn: { lt: todayStartIST },
  };
  if (employeeId) {
    whereClause.employeeId = employeeId;
  }

  const forgotten = await prisma.attendance.findMany({
    where: whereClause,
  });

  let closed = 0;

  for (const record of forgotten) {
    const refDate = record.punchIn || record.date;
    const { startOfDay, endOfDay } = getISTDayRange(refDate);
    const configuredEnd = getISTDateTimeAt(refDate, shiftCfg.endHour, shiftCfg.endMinute);

    // If employee had a pending early punch-out request, close at requested time; otherwise cap at shift end
    const candidateOut =
      record.punchOutRequestStatus === "PENDING" && record.punchOutRequestedAt
        ? new Date(record.punchOutRequestedAt)
        : configuredEnd > record.punchIn
        ? configuredEnd
        : endOfDay;
    const autoPunchOut = candidateOut > endOfDay ? endOfDay : candidateOut < record.punchIn ? record.punchIn : candidateOut;

    const breakEvents = await prisma.employeeStatusEvent.findMany({
      where: {
        employeeId: record.employeeId,
        startedAt: { gte: startOfDay, lte: autoPunchOut },
        statusType: { not: "WORKING" },
      },
      select: { startedAt: true, endedAt: true, statusType: true, notes: true },
    });

    const { netWorkMinutes } = calculateNetWorkAndBreakMinutes(
      record.punchIn,
      autoPunchOut,
      breakEvents
    );

    const isSecondHalf =
      record.status === "HALF_DAY" ||
      isSecondHalfArrival(record.punchIn, shiftCfg.halfDayCutoffHour, shiftCfg.halfDayCutoffMinute) ||
      netWorkMinutes < 240;
    const isLate =
      !isSecondHalf && isLateArrival(record.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute);

    const res = await prisma.$transaction(async (tx) => {
      const updated = await tx.attendance.updateMany({
        where: { id: record.id, punchOut: null },
        data: {
          punchOut: autoPunchOut,
          totalMinutes: netWorkMinutes,
          status: isSecondHalf ? "HALF_DAY" : record.status || (isLate ? "LATE" : "PRESENT"),
          punchOutReason:
            record.punchOutRequestStatus === "PENDING"
              ? "Auto-closed: pending early punch-out request expired at day rollover."
              : `Auto punch-out: shift closed at ${shiftCfg.workEndTime} IST.`,
          ...(record.punchOutRequestStatus === "PENDING"
            ? { punchOutRequestStatus: "EXPIRED" }
            : {}),
        },
      });

      if (updated.count > 0) {
        const openEvents = await tx.employeeStatusEvent.findMany({
          where: {
            employeeId: record.employeeId,
            endedAt: null,
            startedAt: { gte: startOfDay, lte: endOfDay },
          },
          select: { id: true, startedAt: true },
        });
        for (const ev of openEvents) {
          const safeEnd = ev.startedAt > autoPunchOut ? ev.startedAt : autoPunchOut;
          await tx.employeeStatusEvent.update({
            where: { id: ev.id },
            data: { endedAt: safeEnd },
          });
        }
      }

      return updated.count;
    });

    closed += res;
  }

  return closed;
}

function calculateOverlapDays(
  leaveStart: Date,
  leaveEnd: Date,
  monthStart: Date,
  monthEnd: Date,
  declaredDays: number
): number {
  const lStart = new Date(leaveStart);
  const lEnd = new Date(leaveEnd);
  const clampedStart = lStart > monthStart ? lStart : monthStart;
  const clampedEnd = lEnd < monthEnd ? lEnd : monthEnd;
  if (clampedEnd < clampedStart) return 0;

  const fullStartKey = getISTDateString(lStart);
  const fullEndKey = getISTDateString(lEnd);
  const clampStartKey = getISTDateString(clampedStart);
  const clampEndKey = getISTDateString(clampedEnd);

  // If leave fits completely within the queried month, preserve half-day/exact declaredDays
  if (fullStartKey === clampStartKey && fullEndKey === clampEndKey) {
    return Math.max(0, declaredDays);
  }

  const diffDays =
    Math.floor(
      (getISTDayRange(clampEndKey).startOfDay.getTime() -
        getISTDayRange(clampStartKey).startOfDay.getTime()) /
        86_400_000
    ) + 1;

  return Math.min(Math.max(0, declaredDays), Math.max(0, diffDays));
}

export class AttendanceService {
  /**
   * 1. GET /api/attendance
   * List attendance records with filtering, pagination, batched break computation (zero N+1), and strict RBAC.
   */
  static async listAttendance(query: AttendanceQuery, caller: CurrentUserSession) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const isAdmin = hasAdminAttendanceAccess(caller);

    let targetEmployeeId = query.employeeId;
    if (!isAdmin) {
      if (!caller.employeeId) {
        throw new AttendanceServiceError("Forbidden: User is not linked to an employee profile", 403);
      }
      if (targetEmployeeId && targetEmployeeId !== caller.employeeId) {
        throw new AttendanceServiceError("Forbidden: You cannot access attendance records of another employee", 403);
      }
      targetEmployeeId = caller.employeeId;
    }

    const where: any = {};

    if (targetEmployeeId && targetEmployeeId !== "ALL") {
      where.employeeId = targetEmployeeId;
    }

    if (query.departmentId && isAdmin) {
      where.employee = {
        user: { department: query.departmentId },
      };
    }

    if (query.date) {
      const { startOfDay, endOfDay } = getISTDayRange(query.date);
      where.date = { gte: startOfDay, lte: endOfDay };
    } else if (query.startDate && query.endDate) {
      const { startOfDay } = getISTDayRange(query.startDate);
      const { endOfDay } = getISTDayRange(query.endDate);
      where.date = { gte: startOfDay, lte: endOfDay };
    } else if (query.startDate) {
      const { startOfDay } = getISTDayRange(query.startDate);
      where.date = { gte: startOfDay };
    } else if (query.endDate) {
      const { endOfDay } = getISTDayRange(query.endDate);
      where.date = { lte: endOfDay };
    }

    if (query.status) {
      where.status = query.status;
    }

    const skip = (query.page - 1) * query.limit;
    const take = query.limit;

    const [total, rawRecords] = await Promise.all([
      prisma.attendance.count({ where }),
      prisma.attendance.findMany({
        where,
        skip,
        take,
        orderBy: { [query.sortBy]: query.sortOrder },
        include: {
          employee: {
            select: {
              id: true,
              employeeIdCode: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  department: true,
                  designation: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
      }),
    ]);

    // Single batched break query across all returned rows (eliminates N+1!)
    const employeeIds = Array.from(new Set(rawRecords.map((r) => r.employeeId)));
    let minStart: Date | null = null;
    let maxEnd: Date | null = null;

    for (const r of rawRecords) {
      const { startOfDay, endOfDay } = getISTDayRange(r.punchIn || r.date);
      if (!minStart || startOfDay < minStart) minStart = startOfDay;
      if (!maxEnd || endOfDay > maxEnd) maxEnd = endOfDay;
    }

    const [shiftCfg, allBreakEvents] = await Promise.all([
      getAttendanceShiftConfig(),
      employeeIds.length > 0 && minStart && maxEnd
        ? prisma.employeeStatusEvent.findMany({
            where: {
              employeeId: { in: employeeIds },
              startedAt: { gte: minStart, lte: maxEnd },
              statusType: { not: "WORKING" },
            },
            select: { id: true, employeeId: true, statusType: true, startedAt: true, endedAt: true, notes: true },
            orderBy: { startedAt: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const breaksByEmpDay = new Map<
      string,
      Array<{ id: string; statusType: string; startedAt: Date; endedAt: Date | null; notes: string | null }>
    >();
    for (const ev of allBreakEvents) {
      const key = `${ev.employeeId}:${getISTDateString(ev.startedAt)}`;
      const list = breaksByEmpDay.get(key) || [];
      list.push({
        id: ev.id,
        statusType: ev.statusType,
        startedAt: ev.startedAt,
        endedAt: ev.endedAt,
        notes: ev.notes,
      });
      breaksByEmpDay.set(key, list);
    }

    const now = new Date();
    const enriched = rawRecords.map((record) => {
      const dateKey = record.dateKey || getISTDateString(record.punchIn || record.date);
      const dayBreaks = breaksByEmpDay.get(`${record.employeeId}:${dateKey}`) || [];
      const effectiveEnd =
        record.punchOut ||
        (record.punchOutRequestStatus === "PENDING" && record.punchOutRequestedAt
          ? record.punchOutRequestedAt
          : now);
      const calc = calculateNetWorkAndBreakMinutes(record.punchIn, effectiveEnd, dayBreaks);

      const totalElapsedMinutes = record.punchOut
        ? record.totalMinutes ?? calc.netWorkMinutes
        : calc.netWorkMinutes;

      const isSecondHalf =
        record.status === "HALF_DAY" ||
        (record.punchIn
          ? isSecondHalfArrival(record.punchIn, shiftCfg.halfDayCutoffHour, shiftCfg.halfDayCutoffMinute)
          : false);
      const isLate =
        !isSecondHalf && record.punchIn
          ? isLateArrival(record.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
          : false;

      return {
        id: record.id,
        employeeId: record.employeeId,
        employeeCode: record.employee.employeeIdCode,
        employeeName: record.employee.user.name,
        employeeEmail: record.employee.user.email,
        department: record.employee.user.department,
        designation: record.employee.user.designation,
        avatarUrl: record.employee.user.avatarUrl,
        date: dateKey,
        rawDate: record.date,
        punchIn: record.punchIn ? formatTimeIST(record.punchIn) : null,
        punchOut: record.punchOut ? formatTimeIST(record.punchOut) : null,
        rawPunchIn: record.punchIn,
        rawPunchOut: record.punchOut,
        status: isSecondHalf
          ? "HALF_DAY"
          : isLate && (record.status === "PRESENT" || record.status === "COMPLETED")
          ? "LATE"
          : record.status,
        isLate,
        isSecondHalf,
        totalMinutes: totalElapsedMinutes,
        breakMinutes: calc.breakMinutes,
        breakEvents: dayBreaks,
        workHours: `${Math.floor(totalElapsedMinutes / 60)}h ${totalElapsedMinutes % 60}m`,
        punchOutReason: record.punchOutReason,
        punchOutRequestStatus: record.punchOutRequestStatus,
        punchOutRejectionReason: record.punchOutRejectionReason,
      };
    });

    const pagination: PaginationMeta = {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };

    return { data: enriched, pagination };
  }

  /**
   * 2. GET /api/attendance/[id]
   */
  static async getAttendanceById(id: string, caller: CurrentUserSession) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const isAdmin = hasAdminAttendanceAccess(caller);
    if (!isAdmin && !caller.employeeId) {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    // Scope non-admin query directly by employeeId to avoid 404 vs 403 enumeration oracle
    const record = await prisma.attendance.findFirst({
      where: isAdmin ? { id } : { id, employeeId: caller.employeeId },
      include: {
        employee: {
          select: {
            id: true,
            employeeIdCode: true,
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                department: true,
                designation: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (!record) {
      throw new AttendanceServiceError(
        isAdmin ? "Attendance record not found" : "Forbidden or attendance record not found",
        isAdmin ? 404 : 403
      );
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange(record.punchIn || record.date);
    const [shiftCfg, statusEvents] = await Promise.all([
      getAttendanceShiftConfig(),
      prisma.employeeStatusEvent.findMany({
        where: {
          employeeId: record.employeeId,
          startedAt: { gte: startOfDay, lte: endOfDay },
        },
        orderBy: { startedAt: "asc" },
      }),
    ]);

    const breakEvents = statusEvents.filter((e) => e.statusType !== "WORKING");
    const calc = calculateNetWorkAndBreakMinutes(record.punchIn, record.punchOut || new Date(), breakEvents);
    const totalMinutes = record.punchOut ? record.totalMinutes ?? calc.netWorkMinutes : calc.netWorkMinutes;
    const isSecondHalf =
      record.status === "HALF_DAY" ||
      (record.punchIn
        ? isSecondHalfArrival(record.punchIn, shiftCfg.halfDayCutoffHour, shiftCfg.halfDayCutoffMinute)
        : false);
    const isLate =
      !isSecondHalf && record.punchIn
        ? isLateArrival(record.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
        : false;

    return {
      id: record.id,
      employeeId: record.employeeId,
      employeeCode: record.employee.employeeIdCode,
      employeeName: record.employee.user.name,
      employeeEmail: record.employee.user.email,
      department: record.employee.user.department,
      designation: record.employee.user.designation,
      avatarUrl: record.employee.user.avatarUrl,
      date: dateKey,
      rawDate: record.date,
      punchIn: record.punchIn ? formatTimeIST(record.punchIn) : null,
      punchOut: record.punchOut ? formatTimeIST(record.punchOut) : null,
      rawPunchIn: record.punchIn,
      rawPunchOut: record.punchOut,
      status: isSecondHalf
        ? "HALF_DAY"
        : isLate && (record.status === "PRESENT" || record.status === "COMPLETED")
        ? "LATE"
        : record.status,
      isLate,
      isSecondHalf,
      totalMinutes,
      breakMinutes: calc.breakMinutes,
      workHours: `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`,
      punchOutReason: record.punchOutReason,
      punchOutRequestStatus: record.punchOutRequestStatus,
      statusEvents,
    };
  }

  /**
   * 3. GET /api/attendance/summary (STRICT ADMIN-ONLY)
   */
  static async getAttendanceSummary(dateInput?: string, caller?: CurrentUserSession) {
    if (!caller || !hasAdminAttendanceAccess(caller)) {
      throw new AttendanceServiceError("Forbidden: Admin attendance access required", 403);
    }

    const targetDate = dateInput || getISTDateString();
    const { startOfDay, endOfDay } = getISTDayRange(targetDate);

    const activeEmployees = await prisma.employee.findMany({
      where: { status: "ACTIVE", user: { isActive: true } },
      select: {
        id: true,
        employeeIdCode: true,
        user: { select: { id: true, name: true, department: true, designation: true } },
      },
    });

    const activeEmpIds = new Set(activeEmployees.map((e) => e.id));
    const totalExpected = activeEmployees.length;

    const [shiftCfg, attendances, approvedLeaves] = await Promise.all([
      getAttendanceShiftConfig(),
      prisma.attendance.findMany({
        where: {
          date: { gte: startOfDay, lte: endOfDay },
          employeeId: { in: Array.from(activeEmpIds) },
        },
        include: {
          employee: { select: { id: true, user: { select: { department: true, name: true } } } },
        },
        orderBy: { punchIn: "asc" },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          employeeId: { in: Array.from(activeEmpIds) },
          startDate: { lte: endOfDay },
          endDate: { gte: startOfDay },
        },
        select: { employeeId: true },
      }),
    ]);

    // Deduplicate per employee so metrics never exceed 100%
    const seenPresent = new Set<string>();
    const onLeaveEmployeeIds = new Set(approvedLeaves.map((l) => l.employeeId));

    const presentEmployees: any[] = [];
    const lateEmployees: any[] = [];
    const halfDayEmployees: any[] = [];
    const incompleteEmployees: any[] = [];

    for (const a of attendances) {
      if (seenPresent.has(a.employeeId)) continue;
      seenPresent.add(a.employeeId);

      const empName = a.employee?.user?.name || "Employee";
      const empDept = a.employee?.user?.department || "General";
      const punchInStr = a.punchIn ? formatTimeIST(a.punchIn) : "--:--";
      const isSecondHalf =
        a.status === "HALF_DAY" ||
        (a.punchIn
          ? isSecondHalfArrival(a.punchIn, shiftCfg.halfDayCutoffHour, shiftCfg.halfDayCutoffMinute)
          : false);
      const isLate =
        !isSecondHalf && a.punchIn
          ? isLateArrival(a.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
          : false;
      const item = {
        id: a.employeeId,
        name: empName,
        department: empDept,
        punchIn: punchInStr,
        status: isSecondHalf ? "HALF_DAY" : isLate ? "LATE" : a.status,
        isSecondHalf,
      };

      presentEmployees.push(item);
      if (isSecondHalf) halfDayEmployees.push(item);
      else if (isLate) lateEmployees.push(item);
      if (!a.punchOut) incompleteEmployees.push(item);
    }

    const absentEmployees = activeEmployees
      .filter((emp) => !seenPresent.has(emp.id) && !onLeaveEmployeeIds.has(emp.id))
      .map((emp) => ({
        id: emp.id,
        code: emp.employeeIdCode,
        name: emp.user.name,
        department: emp.user.department,
        designation: emp.user.designation,
      }));

    const presentCount = seenPresent.size;
    // Exclude employees who came to work despite an approved leave from onLeave count overlap
    const effectiveOnLeave = Array.from(onLeaveEmployeeIds).filter((id) => !seenPresent.has(id)).length;

    return {
      date: targetDate,
      totalExpected,
      present: presentCount,
      absent: absentEmployees.length,
      onLeave: effectiveOnLeave,
      late: lateEmployees.length,
      halfDay: halfDayEmployees.length,
      incompleteCheckout: incompleteEmployees.length,
      attendanceRatePercentage:
        totalExpected > 0 ? Math.min(100, Math.round((presentCount / totalExpected) * 100)) : 0,
      presentEmployees,
      absentEmployees,
      lateEmployees,
      halfDayEmployees,
      incompleteEmployees,
    };
  }

  /**
   * 4. GET /api/attendance/employees/[id]
   */
  static async getEmployeeHistory(
    employeeIdentifier: string,
    query: { startDate?: string; endDate?: string; page?: number; limit?: number },
    caller: CurrentUserSession
  ) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const isAdmin = hasAdminAttendanceAccess(caller);

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { id: employeeIdentifier },
          { employeeIdCode: employeeIdentifier },
          { userId: employeeIdentifier },
        ],
      },
      select: { id: true, userId: true },
    });

    if (!isAdmin) {
      if (!employee || (caller.employeeId !== employee.id && caller.id !== employee.userId)) {
        throw new AttendanceServiceError(
          "Forbidden: You cannot view attendance history of another employee",
          403
        );
      }
    } else if (!employee) {
      throw new AttendanceServiceError("Employee profile not found", 404);
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));

    return this.listAttendance(
      {
        employeeId: employee.id,
        startDate: query.startDate,
        endDate: query.endDate,
        page,
        limit,
        sortBy: "date",
        sortOrder: "desc",
      },
      caller
    );
  }

  /**
   * 5. GET /api/attendance/monthly
   */
  static async getMonthlyReport(query: MonthlyQuery, caller: CurrentUserSession) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const isAdmin = hasAdminAttendanceAccess(caller);

    let targetEmployeeId = query.employeeId;
    if (!isAdmin) {
      if (!caller.employeeId) {
        throw new AttendanceServiceError("Forbidden: User is not linked to an employee profile", 403);
      }
      if (targetEmployeeId && targetEmployeeId !== caller.employeeId) {
        throw new AttendanceServiceError("Forbidden: You cannot view monthly reports of another employee", 403);
      }
      targetEmployeeId = caller.employeeId;
    }

    const { startOfMonth, endOfMonth, totalDays } = getISTMonthRange(query.year, query.month);

    const employees = await prisma.employee.findMany({
      where: {
        status: "ACTIVE",
        user: { isActive: true },
        ...(targetEmployeeId && targetEmployeeId !== "ALL" ? { id: targetEmployeeId } : {}),
        ...(query.departmentId && isAdmin ? { user: { department: query.departmentId } } : {}),
      },
      select: {
        id: true,
        employeeIdCode: true,
        user: { select: { id: true, name: true, email: true, department: true, designation: true } },
      },
    });

    const empIds = employees.map((e) => e.id);

    const where: any = {
      date: { gte: startOfMonth, lte: endOfMonth },
      employeeId: { in: empIds },
    };
    if (query.status && query.status !== "ALL") {
      where.status = query.status;
    }

    const [shiftCfg, attendances, approvedLeaves, holidays] = await Promise.all([
      getAttendanceShiftConfig(),
      empIds.length > 0
        ? prisma.attendance.findMany({
            where,
            include: {
              employee: { select: { id: true, user: { select: { department: true, name: true } } } },
            },
            orderBy: { date: "asc" },
          })
        : Promise.resolve([]),
      empIds.length > 0
        ? prisma.leaveRequest.findMany({
            where: {
              status: "APPROVED",
              employeeId: { in: empIds },
              startDate: { lte: endOfMonth },
              endDate: { gte: startOfMonth },
            },
          })
        : Promise.resolve([]),
      prisma.companyHoliday.findMany({
        where: { date: { gte: startOfMonth, lte: endOfMonth } },
      }),
    ]);

    const deptMap = new Map<
      string,
      { present: number; late: number; totalMinutes: number; employees: Set<string> }
    >();
    const empMap = new Map<
      string,
      {
        id: string;
        code: string;
        name: string;
        department: string;
        presentDates: Set<string>;
        lateDays: number;
        leaveDays: number;
        totalMinutes: number;
      }
    >();

    for (const emp of employees) {
      empMap.set(emp.id, {
        id: emp.id,
        code: emp.employeeIdCode,
        name: emp.user.name,
        department: emp.user.department,
        presentDates: new Set(),
        lateDays: 0,
        leaveDays: 0,
        totalMinutes: 0,
      });

      if (!deptMap.has(emp.user.department)) {
        deptMap.set(emp.user.department, { present: 0, late: 0, totalMinutes: 0, employees: new Set() });
      }
      deptMap.get(emp.user.department)!.employees.add(emp.id);
    }

    let totalPresentDays = 0;
    let totalLateArrivals = 0;
    let totalWorkMinutes = 0;

    for (const att of attendances) {
      if (att.status === "ABSENT" || att.status === "ON_LEAVE") continue;
      const empEntry = empMap.get(att.employeeId);
      if (!empEntry) continue;

      const dayKey = att.dateKey || getISTDateString(att.punchIn || att.date);
      const isFirstForDay = !empEntry.presentDates.has(dayKey);
      empEntry.presentDates.add(dayKey);

      const mins = att.totalMinutes || 0;
      totalWorkMinutes += mins;
      empEntry.totalMinutes += mins;

      const isSecondHalf =
        att.status === "HALF_DAY" ||
        (att.punchIn
          ? isSecondHalfArrival(att.punchIn, shiftCfg.halfDayCutoffHour, shiftCfg.halfDayCutoffMinute)
          : false);
      const isLate =
        !isSecondHalf && att.punchIn
          ? isLateArrival(att.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
          : false;
      if (isFirstForDay) {
        totalPresentDays++;
        if (isLate) {
          totalLateArrivals++;
          empEntry.lateDays++;
        }
      }

      const dept = att.employee.user.department;
      if (deptMap.has(dept)) {
        const d = deptMap.get(dept)!;
        if (isFirstForDay) {
          d.present++;
          if (isLate) d.late++;
        }
        d.totalMinutes += mins;
      }
    }

    // Clamp multi-month leaves strictly to the queried month boundaries
    for (const l of approvedLeaves) {
      const empEntry = empMap.get(l.employeeId);
      if (empEntry) {
        empEntry.leaveDays += calculateOverlapDays(l.startDate, l.endDate, startOfMonth, endOfMonth, l.days);
      }
    }

    const departmentBreakdown = Array.from(deptMap.entries()).map(([dept, data]) => ({
      department: dept,
      employeeCount: data.employees.size,
      totalPresent: data.present,
      totalLate: data.late,
      totalHours: Math.round((data.totalMinutes / 60) * 10) / 10,
    }));

    const employeeSummaries = Array.from(empMap.values()).map((e) => ({
      id: e.id,
      code: e.code,
      name: e.name,
      department: e.department,
      presentDays: e.presentDates.size,
      lateDays: e.lateDays,
      leaveDays: Math.round(e.leaveDays * 10) / 10,
      totalMinutes: e.totalMinutes,
      totalHours: `${Math.floor(e.totalMinutes / 60)}h ${e.totalMinutes % 60}m`,
    }));

    return {
      year: query.year,
      month: query.month,
      monthName: new Date(Date.UTC(query.year, query.month - 1, 1)).toLocaleString("en-US", {
        month: "long",
        timeZone: "UTC",
      }),
      totalDays,
      holidaysCount: holidays.length,
      overallSummary: {
        totalRecords: attendances.length,
        totalPresentDays,
        totalLateArrivals,
        totalHoursWorked: Math.round((totalWorkMinutes / 60) * 10) / 10,
        averageHoursPerRecord:
          totalPresentDays > 0 ? Math.round((totalWorkMinutes / totalPresentDays / 60) * 10) / 10 : 0,
      },
      departmentBreakdown,
      employeeSummaries,
    };
  }

  /**
   * 6. Canonical Check-In (server timestamp only; enforced unique per IST day via @@unique([employeeId, dateKey]))
   */
  static async checkIn(caller: CurrentUserSession, input: CheckInInput = {}) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const employee = await prisma.employee.findFirst({
      where: caller.employeeId ? { id: caller.employeeId } : { userId: caller.id },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!employee) {
      throw new AttendanceServiceError("Forbidden: Current user is not linked to an employee profile", 403);
    }

    await closeDanglingPreviousShifts(employee.id);

    const now = new Date();
    const { startOfDay, endOfDay, dateKey } = getISTDayRange(now);

    const existing = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
    });

    if (existing) {
      throw new AttendanceServiceError("Already punched in today", 409, {
        existingRecordId: existing.id,
        punchIn: existing.punchIn,
      });
    }

    const shiftCfg = await getAttendanceShiftConfig();
    const isSecondHalf = isSecondHalfArrival(
      now,
      shiftCfg.halfDayCutoffHour,
      shiftCfg.halfDayCutoffMinute
    );
    const isLate =
      !isSecondHalf && isLateArrival(now, shiftCfg.cutoffHour, shiftCfg.cutoffMinute);
    const initialStatus = isSecondHalf ? "HALF_DAY" : isLate ? "LATE" : "PRESENT";

    let attendance;
    try {
      [attendance] = await prisma.$transaction([
        prisma.attendance.create({
          data: {
            employeeId: employee.id,
            date: now,
            dateKey,
            punchIn: now,
            status: initialStatus,
            totalMinutes: 0,
          },
        }),
        prisma.employeeStatusEvent.create({
          data: {
            employeeId: employee.id,
            statusType: "WORKING",
            startedAt: now,
            notes: input.notes || "Punched in for work",
          },
        }),
      ]);
    } catch (err: any) {
      if (err?.code === "P2002") {
        throw new AttendanceServiceError("Already punched in today", 409);
      }
      throw err;
    }

    const timeFormatted = formatToIST(now);
    const empName = employee.user?.name || "An employee";
    notifyAdmins({
      title: isSecondHalf
        ? `2nd Half Punch-In: ${empName}`
        : isLate
        ? `Late Punch-In: ${empName}`
        : `Punch-In: ${empName}`,
      message: `${empName} punched in at ${timeFormatted}.${
        isSecondHalf ? " (2nd Half — Half Day)" : isLate ? " (Late Arrival)" : ""
      }`,
      linkUrl: "/attendance",
      type: "PUNCH_IN",
      metadata: { employeeId: employee.id, employeeName: empName, time: timeFormatted, isLate, isSecondHalf },
    }).catch(() => {});

    return {
      id: attendance.id,
      employeeId: attendance.employeeId,
      date: dateKey,
      punchIn: formatTimeIST(attendance.punchIn),
      rawPunchIn: attendance.punchIn,
      status: attendance.status,
      isLate,
      isSecondHalf,
    };
  }

  /**
   * 7. Canonical Check-Out (atomic punchOut: null guard, unified break deduction, clears stale PENDING request)
   */
  static async checkOut(caller: CurrentUserSession, input: CheckOutInput = {}) {
    if (caller.activeRole === "CLIENT") {
      throw new AttendanceServiceError("Forbidden", 403);
    }

    const employee = await prisma.employee.findFirst({
      where: caller.employeeId ? { id: caller.employeeId } : { userId: caller.id },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!employee) {
      throw new AttendanceServiceError("Forbidden: Current user is not linked to an employee profile", 403);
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
      throw new AttendanceServiceError(
        "No attendance check-in found for today. You must punch in first.",
        400
      );
    }

    if (attendance.punchOut) {
      throw new AttendanceServiceError("Already punched out for today", 409, {
        punchOut: attendance.punchOut,
      });
    }

    const punchOutTime = new Date();
    const breakEvents = await prisma.employeeStatusEvent.findMany({
      where: {
        employeeId: employee.id,
        startedAt: { gte: startOfDay, lte: punchOutTime },
        statusType: { not: "WORKING" },
      },
      select: { startedAt: true, endedAt: true, statusType: true, notes: true },
    });

    const { netWorkMinutes, breakMinutes } = calculateNetWorkAndBreakMinutes(
      attendance.punchIn,
      punchOutTime,
      breakEvents
    );

    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.attendance.updateMany({
        where: { id: attendance.id, punchOut: null },
        data: {
          punchOut: punchOutTime,
          totalMinutes: netWorkMinutes,
          status:
            attendance.status === "HALF_DAY" || isSecondHalfArrival(attendance.punchIn)
              ? "HALF_DAY"
              : attendance.status === "LATE"
              ? "LATE"
              : "COMPLETED",
          punchOutReason: input.reason || "Standard daily check-out",
          ...(attendance.punchOutRequestStatus === "PENDING"
            ? { punchOutRequestStatus: "SUPERSEDED" }
            : {}),
        },
      });

      if (claimed.count === 0) {
        return null;
      }

      await tx.employeeStatusEvent.updateMany({
        where: {
          employeeId: employee.id,
          endedAt: null,
          startedAt: { gte: startOfDay, lte: punchOutTime },
        },
        data: { endedAt: punchOutTime },
      });

      return tx.attendance.findUnique({ where: { id: attendance.id } });
    });

    if (!result) {
      throw new AttendanceServiceError("Already punched out for today", 409);
    }

    const empName = employee.user?.name || "An employee";
    notifyAdmins({
      title: `Punch-Out: ${empName}`,
      message: `${empName} punched out at ${formatToIST(punchOutTime)} (${Math.floor(netWorkMinutes / 60)}h ${netWorkMinutes % 60}m net work).`,
      linkUrl: "/attendance",
      type: "PUNCH_OUT",
      metadata: { employeeId: employee.id, netWorkMinutes },
    }).catch(() => {});

    return {
      id: result.id,
      employeeId: result.employeeId,
      date: dateKey,
      punchIn: formatTimeIST(result.punchIn),
      punchOut: formatTimeIST(result.punchOut),
      rawPunchOut: result.punchOut,
      status: result.status,
      totalMinutes: result.totalMinutes,
      breakMinutes,
      workHours: `${Math.floor((result.totalMinutes || 0) / 60)}h ${(result.totalMinutes || 0) % 60}m`,
      punchOutReason: result.punchOutReason,
    };
  }
}
