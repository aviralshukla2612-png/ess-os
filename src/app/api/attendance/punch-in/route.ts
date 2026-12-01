import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { CheckInSchema } from "@/lib/attendance/types";

export async function POST(req: NextRequest) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const userAgent = req.headers.get("user-agent") || "";
    const isMobile = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);
    if (isMobile) {
      return NextResponse.json(
        {
          success: false,
          error: "Punch-in is restricted to Desktop/Laptop browsers.",
        },
        { status: 403 }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = CheckInSchema.safeParse(rawBody || {});
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid punch-in payload" },
        { status: 400 }
      );
    }

    // Never trust body.employeeId — AttendanceService resolves strictly from authenticated session
    const data = await AttendanceService.checkIn(authRes, parsed.data);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("POST /api/attendance/punch-in error:", error);
    return NextResponse.json({ success: false, error: "Failed to record punch-in" }, { status: 500 });
  }
}
