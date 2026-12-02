import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const updateCrSchema = z.object({
  originalRequirement: z.string().trim().min(3).max(2000).optional(),
  requestedChange: z.string().trim().min(3).max(2000).optional(),
  reason: z.string().trim().max(1000).optional().nullable(),
  technicalImpact: z.string().trim().max(2000).optional().nullable(),
  timelineImpactDays: z.coerce.number().int().min(0).max(365).optional(),
  costImpactAmount: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
  estimatedHours: z.coerce.number().finite().min(0).max(10_000).optional(),
  status: z.enum(["DRAFT", "PENDING_ESTIMATE", "PENDING_CLIENT_APPROVAL", "APPROVED", "DECLINED"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; crId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, crId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = updateCrSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid change request update" },
        { status: 400 }
      );
    }

    const existing = await prisma.changeRequest.findFirst({
      where: { id: crId, projectId: access.project.id },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Change request not found" }, { status: 404 });
    }

    const body = parsed.data;
    const nextCost =
      body.costImpactAmount !== undefined
        ? Math.round(body.costImpactAmount * 100) / 100
        : existing.costImpactAmount;
    const nextDays = body.timelineImpactDays !== undefined ? body.timelineImpactDays : existing.timelineImpactDays;

    const updated = await prisma.$transaction(async (tx) => {
      const cr = await tx.changeRequest.update({
        where: { id: existing.id },
        data: {
          ...(body.originalRequirement !== undefined ? { originalRequirement: body.originalRequirement } : {}),
          ...(body.requestedChange !== undefined ? { requestedChange: body.requestedChange } : {}),
          ...(body.reason !== undefined ? { reason: body.reason } : {}),
          ...(body.technicalImpact !== undefined ? { technicalImpact: body.technicalImpact } : {}),
          timelineImpactDays: nextDays,
          costImpactAmount: nextCost,
          ...(body.estimatedHours !== undefined ? { estimatedHours: body.estimatedHours } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.status === "APPROVED" && existing.status !== "APPROVED"
            ? { approvedById: authRes.id, approvedAt: new Date() }
            : {}),
        },
      });

      // Automatically sync Project.contractValue & targetDeadline once when CR transitions to APPROVED
      if (body.status === "APPROVED" && existing.status !== "APPROVED") {
        const proj = await tx.project.findUnique({
          where: { id: access.project.id },
          select: { contractValue: true, targetDeadline: true },
        });
        if (proj) {
          const nextDeadline =
            proj.targetDeadline && nextDays > 0
              ? new Date(proj.targetDeadline.getTime() + nextDays * 86_400_000)
              : proj.targetDeadline;
          await tx.project.update({
            where: { id: access.project.id },
            data: {
              contractValue: Math.round(((proj.contractValue || 0) + nextCost) * 100) / 100,
              ...(nextDeadline ? { targetDeadline: nextDeadline } : {}),
            },
          });
        }
      }

      return cr;
    });

    await logActivityEvent({
      eventType: "CHANGE_REQUEST_UPDATED",
      actorId: authRes.id,
      entityType: "CHANGE_REQUEST",
      entityId: updated.id,
      projectId: access.project.id,
      clientId: access.project.clientId,
      metadata: { requestNumber: updated.requestNumber, status: updated.status, costImpactAmount: updated.costImpactAmount },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/projects/[id]/change-requests/[crId] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update change request" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; crId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, crId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  const existing = await prisma.changeRequest.findFirst({
    where: { id: crId, projectId: access.project.id },
  });
  if (!existing) {
    return NextResponse.json({ success: false, error: "Change request not found" }, { status: 404 });
  }
  if (existing.status === "APPROVED") {
    return NextResponse.json(
      { success: false, error: "Approved change requests are part of the permanent audit trail and cannot be deleted." },
      { status: 409 }
    );
  }

  await prisma.changeRequest.delete({ where: { id: existing.id } });
  return NextResponse.json({ success: true });
}
