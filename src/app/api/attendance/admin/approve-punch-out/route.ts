import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import {
  calculateNetWorkAndBreakMinutes,
  isSecondHalfArrival,
} from "@/lib/attendance/dateUtils";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const approveSchema = z.object({
  attendanceId: z.string().trim().min(1, "attendanceId is required"),
  action: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(400).optional(),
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

    const { attendanceId, action, rejectionReason } = parsed.data;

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

      const breakEvents = await prisma.employeeStatusEvent.findMany({
        where: {
          employeeId: attendance.employeeId,
          startedAt: { gte: attendance.punchIn, lte: punchOutTime },
          statusType: { not: "WORKING" },
        },
        select: { startedAt: true, endedAt: true, statusType: true, notes: true },
      });

      const { netWorkMinutes } = calculateNetWorkAndBreakMinutes(
        attendance.punchIn,
        punchOutTime,
        breakEvents
      );

      // Determine final status accurately: existing HALF_DAY or < 4h = HALF_DAY, late stays LATE, otherwise EARLY_OUT
      const isSecondHalf =
        attendance.status === "HALF_DAY" || isSecondHalfArrival(attendance.punchIn);
      const finalStatus =
        isSecondHalf || netWorkMinutes < 240
          ? "HALF_DAY"
          : attendance.status === "LATE"
          ? "LATE"
          : "EARLY_OUT";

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
            punchOutRejectionReason: null,
            punchOut: punchOutTime,
            totalMinutes: netWorkMinutes,
            status: finalStatus,
          },
        });

        if (res.count === 0) return 0;

        // Safely close any remaining open events, guaranteeing endedAt >= startedAt (zero negative durations)
        const openEvents = await tx.employeeStatusEvent.findMany({
          where: {
            employeeId: attendance.employeeId,
            endedAt: null,
            startedAt: { gte: attendance.punchIn, lte: now },
          },
          select: { id: true, startedAt: true },
        });
        for (const ev of openEvents) {
          const safeEnd = ev.startedAt > punchOutTime ? ev.startedAt : punchOutTime;
          await tx.employeeStatusEvent.update({
            where: { id: ev.id },
            data: { endedAt: safeEnd },
          });
        }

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
        metadata: { employeeId: attendance.employeeId, netWorkMinutes, finalStatus },
      });

      if (attendance.employee.userId) {
        await createAndSendNotification({
          recipientId: attendance.employee.userId,
          title: "Early Punch-Out Approved",
          message: `Your early punch-out request has been approved and your shift closed (${Math.floor(netWorkMinutes / 60)}h ${netWorkMinutes % 60}m net work).`,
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

    // REJECT: clear stale punchOutReason so salary logic never misclassifies it, record rejectionReason, and reopen WORKING event cleanly
    const now = new Date();
    const rejected = await prisma.$transaction(async (tx) => {
      const res = await tx.attendance.updateMany({
        where: { id: attendanceId, punchOutRequestStatus: "PENDING", punchOut: null },
        data: {
          punchOutRequestStatus: "REJECTED",
          punchOutApprovedById: authRes.id,
          punchOutReason: null,
          punchOutRejectionReason: rejectionReason || null,
        },
      });
      if (res.count === 0) return 0;

      const openEvents = await tx.employeeStatusEvent.count({
        where: { employeeId: attendance.employeeId, endedAt: null, startedAt: { gte: attendance.punchIn } },
      });
      if (openEvents === 0) {
        await tx.employeeStatusEvent.create({
          data: {
            employeeId: attendance.employeeId,
            statusType: "WORKING",
            startedAt: now,
            notes: "Resumed shift after early punch-out rejection",
          },
        });
      }
      return res.count;
    });

    if (rejected === 0) {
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
      metadata: { employeeId: attendance.employeeId, rejectionReason: rejectionReason || null },
    });

    if (attendance.employee.userId) {
      await createAndSendNotification({
        recipientId: attendance.employee.userId,
        title: "Early Punch-Out Declined",
        message: rejectionReason
          ? `Your early punch-out request was declined: "${rejectionReason}". Your work clock has resumed.`
          : "Your early punch-out request was declined. Your work clock has resumed.",
        type: "PUNCH_OUT_REJECTED",
        urgency: "HIGH",
        linkUrl: "/attendance",
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: "Early punch-out request rejected and shift resumed.",
    });
  } catch (error) {
    console.error("POST /api/attendance/admin/approve-punch-out error:", error);
    return NextResponse.json({ success: false, error: "Failed to process approval" }, { status: 500 });
  }
}
