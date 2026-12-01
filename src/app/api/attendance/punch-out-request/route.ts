import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { notifyAdmins } from "@/lib/notifications";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { z } from "zod";

const punchOutReqSchema = z.object({
  reason: z.string().trim().min(3, "A reason for early punch-out is required").max(500),
});

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = punchOutReqSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Reason is required" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findFirst({
      where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "No employee profile linked to your account" },
        { status: 403 }
      );
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange();

    // Strictly require an active open shift today — NEVER fabricate a fake 4-hour record
    const activeAttendance = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        punchOut: null,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      orderBy: { punchIn: "desc" },
    });

    if (!activeAttendance) {
      return NextResponse.json(
        { success: false, error: "No active open shift found for today. You must be punched in first." },
        { status: 400 }
      );
    }

    if (activeAttendance.punchOutRequestStatus === "PENDING") {
      return NextResponse.json(
        { success: false, error: "An early punch-out request is already pending approval." },
        { status: 409 }
      );
    }

    const updated = await prisma.attendance.update({
      where: { id: activeAttendance.id },
      data: {
        punchOutReason: parsed.data.reason,
        punchOutRequestStatus: "PENDING",
        punchOutRequestedAt: new Date(),
      },
    });

    const empName = employee.user?.name || authRes.name;
    notifyAdmins({
      title: `Early Punch-Out Request: ${empName}`,
      message: `${empName} requested early punch-out. Reason: "${parsed.data.reason}".`,
      linkUrl: "/attendance-requests",
      type: "PUNCH_OUT_REQUEST",
      urgency: "HIGH",
      metadata: {
        attendanceId: updated.id,
        employeeId: employee.id,
        reason: parsed.data.reason,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Early punch-out request submitted for admin approval",
      data: updated,
    });
  } catch (error) {
    console.error("POST /api/attendance/punch-out-request error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit punch-out request" }, { status: 500 });
  }
}
