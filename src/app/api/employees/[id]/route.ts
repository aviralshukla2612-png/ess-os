import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole, hasSubAdminModule } from "@/lib/auth";
import { getAttendanceShiftConfig } from "@/lib/attendance/attendanceService";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const updateEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  designation: z.string().trim().min(1).max(120).optional(),
  department: z.string().trim().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE", "TERMINATED"]).optional(),
  salaryMonthly: z.coerce.number().finite().nonnegative().max(100_000_000).optional(),
  role: z.enum(["EMPLOYEE", "SALES", "SUB_ADMIN", "OWNER"]).optional(),
  subAdminPermissions: z.union([z.array(z.string()), z.string()]).optional(),
});

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  designation: true,
  department: true,
  activeRole: true,
  subAdminPermissions: true,
  avatarUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const isSubAdminAllowed =
      hasSubAdminModule(authRes, "employees") ||
      hasSubAdminModule(authRes, "attendance") ||
      hasSubAdminModule(authRes, "projects");

    const canViewCompensation = hasSubAdminModule(authRes, "employees");

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { id },
          { employeeIdCode: id },
          { userId: id },
          { memberships: { some: { id } } },
        ],
      },
      select: {
        id: true,
        userId: true,
        employeeIdCode: true,
        joiningDate: true,
        status: true,
        salaryMonthly: true,
        reportingManagerId: true,
        skillsJson: true,
        sickLeaveTotal: true,
        sickLeaveUsed: true,
        casualLeaveTotal: true,
        casualLeaveUsed: true,
        paidLeaveTotal: true,
        paidLeaveUsed: true,
        createdAt: true,
        user: { select: SAFE_USER_SELECT },
        memberships: {
          where: { isActive: true },
          include: {
            project: {
              select: {
                id: true,
                projectNumber: true,
                name: true,
                status: true,
                progressPercentage: true,
                client: { select: { companyName: true } },
              },
            },
          },
        },
        attendances: { orderBy: { date: "desc" }, take: 90 },
        statusEvents: { orderBy: { startedAt: "desc" }, take: 400 },
        leaveRequests: {
          where: { status: "APPROVED" },
          orderBy: { startDate: "desc" },
          take: 60,
        },
        workSessions: {
          include: { project: { select: { id: true, name: true } } },
          orderBy: { startedAt: "desc" },
          take: 100,
        },
        kyc: {
          select: {
            status: true,
            submittedAt: true,
            reviewedAt: true,
            rejectionReason: true,
          },
        },
      },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    const isSelf = authRes.employeeId === employee.id || authRes.id === employee.userId;

    if (authRes.activeRole !== "OWNER" && !isSubAdminAllowed && !isSelf) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You cannot access another employee's profile" },
        { status: 403 }
      );
    }

    const { kyc, ...empSafe } = employee as typeof employee & { kyc?: any };
    const [pendingLeaveRequests, shiftConfig] = await Promise.all([
      prisma.leaveRequest.findMany({
        where: { employeeId: employee.id, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      getAttendanceShiftConfig(),
    ]);

    const responseData = {
      ...empSafe,
      salaryMonthly: canViewCompensation || isSelf ? employee.salaryMonthly : undefined,
      kycSummary: kyc
        ? {
            status: kyc.status,
            submittedAt: kyc.submittedAt,
            reviewedAt: kyc.reviewedAt,
            rejectionReason: kyc.rejectionReason,
          }
        : {
            status: "NOT_SUBMITTED",
            submittedAt: null,
            reviewedAt: null,
            rejectionReason: null,
          },
      pendingLeaveRequests,
      shiftConfig,
    };

    return NextResponse.json({ success: true, data: responseData });
  } catch (error) {
    console.error("GET /api/employees/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch employee" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "employees");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = updateEmployeeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }
    const body = parsed.data;

    // Strictly block ANY non-OWNER from assigning OWNER or SUB_ADMIN roles or editing permissions
    if (
      authRes.activeRole !== "OWNER" &&
      (body.role === "OWNER" || body.role === "SUB_ADMIN" || body.subAdminPermissions !== undefined)
    ) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only the Owner can manage Owner or Sub-Admin privileges" },
        { status: 403 }
      );
    }

    // Never allow promoting anyone to OWNER via API PATCH (prevent accidental or malicious escalation)
    if (body.role === "OWNER") {
      return NextResponse.json(
        { success: false, error: "Forbidden: OWNER role cannot be assigned via employee profile update" },
        { status: 403 }
      );
    }

    const existing = await prisma.employee.findFirst({
      where: {
        OR: [
          { id },
          { employeeIdCode: id },
          { userId: id },
          { memberships: { some: { id } } },
        ],
      },
      include: { user: { select: { id: true, activeRole: true } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    // Protect OWNER and SUB_ADMIN targets from non-OWNER mutations (and block self-role modification)
    if (authRes.activeRole !== "OWNER") {
      if (existing.user.activeRole === "OWNER" || existing.user.activeRole === "SUB_ADMIN") {
        return NextResponse.json(
          { success: false, error: "Forbidden: Only the Owner can modify Owner or Sub-Admin accounts" },
          { status: 403 }
        );
      }
      if (existing.userId === authRes.id && body.role !== undefined) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Cannot change your own role" },
          { status: 403 }
        );
      }
    }

    const updatedEmployee = await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: existing.id },
        data: {
          salaryMonthly: body.salaryMonthly !== undefined ? body.salaryMonthly : undefined,
          status: body.status,
        },
      });

      const userUpdateData: Record<string, any> = {};
      let revokeSession = false;

      if (body.name !== undefined) userUpdateData.name = body.name;
      if (body.designation !== undefined) userUpdateData.designation = body.designation;
      if (body.department !== undefined) userUpdateData.department = body.department;

      if (body.isActive !== undefined) {
        if (existing.user.activeRole === "OWNER" && body.isActive === false) {
          throw new Error("CANNOT_DEACTIVATE_OWNER");
        }
        userUpdateData.isActive = body.isActive;
        if (!body.isActive) revokeSession = true;
      }

      if (body.role !== undefined && existing.user.activeRole !== "OWNER") {
        userUpdateData.activeRole = body.role;
        revokeSession = true;
      }

      if (body.subAdminPermissions !== undefined && authRes.activeRole === "OWNER") {
        if (Array.isArray(body.subAdminPermissions)) {
          userUpdateData.subAdminPermissions = JSON.stringify(body.subAdminPermissions);
        } else if (typeof body.subAdminPermissions === "string") {
          const p = JSON.parse(body.subAdminPermissions);
          userUpdateData.subAdminPermissions = Array.isArray(p) ? JSON.stringify(p) : "[]";
        }
        revokeSession = true;
      }

      if (revokeSession) {
        userUpdateData.tokenVersion = { increment: 1 };
      }

      if (Object.keys(userUpdateData).length > 0) {
        await tx.user.update({
          where: { id: existing.userId },
          data: userUpdateData,
        });
      }

      return tx.employee.findUnique({
        where: { id: existing.id },
        include: { user: { select: SAFE_USER_SELECT } },
      });
    });

    await logActivityEvent({
      eventType: "EMPLOYEE_UPDATED",
      actorId: authRes.id,
      entityType: "EMPLOYEE",
      entityId: existing.id,
      metadata: { fields: Object.keys(body) },
    });

    return NextResponse.json({ success: true, data: updatedEmployee });
  } catch (error: any) {
    if (error?.message === "CANNOT_DEACTIVATE_OWNER") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Cannot deactivate an Owner account" },
        { status: 403 }
      );
    }
    console.error("PATCH /api/employees/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update employee" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Strictly OWNER-only (never delegated to SUB_ADMIN)
  const authRes = await requireRole(["OWNER"]);
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only the Owner can remove employees" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const employee = await prisma.employee.findUnique({
      where: { id },
      select: { id: true, userId: true, employeeIdCode: true, user: { select: { activeRole: true } } },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    if (employee.userId === authRes.id || employee.user.activeRole === "OWNER") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Cannot delete your own or an Owner account" },
        { status: 403 }
      );
    }

    await prisma.$transaction([
      prisma.employee.delete({ where: { id: employee.id } }),
      prisma.user.update({
        where: { id: employee.userId },
        data: {
          isActive: false,
          activeRole: "DEACTIVATED",
          tokenVersion: { increment: 1 },
        },
      }),
      prisma.userRole.deleteMany({ where: { userId: employee.userId } }),
    ]);

    await logActivityEvent({
      eventType: "EMPLOYEE_DELETED",
      actorId: authRes.id,
      entityType: "EMPLOYEE",
      entityId: employee.id,
      metadata: { employeeIdCode: employee.employeeIdCode },
    });

    return NextResponse.json({ success: true, data: "Employee deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/employees/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete employee" }, { status: 500 });
  }
}
