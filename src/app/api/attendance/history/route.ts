import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { AttendanceQuerySchema } from "@/lib/attendance/types";

/**
 * GET /api/attendance/history
 * Pure read-only handler (ZERO global DB mutations on GET).
 * Delegates cleanly to the canonical paginated, zero-N+1 AttendanceService.listAttendance.
 */
export async function GET(req: NextRequest) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { searchParams } = new URL(req.url);
    const rawQuery: Record<string, string> = {};
    for (const [key, value] of searchParams.entries()) {
      if (value !== undefined && value !== "") rawQuery[key] = value;
    }

    if (!rawQuery.limit) rawQuery.limit = "50";

    const parsed = AttendanceQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation Error", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await AttendanceService.listAttendance(parsed.data, authRes);

    return NextResponse.json({
      success: true,
      data: result.data.map((r) => ({
        ...r,
        name: r.employeeName,
        employeeIdCode: r.employeeCode,
      })),
      pagination: result.pagination,
    });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("GET /api/attendance/history error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch attendance history" }, { status: 500 });
  }
}
