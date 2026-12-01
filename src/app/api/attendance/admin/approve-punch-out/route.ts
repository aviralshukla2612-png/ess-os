import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { calculateNetWorkAndBreakMinutes } from "@/lib/attendance/dateUtils";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const approveSchema = z.object({
  attendanceId: z.string().trim().min(1, "attendanceId is required"),
  action: z.enum(["APPROVE", "REJECT"]),
});

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "attendance-requests");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = approveSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const { attendanceId, action } = parsed.data;

    const attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { employee: { select: { id: true, userId: true } } },
    });

    if (!attendance) {
      return NextResponse.json({ success: false, error: "Attendance record not found" }, { status: 404 });
    }

    // Prevent non-OWNER Sub-Admins from approving their own early punch-out
    if (authRes.activeRole !== "OWNER" && attendance.employee.userId === authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You cannot approve or reject your own punch-out request" },
        { status: 403 }
      );
    }

    if (attendance.punchOutRequestStatus !== "PENDING") {
      return NextResponse.json(
        { success: false, error: "Request has already been processed." },
        { status: 409 }
      );
    }

    if (action === "APPROVE") {
      const punchOutTime = attendance.punchOutRequestedAt || new Date();
      const now = new Date();

      // Fetch breaks strictly inside [punchIn, punchOutTime] so breaks cannot yield negative minutes
      const breakEvents = await prisma.employeeStatusEvent.findMany({
        where: {
          employeeId: attendance.employeeId,
          startedAt: { gte: attendance.punchIn, lte: punchOutTime },
          statusType: { not: "WORKING" },
        },
        select: { startedAt: true, endedAt: true },
      });

      const { netWorkMinutes } = calculateNetWorkAndBreakMinutes(
        attendance.punchIn,
        punchOutTime,
        breakEvents
      );

      const claimed = await prisma.$transaction(async (tx) => {
        const res = await tx.attendance.updateMany({
          where: {
            id: attendanceId,
            punchOutRequestStatus: "PENDING",
            punchOut: null,
          },
          data: {
            punchOutRequestStatus: "APPROVED",
            punchOutApprovedById: authRes.id,
            punchOut: punchOutTime,
            totalMinutes: netWorkMinutes,
            status: attendance.status === "LATE" ? "LATE" : "COMPLETED",
          },
        });

        if (res.count === 0) return 0;

        // Close ALL open shift events for this employee up to now (prevents dangling post-request breaks)
        await tx.employeeStatusEvent.updateMany({
          where: {
            employeeId: attendance.employeeId,
            endedAt: null,
            startedAt: { gte: attendance.punchIn, lte: now },
          },
          data: { endedAt: punchOutTime },
        });

        return res.count;
      });

      if (claimed === 0) {
        return NextResponse.json(
          { success: false, error: "Request was already processed or shift already closed." },
          { status: 409 }
        );
      }

      await logActivityEvent({
        eventType: "PUNCH_OUT_REQUEST_APPROVED",
        actorId: authRes.id,
        entityType: "ATTENDANCE",
        entityId: attendance.id,
        metadata: { employeeId: attendance.employeeId, netWorkMinutes },
      });

      if (attendance.employee.userId) {
        await createAndSendNotification({
          recipientId: attendance.employee.userId,
          title: "Early Punch-Out Approved",
          message: "Your early punch-out request has been approved and your shift has been closed.",
          type: "PUNCH_OUT_APPROVED",
          urgency: "HIGH",
          linkUrl: "/attendance",
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        message: "Early punch-out approved and shift closed.",
      });
    }

    // REJECT
    const rejected = await prisma.attendance.updateMany({
      where: { id: attendanceId, punchOutRequestStatus: "PENDING" },
      data: {
        punchOutRequestStatus: "REJECTED",
        punchOutApprovedById: authRes.id,
      },
    });

    if (rejected.count === 0) {
      return NextResponse.json(
        { success: false, error: "Request was already processed." },
        { status: 409 }
      );
    }

    await logActivityEvent({
      eventType: "PUNCH_OUT_REQUEST_REJECTED",
      actorId: authRes.id,
      entityType: "ATTENDANCE",
      entityId: attendance.id,
      metadata: { employeeId: attendance.employeeId },
    });

    if (attendance.employee.userId) {
      await createAndSendNotification({
        recipientId: attendance.employee.userId,
        title: "Early Punch-Out Rejected",
        message: "Your early punch-out request was declined. Please continue your shift.",
        type: "PUNCH_OUT_REJECTED",
        urgency: "HIGH",
        linkUrl: "/attendance",
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: "Early punch-out request rejected.",
    });
  } catch (error) {
    console.error("POST /api/attendance/admin/approve-punch-out error:", error);
    return NextResponse.json({ success: false, error: "Failed to process approval" }, { status: 500 });
  }
}
