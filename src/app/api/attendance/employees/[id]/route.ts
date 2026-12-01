import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { AttendanceQuerySchema } from "@/lib/attendance/types";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (authResult instanceof NextResponse) return authResult;

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);

    const parsed = AttendanceQuerySchema.safeParse({
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      page: searchParams.get("page") || "1",
      limit: searchParams.get("limit") || "20",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation Error", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await AttendanceService.getEmployeeHistory(
      id,
      {
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        page: parsed.data.page,
        limit: parsed.data.limit,
      },
      authResult
    );

    return NextResponse.json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("GET /api/attendance/employees/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch employee attendance" }, { status: 500 });
  }
}
