import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const leaveDecisionSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]).optional(),
    action: z.enum(["APPROVE", "REJECT"]).optional(),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .refine((d) => Boolean(d.status || d.action), {
    message: "Either status ('APPROVED'|'REJECTED') or action ('APPROVE'|'REJECT') is required",
  })
  .transform((d) => ({
    status: (d.status || (d.action === "APPROVE" ? "APPROVED" : "REJECTED")) as "APPROVED" | "REJECTED",
    rejectionReason: d.rejectionReason,
  }));

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "leave-requests");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = leaveDecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid status" },
        { status: 400 }
      );
    }

    const { status, rejectionReason } = parsed.data;

    // Atomic interactive transaction eliminates TOCTOU double-deduction, lost updates, and approve-vs-reject races
    const outcome = await prisma.$transaction(async (tx) => {
      const leaveRequest = await tx.leaveRequest.findUnique({
        where: { id },
        include: { employee: { select: { id: true, userId: true, sickLeaveTotal: true, sickLeaveUsed: true, casualLeaveTotal: true, casualLeaveUsed: true, paidLeaveTotal: true, paidLeaveUsed: true } } },
      });

      if (!leaveRequest) {
        return { error: "Leave request not found", httpStatus: 404 as const };
      }

      if (authRes.activeRole !== "OWNER" && leaveRequest.employee.userId === authRes.id) {
        return { error: "Forbidden: You cannot approve or reject your own leave request", httpStatus: 403 as const };
      }

      if (leaveRequest.status !== "PENDING") {
        return { error: "Leave request has already been processed", httpStatus: 409 as const };
      }

      if (status === "APPROVED") {
        if (!Number.isFinite(leaveRequest.days) || leaveRequest.days <= 0) {
          return { error: "Invalid leave days count", httpStatus: 400 as const };
        }

        const emp = leaveRequest.employee;
        const remaining =
          leaveRequest.leaveType === "SICK"
            ? emp.sickLeaveTotal - emp.sickLeaveUsed
            : leaveRequest.leaveType === "CASUAL"
              ? emp.casualLeaveTotal - emp.casualLeaveUsed
              : leaveRequest.leaveType === "PAID"
                ? emp.paidLeaveTotal - emp.paidLeaveUsed
                : -1;

        if (remaining < 0) {
          return { error: "Invalid leaveType on request", httpStatus: 400 as const };
        }
        if (leaveRequest.days > remaining) {
          return { error: `Insufficient leave balance (remaining: ${remaining} day(s))`, httpStatus: 400 as const };
        }

        const claimed = await tx.leaveRequest.updateMany({
          where: { id: leaveRequest.id, status: "PENDING" },
          data: {
            status: "APPROVED",
            approvedById: authRes.id,
            approvedAt: new Date(),
            rejectionReason: null,
          },
        });

        if (claimed.count === 0) {
          return { error: "Leave request was already processed concurrently", httpStatus: 409 as const };
        }

        // Atomic increment avoids lost updates under concurrent approvals
        const incField =
          leaveRequest.leaveType === "SICK"
            ? { sickLeaveUsed: { increment: leaveRequest.days } }
            : leaveRequest.leaveType === "CASUAL"
              ? { casualLeaveUsed: { increment: leaveRequest.days } }
              : { paidLeaveUsed: { increment: leaveRequest.days } };

        await tx.employee.update({
          where: { id: leaveRequest.employeeId },
          data: incField,
        });
      } else {
        const claimed = await tx.leaveRequest.updateMany({
          where: { id: leaveRequest.id, status: "PENDING" },
          data: {
            status: "REJECTED",
            approvedById: authRes.id,
            approvedAt: new Date(),
            rejectionReason: rejectionReason || null,
          },
        });

        if (claimed.count === 0) {
          return { error: "Leave request was already processed concurrently", httpStatus: 409 as const };
        }
      }

      const updated = await tx.leaveRequest.findUnique({ where: { id: leaveRequest.id } });
      return { updated, userId: leaveRequest.employee.userId, leaveRequest };
    });

    if ("error" in outcome) {
      return NextResponse.json({ success: false, error: outcome.error }, { status: outcome.httpStatus });
    }

    await logActivityEvent({
      eventType: status === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
      actorId: authRes.id,
      entityType: "LEAVE_REQUEST",
      entityId: id,
      metadata: {
        employeeId: outcome.leaveRequest.employeeId,
        days: outcome.leaveRequest.days,
        leaveType: outcome.leaveRequest.leaveType,
      },
    });

    if (outcome.userId) {
      await createAndSendNotification({
        recipientId: outcome.userId,
        title: status === "APPROVED" ? "Leave Request Approved" : "Leave Request Declined",
        message:
          status === "APPROVED"
            ? `Your ${outcome.leaveRequest.leaveType} leave for ${outcome.leaveRequest.days} day(s) was approved.`
            : `Your ${outcome.leaveRequest.leaveType} leave request was declined.${rejectionReason ? ` Reason: ${rejectionReason}` : ""}`,
        type: status === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
        urgency: "HIGH",
        linkUrl: "/attendance/leave",
      }).catch(() => {});
    }

    return NextResponse.json({ success: true, data: outcome.updated });
  } catch (error) {
    console.error("PATCH /api/attendance/leave/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to process leave decision" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const leave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: { employee: { select: { id: true, userId: true } } },
    });

    if (!leave) {
      return NextResponse.json({ success: false, error: "Leave request not found" }, { status: 404 });
    }

    const isOwner = authRes.activeRole === "OWNER";
    const isSelf = leave.employee.userId === authRes.id || leave.employeeId === authRes.employeeId;

    if (!isOwner && !isSelf) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only withdraw your own leave request" },
        { status: 403 }
      );
    }

    if (leave.status !== "PENDING") {
      return NextResponse.json(
        { success: false, error: "Only pending leave requests can be cancelled." },
        { status: 409 }
      );
    }

    const deleted = await prisma.leaveRequest.deleteMany({
      where: { id: leave.id, status: "PENDING" },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ success: false, error: "Leave request was already processed" }, { status: 409 });
    }

    await logActivityEvent({
      eventType: "LEAVE_CANCELLED",
      actorId: authRes.id,
      entityType: "LEAVE_REQUEST",
      entityId: leave.id,
      metadata: { employeeId: leave.employeeId, leaveType: leave.leaveType, days: leave.days },
    });

    return NextResponse.json({ success: true, message: "Leave request cancelled." });
  } catch (error) {
    console.error("DELETE /api/attendance/leave/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to cancel leave request" }, { status: 500 });
  }
}
