import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole } from "@/lib/auth";
import { notifyAdmins } from "@/lib/notifications";
import { parsePaginationParams } from "@/lib/validations";
import { z } from "zod";

const createLeaveSchema = z
  .object({
    leaveType: z.enum(["SICK", "CASUAL", "PAID"]),
    startDate: z.string().trim().refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid startDate"),
    endDate: z.string().trim().refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid endDate"),
    days: z.coerce.number().finite().positive("Leave duration must be greater than 0").max(365),
    reason: z.string().trim().min(3, "Reason is required").max(1000),
  })
  .refine((d) => new Date(d.startDate) <= new Date(d.endDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export async function GET(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const requestedEmployeeId = searchParams.get("employeeId")?.trim();
    const isAdmin =
      authRes.activeRole === "OWNER" ||
      (authRes.activeRole === "SUB_ADMIN" && authRes.subAdminPermissions.includes("leave-requests"));

    // IDOR fix: Non-admin may ONLY query their own employeeId
    if (!isAdmin) {
      if (!authRes.employeeId) {
        return NextResponse.json({ success: false, error: "Employee profile not found" }, { status: 403 });
      }
      if (requestedEmployeeId && requestedEmployeeId !== authRes.employeeId) {
        return NextResponse.json(
          { success: false, error: "Forbidden: You can only view your own leave records" },
          { status: 403 }
        );
      }
    }

    const effectiveEmployeeId = isAdmin ? requestedEmployeeId || null : authRes.employeeId!;

    if (effectiveEmployeeId) {
      const [total, leaves, employeeBalances] = await Promise.all([
        prisma.leaveRequest.count({ where: { employeeId: effectiveEmployeeId } }),
        prisma.leaveRequest.findMany({
          where: { employeeId: effectiveEmployeeId },
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
          include: { approvedBy: { select: { name: true } } },
        }),
        prisma.employee.findUnique({
          where: { id: effectiveEmployeeId },
          select: {
            sickLeaveTotal: true,
            sickLeaveUsed: true,
            casualLeaveTotal: true,
            casualLeaveUsed: true,
            paidLeaveTotal: true,
            paidLeaveUsed: true,
          },
        }),
      ]);

      return NextResponse.json({
        success: true,
        data: { leaves, balances: employeeBalances },
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    }

    const [total, leaves] = await Promise.all([
      prisma.leaveRequest.count(),
      prisma.leaveRequest.findMany({
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              employeeIdCode: true,
              sickLeaveTotal: true,
              sickLeaveUsed: true,
              casualLeaveTotal: true,
              casualLeaveUsed: true,
              paidLeaveTotal: true,
              paidLeaveUsed: true,
              user: { select: { name: true, email: true, avatarUrl: true, department: true } },
            },
          },
          approvedBy: { select: { name: true } },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: { leaves, balances: null },
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/attendance/leave error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch leave requests" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createLeaveSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid leave application" },
        { status: 400 }
      );
    }

    // Derive employeeId strictly from authenticated session (never trust body.employeeId)
    const employee = await prisma.employee.findFirst({
      where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
      select: {
        id: true,
        sickLeaveTotal: true,
        sickLeaveUsed: true,
        casualLeaveTotal: true,
        casualLeaveUsed: true,
        paidLeaveTotal: true,
        paidLeaveUsed: true,
        user: { select: { name: true } },
      },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "No employee profile linked to your account" },
        { status: 403 }
      );
    }

    const { leaveType, startDate, endDate, days, reason } = parsed.data;

    // Validate days does not exceed calendar span (+0.5 tolerance for half-day)
    const start = new Date(startDate);
    const end = new Date(endDate);
    const calendarSpanDays = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (days > calendarSpanDays) {
      return NextResponse.json(
        { success: false, error: `Requested days (${days}) cannot exceed selected date range (${calendarSpanDays} day(s)).` },
        { status: 400 }
      );
    }

    // Prevent overlapping leave applications for the same date range
    const overlapping = await prisma.leaveRequest.findFirst({
      where: {
        employeeId: employee.id,
        status: { in: ["PENDING", "APPROVED"] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: { id: true, status: true, startDate: true, endDate: true },
    });

    if (overlapping) {
      return NextResponse.json(
        {
          success: false,
          error: `You already have a ${overlapping.status.toLowerCase()} leave request overlapping these dates.`,
        },
        { status: 409 }
      );
    }

    // Reserve pending days of the same leaveType so multiple pending requests cannot bypass quota
    const pendingSameType = await prisma.leaveRequest.aggregate({
      where: {
        employeeId: employee.id,
        leaveType,
        status: "PENDING",
      },
      _sum: { days: true },
    });
    const pendingReserved = pendingSameType._sum.days || 0;

    // Check remaining quota
    const remaining =
      (leaveType === "SICK"
        ? employee.sickLeaveTotal - employee.sickLeaveUsed
        : leaveType === "CASUAL"
          ? employee.casualLeaveTotal - employee.casualLeaveUsed
          : employee.paidLeaveTotal - employee.paidLeaveUsed) - pendingReserved;

    if (days > remaining) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient ${leaveType.toLowerCase()} leave balance (available after pending requests: ${Math.max(0, remaining)} day(s)).`,
        },
        { status: 400 }
      );
    }

    const newLeave = await prisma.leaveRequest.create({
      data: {
        employeeId: employee.id,
        leaveType,
        startDate: start,
        endDate: end,
        days,
        reason,
      },
    });

    const empName = employee.user?.name || authRes.name;
    notifyAdmins({
      title: `New Leave Request: ${empName}`,
      message: `${empName} applied for ${days} day(s) of ${leaveType} leave. Reason: "${reason}".`,
      linkUrl: "/leave-requests",
      type: "LEAVE_REQUEST",
      urgency: "HIGH",
      metadata: { employeeId: employee.id, leaveType, days: String(days) },
    }).catch(() => {});

    return NextResponse.json({ success: true, data: newLeave }, { status: 201 });
  } catch (error) {
    console.error("POST /api/attendance/leave error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit leave request" }, { status: 500 });
  }
}
