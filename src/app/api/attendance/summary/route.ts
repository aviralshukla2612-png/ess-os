import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { isValidCalendarDateString } from "@/lib/attendance/dateUtils";

export async function GET(req: NextRequest) {
  const authResult = await requireRole(["OWNER"], "attendance");
  if (authResult instanceof NextResponse) return authResult;

  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date") || undefined;

    if (dateParam && !isValidCalendarDateString(dateParam)) {
      return NextResponse.json(
        { success: false, error: "Invalid date format. Expected valid YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const summary = await AttendanceService.getAttendanceSummary(dateParam, authResult);
    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("[API /api/attendance/summary GET Error]:", error);
    return NextResponse.json({ success: false, error: "Failed to generate attendance summary" }, { status: 500 });
  }
}
