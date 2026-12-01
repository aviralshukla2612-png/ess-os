import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { closeDanglingPreviousShifts } from "@/lib/attendance/attendanceService";

function timingSafeBearerMatch(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const supplied = authHeader.slice(7);
  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * POST /crmtesting/api/cron/auto-punch-out
 *
 * Strictly closes ONLY previous-IST-calendar-day open attendance records (punchIn < startOfTodayIST).
 * Never punches out employees currently working today.
 * Fail-closed: requires CRON_SECRET env var + Authorization: Bearer <CRON_SECRET>.
 */
async function handleAutoPunchOut(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    console.error("[auto-punch-out] CRON_SECRET is not configured; refusing unauthenticated execution.");
    return NextResponse.json(
      { success: false, error: "Cron authentication is not configured" },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization");
  if (!timingSafeBearerMatch(authHeader, secret)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const closedCount = await closeDanglingPreviousShifts();

    return NextResponse.json({
      success: true,
      closedCount,
      message:
        closedCount === 0
          ? "No open previous-day records found."
          : `Auto punch-out applied to ${closedCount} previous-day record(s).`,
    });
  } catch (error) {
    console.error("[auto-punch-out] Error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return handleAutoPunchOut(req);
}

export async function GET(req: NextRequest) {
  return handleAutoPunchOut(req);
}
