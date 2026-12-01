import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { recalculateProjectProgress } from "@/lib/projectUtils";
import { taskUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: projectId, taskId } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = taskUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid task update" },
        { status: 400 }
      );
    }

    const existingTask = await prisma.task.findFirst({
      where: { id: taskId, projectId },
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

    if (!existingTask) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    const canManageProjects =
      authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
    const isAssignedToProject = existingTask.project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );
    const isTaskOwnerOrAssignee =
      existingTask.assignedToId === authRes.id || existingTask.createdById === authRes.id;

    if (!canManageProjects && !isAssignedToProject && !isTaskOwnerOrAssignee) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = parsed.data;
    const updateData: Record<string, any> = {};

    if (body.title !== undefined) updateData.title = body.title;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.priority !== undefined) updateData.priority = body.priority;
    if (body.isMostImportant !== undefined) updateData.isMostImportant = body.isMostImportant;
    if (body.deadline !== undefined) updateData.deadline = body.deadline;
    if (body.estimatedHours !== undefined) updateData.estimatedHours = body.estimatedHours;

    if (body.assignedToId !== undefined && canManageProjects) {
      let assignedToUserId: string | null = body.assignedToId || null;
      if (assignedToUserId) {
        const employee = await prisma.employee.findFirst({
          where: { OR: [{ id: assignedToUserId }, { userId: assignedToUserId }] },
          select: { userId: true },
        });
        assignedToUserId = employee?.userId || assignedToUserId;
      }
      updateData.assignedToId = assignedToUserId;
    }

    if (body.status !== undefined) {
      updateData.status = body.status;
      updateData.completedAt =
        body.status === "COMPLETED" || body.status === "DONE" ? new Date() : null;
    }

    const updatedTask = await prisma.task.update({
      where: { id: existingTask.id },
      data: updateData,
      include: { assignedTo: { select: { id: true, name: true } } },
    });

    const newProgress = await recalculateProjectProgress(projectId);

    return NextResponse.json({
      success: true,
      data: {
        id: updatedTask.id,
        title: updatedTask.title,
        description: updatedTask.description,
        assignee: updatedTask.assignedTo?.name || "Unassigned",
        assigneeId: updatedTask.assignedToId,
        status: updatedTask.status,
        priority: updatedTask.priority,
        isMostImportant: updatedTask.isMostImportant,
        deadline: updatedTask.deadline ? new Date(updatedTask.deadline).toLocaleDateString() : null,
        completedAt: updatedTask.completedAt,
      },
      progressPercentage: newProgress,
    });
  } catch (error) {
    console.error("PATCH /api/projects/[id]/tasks/[taskId] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: projectId, taskId } = await context.params;

    const existingTask = await prisma.task.findFirst({
      where: { id: taskId, projectId },
      include: {
        project: {
          include: {
            memberships: {
              where: { isActive: true },
              select: { employeeId: true, roleInProject: true, employee: { select: { userId: true } } },
            },
          },
        },
      },
    });

    if (!existingTask) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    const canManageProjects =
      authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
    const isProjectTM = existingTask.project.memberships.some(
      (m) =>
        (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id) &&
        (m.roleInProject === "TM" || m.roleInProject === "Tech Lead")
    );
    const isCreator = existingTask.createdById === authRes.id;

    if (!canManageProjects && !isProjectTM && !isCreator) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Not authorized to delete this task" },
        { status: 403 }
      );
    }

    await prisma.task.deleteMany({
      where: { id: taskId, projectId },
    });

    const newProgress = await recalculateProjectProgress(projectId);

    await logActivityEvent({
      eventType: "TASK_DELETED",
      actorId: authRes.id,
      entityType: "TASK",
      entityId: taskId,
      projectId,
      metadata: { title: existingTask.title },
    });

    return NextResponse.json({
      success: true,
      message: "Task deleted successfully",
      progressPercentage: newProgress,
    });
  } catch (error) {
    console.error("DELETE /api/projects/[id]/tasks/[taskId] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete task" }, { status: 500 });
  }
}
