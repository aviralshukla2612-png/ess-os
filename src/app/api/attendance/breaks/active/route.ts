import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { parsePaginationParams } from "@/lib/validations";

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  department: true,
  designation: true,
  avatarUrl: true,
} as const;

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER"], "attendance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip } = parsePaginationParams(req.url, 50, 100);
    const { startOfDay, endOfDay } = getISTDayRange();

    // Filter strictly to NON-WORKING active breaks started today (IST)
    const where = {
      endedAt: null,
      statusType: { not: "WORKING" },
      startedAt: { gte: startOfDay, lte: endOfDay },
      employee: { status: "ACTIVE", user: { isActive: true } },
    };

    const [total, activeBreaks] = await Promise.all([
      prisma.employeeStatusEvent.count({ where }),
      prisma.employeeStatusEvent.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          employeeId: true,
          statusType: true,
          startedAt: true,
          endedAt: true,
          notes: true,
          employee: {
            select: {
              id: true,
              employeeIdCode: true,
              user: { select: SAFE_USER_SELECT },
            },
          },
        },
        orderBy: { startedAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: activeBreaks,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/attendance/breaks/active error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch active breaks" }, { status: 500 });
  }
}
