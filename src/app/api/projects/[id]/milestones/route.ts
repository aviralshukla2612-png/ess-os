import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createMilestoneSchema = z.object({
  title: z.string().trim().min(2, "Milestone title is required").max(200),
  amount: z.coerce.number().finite().positive("Amount must be greater than 0").max(1_000_000_000),
  dueDate: z.string().trim().refine((v) => !Number.isNaN(new Date(v).getTime()), "Valid due date is required"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, false);
  if ("error" in access) return access.error;

  const milestones = await prisma.paymentMilestone.findMany({
    where: { projectId: access.project.id },
    orderBy: { dueDate: "asc" },
  });

  return NextResponse.json({ success: true, data: milestones });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  if (!access.isAdmin && !access.isFinanceAdmin) {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only Owner or Finance/Project Admin can manage payment milestones" },
      { status: 403 }
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createMilestoneSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid milestone payload" },
        { status: 400 }
      );
    }

    const created = await prisma.paymentMilestone.create({
      data: {
        projectId: access.project.id,
        title: parsed.data.title,
        amount: Math.round(parsed.data.amount * 100) / 100,
        dueDate: new Date(parsed.data.dueDate),
        status: "UPCOMING",
        notes: parsed.data.notes || null,
      },
    });

    await logActivityEvent({
      eventType: "PAYMENT_MILESTONE_CREATED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: access.project.id,
      projectId: access.project.id,
      clientId: access.project.clientId,
      metadata: { milestoneId: created.id, title: created.title, amount: created.amount },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects/[id]/milestones error:", error);
    return NextResponse.json({ success: false, error: "Failed to create payment milestone" }, { status: 500 });
  }
}
