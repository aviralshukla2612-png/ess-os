import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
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
  const authRes = await requireRole(["OWNER"], "attendance-requests");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const statusFilter = searchParams.get("status") || "ALL";

    const where: any =
      statusFilter === "ALL"
        ? { punchOutRequestStatus: { not: null } }
        : { punchOutRequestStatus: statusFilter };

    const [total, requests] = await Promise.all([
      prisma.attendance.count({ where }),
      prisma.attendance.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          employeeId: true,
          date: true,
          punchIn: true,
          punchOut: true,
          status: true,
          totalMinutes: true,
          punchOutReason: true,
          punchOutRequestStatus: true,
          punchOutRequestedAt: true,
          punchOutApprovedById: true,
          punchOutRejectionReason: true,
          employee: {
            select: {
              id: true,
              employeeIdCode: true,
              user: { select: SAFE_USER_SELECT },
            },
          },
        },
        orderBy: { punchOutRequestedAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: requests,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/attendance/pending-punch-outs error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch punch-out requests" }, { status: 500 });
  }
}
