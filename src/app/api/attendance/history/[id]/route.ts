import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { logActivityEvent } from "@/lib/events";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "attendance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const existing = await prisma.attendance.findUnique({
      where: { id },
      select: { id: true, employeeId: true, date: true, punchIn: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Attendance record not found" }, { status: 404 });
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange(existing.punchIn || existing.date);

    // Cleanly remove both the attendance record and its day's status events atomically
    await prisma.$transaction([
      prisma.employeeStatusEvent.deleteMany({
        where: {
          employeeId: existing.employeeId,
          startedAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
      prisma.attendance.delete({ where: { id: existing.id } }),
    ]);

    await logActivityEvent({
      eventType: "ATTENDANCE_RECORD_DELETED",
      actorId: authRes.id,
      entityType: "ATTENDANCE",
      entityId: existing.id,
      metadata: { employeeId: existing.employeeId, dateKey },
    });

    return NextResponse.json({
      success: true,
      message: "Attendance record and day status events deleted.",
    });
  } catch (error) {
    console.error("DELETE /api/attendance/history/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete attendance record" }, { status: 500 });
  }
}
