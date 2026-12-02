import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const updateDocSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  category: z
    .enum(["GENERAL", "SCOPE_OF_WORK", "ARCHITECTURE", "SPEC", "HANDOVER", "API", "RUNBOOK"])
    .optional(),
  visibility: z.enum(["INTERNAL", "CLIENT_VISIBLE"]).optional(),
  approvalStatus: z.enum(["DRAFT", "PENDING_APPROVAL"]).optional(),
  content: z.string().trim().min(1).max(50_000).optional(),
  changeReason: z.string().trim().max(300).optional(),
});

export async function PATCH(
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
    const rawBody = await req.json().catch(() => null);
    const parsed = updateDocSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const existing = await prisma.projectDocument.findUnique({
      where: { id },
      include: {
        project: {
          include: {
            memberships: {
              where: { isActive: true },
              select: { employeeId: true, employee: { select: { userId: true } } },
            },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Document not found" }, { status: 404 });
    }

    const canManage = authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
    const isAssigned = existing.project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );
    if (!canManage && !isAssigned) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = parsed.data;
    const contentChanged = body.content !== undefined && body.content !== existing.content;
    const nextVersion = contentChanged ? existing.version + 1 : existing.version;
    const nextApprovalStatus =
      body.approvalStatus ??
      (contentChanged && existing.approvalStatus === "APPROVED"
        ? "PENDING_APPROVAL"
        : existing.approvalStatus);
    const nextVisibility =
      nextApprovalStatus === "PENDING_APPROVAL"
        ? "CLIENT_VISIBLE"
        : body.visibility ?? existing.visibility;

    const updated = await prisma.projectDocument.update({
      where: { id: existing.id },
      data: {
        title: body.title ?? existing.title,
        category: body.category ?? existing.category,
        visibility: nextVisibility,
        approvalStatus: nextApprovalStatus,
        ...(contentChanged
          ? {
              content: body.content!,
              version: nextVersion,
              updatedById: authRes.id,
              ...(existing.approvalStatus === "APPROVED"
                ? { approvedByName: null, approvedAt: null }
                : {}),
              versions: {
                create: {
                  version: nextVersion,
                  content: body.content!,
                  changeReason: body.changeReason || `Updated to v${nextVersion}`,
                  updatedById: authRes.id,
                },
              },
            }
          : {}),
      },
    });

    await logActivityEvent({
      eventType: "PROJECT_DOC_UPDATED",
      actorId: authRes.id,
      entityType: "PROJECT_DOCUMENT",
      entityId: updated.id,
      projectId: updated.projectId,
      metadata: {
        title: updated.title,
        version: nextVersion,
        visibility: updated.visibility,
        approvalStatus: updated.approvalStatus,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/docs/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update document" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const canManage = authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
  if (!canManage) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.projectDocument.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Document not found" }, { status: 404 });
    }

    if (existing.approvalStatus === "APPROVED") {
      return NextResponse.json(
        { success: false, error: "Client-signed documents are locked for audit integrity and cannot be deleted." },
        { status: 409 }
      );
    }

    await prisma.projectDocument.delete({ where: { id: existing.id } });
    await logActivityEvent({
      eventType: "PROJECT_DOC_DELETED",
      actorId: authRes.id,
      entityType: "PROJECT_DOCUMENT",
      entityId: existing.id,
      projectId: existing.projectId,
      metadata: { title: existing.title },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/docs/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete document" }, { status: 500 });
  }
}
