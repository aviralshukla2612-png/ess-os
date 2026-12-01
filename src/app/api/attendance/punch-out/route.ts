import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { CheckOutSchema } from "@/lib/attendance/types";

export async function POST(req: NextRequest) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = CheckOutSchema.safeParse(rawBody || {});
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid punch-out payload" },
        { status: 400 }
      );
    }

    const data = await AttendanceService.checkOut(authRes, parsed.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("POST /api/attendance/punch-out error:", error);
    return NextResponse.json({ success: false, error: "Failed to record punch-out" }, { status: 500 });
  }
}
