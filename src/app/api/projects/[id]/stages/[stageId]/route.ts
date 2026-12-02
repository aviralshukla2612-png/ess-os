import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const updateStageSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD"]).optional(),
  progressPercentage: z.coerce.number().min(0).max(100).optional(),
  requiresClientSignOff: z.boolean().optional(),
  signOffStatus: z.enum(["NONE", "READY_FOR_REVIEW", "APPROVED", "REVISION_REQUESTED"]).optional(),
  addChecklistTitle: z.string().trim().min(2).max(200).optional(),
  toggleChecklistId: z.string().trim().min(1).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; stageId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, stageId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = updateStageSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid stage update" },
        { status: 400 }
      );
    }

    const stage = await prisma.projectStage.findFirst({
      where: { id: stageId, projectId: access.project.id },
      include: { checklists: true },
    });

    if (!stage) {
      return NextResponse.json({ success: false, error: "Stage not found" }, { status: 404 });
    }

    const body = parsed.data;

    if (body.addChecklistTitle) {
      await prisma.projectChecklist.create({
        data: {
          stageId: stage.id,
          title: body.addChecklistTitle,
          status: "PENDING",
        },
      });
    }

    if (body.toggleChecklistId) {
      const item = stage.checklists.find((c) => c.id === body.toggleChecklistId);
      if (item) {
        const nextStatus = item.status === "COMPLETED" ? "PENDING" : "COMPLETED";
        await prisma.projectChecklist.update({
          where: { id: item.id },
          data: {
            status: nextStatus,
            completedAt: nextStatus === "COMPLETED" ? new Date() : null,
            completedById: nextStatus === "COMPLETED" ? authRes.id : null,
          },
        });
      }
    }

    // Recompute checklist progress if checklists were modified and explicit progressPercentage wasn't supplied
    let computedProgress = body.progressPercentage;
    if (computedProgress === undefined && (body.addChecklistTitle || body.toggleChecklistId)) {
      const freshItems = await prisma.projectChecklist.findMany({ where: { stageId: stage.id } });
      if (freshItems.length > 0) {
        const done = freshItems.filter((c) => c.status === "COMPLETED").length;
        computedProgress = Math.round((done / freshItems.length) * 100);
      }
    }
    if (body.status === "COMPLETED" && computedProgress === undefined) {
      computedProgress = 100;
    }

    const updated = await prisma.projectStage.update({
      where: { id: stage.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(computedProgress !== undefined ? { progressPercentage: computedProgress } : {}),
        ...(body.requiresClientSignOff !== undefined ? { requiresClientSignOff: body.requiresClientSignOff } : {}),
        ...(body.signOffStatus !== undefined
          ? {
              signOffStatus: body.signOffStatus,
              ...(body.signOffStatus === "READY_FOR_REVIEW" ? { requiresClientSignOff: true } : {}),
            }
          : {}),
      },
      include: { checklists: { orderBy: { createdAt: "asc" } } },
    });

    await logActivityEvent({
      eventType: "PROJECT_STAGE_UPDATED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: access.project.id,
      projectId: access.project.id,
      metadata: { stageId: stage.id, name: updated.name, signOffStatus: updated.signOffStatus },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/projects/[id]/stages/[stageId] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update stage" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; stageId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, stageId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  const deleted = await prisma.projectStage.deleteMany({
    where: { id: stageId, projectId: access.project.id },
  });
  if (deleted.count === 0) {
    return NextResponse.json({ success: false, error: "Stage not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
