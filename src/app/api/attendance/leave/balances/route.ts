import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const patchBalanceSchema = z.object({
  employeeId: z.string().trim().min(1, "employeeId is required"),
  sickLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
  sickLeaveUsed: z.coerce.number().finite().min(0).max(365).optional(),
  casualLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
  casualLeaveUsed: z.coerce.number().finite().min(0).max(365).optional(),
  paidLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
  paidLeaveUsed: z.coerce.number().finite().min(0).max(365).optional(),
});

const bulkBalanceSchema = z.object({
  sickLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
  casualLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
  paidLeaveTotal: z.coerce.number().int().min(0).max(365).optional(),
});

const SAFE_BALANCE_SELECT = {
  id: true,
  employeeIdCode: true,
  status: true,
  sickLeaveTotal: true,
  sickLeaveUsed: true,
  casualLeaveTotal: true,
  casualLeaveUsed: true,
  paidLeaveTotal: true,
  paidLeaveUsed: true,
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
} as const;

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER"], "leave-requests");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip } = parsePaginationParams(req.url, 50, 100);
    const where = { status: "ACTIVE", user: { isActive: true } };

    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        select: SAFE_BALANCE_SELECT,
        orderBy: { user: { name: "asc" } },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: employees,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/attendance/leave/balances error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch leave balances" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authRes = await requireRole(["OWNER"], "leave-requests");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = patchBalanceSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid leave balance update" },
        { status: 400 }
      );
    }

    const { employeeId, ...fields } = parsed.data;
    const existing = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: fields,
      select: SAFE_BALANCE_SELECT,
    });

    await logActivityEvent({
      eventType: "LEAVE_BALANCE_UPDATED",
      actorId: authRes.id,
      entityType: "EMPLOYEE",
      entityId: employeeId,
      metadata: fields,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/attendance/leave/balances error:", error);
    return NextResponse.json({ success: false, error: "Failed to update leave balance" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // Bulk company-wide quota overwrite restricted strictly to OWNER
  const authRes = await requireRole(["OWNER"]);
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json({ success: false, error: "Forbidden: Owner only" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = bulkBalanceSchema.safeParse(rawBody);
    if (!parsed.success || Object.keys(parsed.data).length === 0) {
      return NextResponse.json(
        { success: false, error: "Provide at least one valid leave quota total" },
        { status: 400 }
      );
    }

    const res = await prisma.employee.updateMany({
      where: { status: "ACTIVE" },
      data: parsed.data,
    });

    await logActivityEvent({
      eventType: "LEAVE_QUOTA_BULK_UPDATED",
      actorId: authRes.id,
      entityType: "EMPLOYEE",
      entityId: "ALL_ACTIVE",
      metadata: { updatedCount: res.count, ...parsed.data },
    });

    return NextResponse.json({
      success: true,
      message: `Updated leave quotas for ${res.count} active employee(s).`,
      updatedCount: res.count,
    });
  } catch (error) {
    console.error("POST /api/attendance/leave/balances error:", error);
    return NextResponse.json({ success: false, error: "Failed to bulk-update leave quotas" }, { status: 500 });
  }
}
