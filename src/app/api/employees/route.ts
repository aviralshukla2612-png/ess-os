import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole, hasSubAdminModule } from "@/lib/auth";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";

const createEmployeeSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  designation: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
  role: z.enum(["EMPLOYEE", "SALES", "SUB_ADMIN"]).default("EMPLOYEE"),
  subAdminPermissions: z.union([z.array(z.string()), z.string()]).optional(),
  salaryMonthly: z.coerce.number().finite().nonnegative().max(100_000_000).default(0),
  skills: z.array(z.string().trim().max(60)).max(30).optional(),
});

export async function GET(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 100, 100);
    const search = (searchParams.get("search") || "").trim();
    const canViewFullDetails =
      hasSubAdminModule(authRes, "employees") || hasSubAdminModule(authRes, "attendance");

    const where: any = {
      status: "ACTIVE",
      user: { isActive: true },
    };

    if (search) {
      where.OR = [
        { employeeIdCode: { contains: search } },
        { user: { name: { contains: search } } },
        { user: { email: { contains: search } } },
        { user: { department: { contains: search } } },
      ];
    }

    const { startOfDay, endOfDay } = getISTDayRange();

    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          userId: true,
          employeeIdCode: true,
          status: true,
          joiningDate: true,
          salaryMonthly: canViewFullDetails,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              activeRole: true,
              designation: true,
              department: true,
              avatarUrl: true,
              subAdminPermissions: canViewFullDetails,
            },
          },
          memberships: {
            where: { isActive: true },
            select: { project: { select: { id: true, projectNumber: true, name: true } } },
          },
          attendances: canViewFullDetails
            ? {
                where: { date: { gte: startOfDay, lte: endOfDay } },
                orderBy: { punchIn: "desc" },
                take: 2,
              }
            : false,
          workSessions: canViewFullDetails
            ? {
                where: { startedAt: { gte: startOfDay, lte: endOfDay } },
                include: { project: { select: { name: true } } },
                orderBy: { startedAt: "desc" },
                take: 10,
              }
            : false,
        },
      }),
    ]);

    const formatted = employees.map((e: any) => {
      const todayAtt = Array.isArray(e.attendances) ? e.attendances : [];
      const sessions = Array.isArray(e.workSessions) ? e.workSessions : [];
      const isPunchedIn = todayAtt.some((a: any) => a.punchIn && !a.punchOut);
      const isShiftCompleted = todayAtt.some((a: any) => a.punchIn && a.punchOut);

      let permissions: string[] = [];
      if (canViewFullDetails && e.user?.subAdminPermissions) {
        try {
          const parsed = JSON.parse(e.user.subAdminPermissions);
          if (Array.isArray(parsed)) permissions = parsed;
        } catch {
          permissions = [];
        }
      }

      const activeProjects = (e.memberships || []).map((m: any) => m.project?.projectNumber || m.project?.id).filter(Boolean);

      return {
        id: e.id,
        userId: e.user.id,
        employeeId: e.employeeIdCode,
        name: e.user.name,
        email: canViewFullDetails || authRes.activeRole === "SALES" ? e.user.email : undefined,
        role: e.user.activeRole,
        subAdminPermissions: canViewFullDetails ? permissions : undefined,
        designation: e.user.designation,
        department: e.user.department,
        avatarUrl: e.user.avatarUrl,
        salaryMonthly: canViewFullDetails ? e.salaryMonthly : undefined,
        punchedIn: canViewFullDetails ? isPunchedIn : undefined,
        shiftCompleted: canViewFullDetails ? isShiftCompleted : undefined,
        punchInTime: canViewFullDetails && todayAtt[0]?.punchIn ? todayAtt[0].punchIn.toISOString() : null,
        todayWorkSeconds: canViewFullDetails ? (todayAtt[0]?.totalMinutes || 0) * 60 : 0,
        currentProject: sessions[0]?.project?.name || (activeProjects[0] ? "Assigned Project" : "General Workspace"),
        currentTask: sessions[0]?.notes || "",
        assignedProjects: activeProjects,
        todayTimeline: sessions.map((w: any) => ({
          id: w.id,
          startedAt: w.startedAt,
          endedAt: w.endedAt,
          activity: w.notes || w.statusType,
          project: w.project?.name || "General",
          duration: `${w.durationMinutes}m`,
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/employees error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch employees" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "employees");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createEmployeeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid employee payload" },
        { status: 400 }
      );
    }

    const body = parsed.data;

    if (body.role === "SUB_ADMIN" && authRes.activeRole !== "OWNER") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only the Owner can create Sub-Admins" },
        { status: 403 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: body.email },
      select: { id: true },
    });
    if (existingUser) {
      return NextResponse.json({ success: false, error: "Email already exists" }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(body.password, 12);
    const activeRole =
      body.role === "SUB_ADMIN" && authRes.activeRole === "OWNER"
        ? "SUB_ADMIN"
        : body.role === "SALES"
          ? "SALES"
          : "EMPLOYEE";

    let permissionsJson = "[]";
    if (activeRole === "SUB_ADMIN" && authRes.activeRole === "OWNER") {
      if (Array.isArray(body.subAdminPermissions)) {
        permissionsJson = JSON.stringify(body.subAdminPermissions);
      } else if (typeof body.subAdminPermissions === "string") {
        try {
          const p = JSON.parse(body.subAdminPermissions);
          permissionsJson = Array.isArray(p) ? JSON.stringify(p) : "[]";
        } catch {
          permissionsJson = "[]";
        }
      }
    }

    // Collision-safe unique Employee ID code
    const code = `EMP-${crypto.randomInt(1000, 9999)}${crypto.randomBytes(1).toString("hex").toUpperCase()}`;

    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: body.email,
          passwordHash: hashedPassword,
          name: body.name,
          designation: body.designation || (activeRole === "SUB_ADMIN" ? "Sub Administrator" : "Team Member"),
          department: body.department || (activeRole === "SUB_ADMIN" ? "Administration" : "General"),
          activeRole,
          subAdminPermissions: permissionsJson,
        },
        select: {
          id: true,
          email: true,
          name: true,
          designation: true,
          department: true,
          activeRole: true,
          subAdminPermissions: true,
          isActive: true,
          createdAt: true,
        },
      });

      const referenceEmployee = await tx.employee.findFirst({
        orderBy: { createdAt: "asc" },
        select: { sickLeaveTotal: true, casualLeaveTotal: true, paidLeaveTotal: true },
      });

      const newEmployee = await tx.employee.create({
        data: {
          userId: newUser.id,
          employeeIdCode: code,
          salaryMonthly: body.salaryMonthly,
          skillsJson: JSON.stringify(body.skills || []),
          sickLeaveTotal: referenceEmployee?.sickLeaveTotal ?? 10,
          casualLeaveTotal: referenceEmployee?.casualLeaveTotal ?? 15,
          paidLeaveTotal: referenceEmployee?.paidLeaveTotal ?? 15,
        },
      });

      return { user: newUser, employee: newEmployee };
    });

    await logActivityEvent({
      eventType: "EMPLOYEE_CREATED",
      actorId: authRes.id,
      entityType: "EMPLOYEE",
      entityId: result.employee.id,
      metadata: { code, role: activeRole, email: result.user.email },
    });

    return NextResponse.json(
      { success: true, data: { id: result.employee.id, code, user: result.user } },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/employees error:", error);
    return NextResponse.json({ success: false, error: "Failed to create employee" }, { status: 500 });
  }
}
