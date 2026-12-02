import { NextResponse } from "next/server";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const broadcastSchema = z.object({
  deadline: z.string().trim().min(1).max(80).optional(),
});

export async function POST(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only Owner can broadcast KYC reminders" },
      { status: 403 }
    );
  }

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = broadcastSchema.safeParse(rawBody);
    const deadlineText = parsed.success && parsed.data.deadline ? parsed.data.deadline : "the end of this week";

    const employees = await prisma.employee.findMany({
      where: {
        status: "ACTIVE",
        user: { isActive: true, activeRole: { not: "OWNER" } },
      },
      select: {
        id: true,
        userId: true,
        kyc: { select: { status: true } },
      },
    });

    // Only notify employees who have NOT submitted or need resubmission (never nag PENDING employees awaiting Owner review)
    const pendingTargets = employees.filter(
      (emp) => !emp.kyc || emp.kyc.status === "NOT_SUBMITTED" || emp.kyc.status === "REJECTED"
    );

    const title = "Mandatory KYC Document Verification";
    const message = `Please submit your Aadhaar, PAN, and Bank KYC documents by ${deadlineText} to avoid payroll delays.`;

    const batchSize = 10;
    let notifiedCount = 0;
    for (let i = 0; i < pendingTargets.length; i += batchSize) {
      const batch = pendingTargets.slice(i, i + batchSize);
      const settled = await Promise.allSettled(
        batch.map((emp) =>
          createAndSendNotification({
            recipientId: emp.userId,
            title,
            message,
            urgency: "HIGH",
            type: "KYC_REMINDER",
            linkUrl: "/kyc",
          })
        )
      );
      notifiedCount += settled.filter((r) => r.status === "fulfilled").length;
    }

    await logActivityEvent({
      eventType: "KYC_REMINDER_BROADCAST",
      actorId: authRes.id,
      entityType: "KYC",
      entityId: "BROADCAST",
      metadata: { notifiedCount, deadline: deadlineText },
    });

    return NextResponse.json({
      success: true,
      message: `Sent KYC reminders to ${notifiedCount} team member(s).`,
      notifiedCount,
    });
  } catch (error) {
    console.error("POST /api/admin/kyc/broadcast-reminder error:", error);
    return NextResponse.json({ success: false, error: "Failed to broadcast KYC reminders" }, { status: 500 });
  }
}
