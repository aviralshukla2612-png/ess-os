import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { recalculateProjectProgress } from "@/lib/projectUtils";
import { taskCreateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: projectId } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = taskCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid task payload" },
        { status: 400 }
      );
    }

    const project = await prisma.project.findFirst({
      where: { OR: [{ id: projectId }, { projectNumber: projectId }] },
      include: {
        memberships: {
          where: { isActive: true },
          select: { employeeId: true, employee: { select: { userId: true } } },
        },
      },
    });
    if (!project) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const canManageProjects =
      authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
    const isAssigned = project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );

    if (!canManageProjects && !isAssigned) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You are not assigned to this project" },
        { status: 403 }
      );
    }

    const body = parsed.data;
    let assignedToUserId: string | null = body.assignedToId || null;

    if (assignedToUserId) {
      const employee = await prisma.employee.findFirst({
        where: { OR: [{ id: assignedToUserId }, { userId: assignedToUserId }] },
        select: { userId: true },
      });
      assignedToUserId = employee?.userId || assignedToUserId;
    }

    const newTask = await prisma.task.create({
      data: {
        projectId: project.id,
        title: body.title,
        description: body.description ?? null,
        priority: body.priority,
        status: body.status,
        isMostImportant: body.isMostImportant,
        assignedToId: assignedToUserId,
        deadline: body.deadline ?? null,
        estimatedHours: body.estimatedHours,
        createdById: authRes.id,
      },
      include: {
        assignedTo: { select: { id: true, name: true } },
      },
    });

    const newProgress = await recalculateProjectProgress(project.id);

    await logActivityEvent({
      eventType: "TASK_CREATED",
      actorId: authRes.id,
      entityType: "TASK",
      entityId: newTask.id,
      projectId: project.id,
      metadata: { title: newTask.title },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: newTask.id,
          title: newTask.title,
          description: newTask.description,
          assignee: newTask.assignedTo?.name || "Unassigned",
          assigneeId: newTask.assignedToId,
          status: newTask.status,
          priority: newTask.priority,
          isMostImportant: newTask.isMostImportant,
          deadline: newTask.deadline ? new Date(newTask.deadline).toLocaleDateString() : null,
        },
        progressPercentage: newProgress,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/projects/[id]/tasks error:", error);
    return NextResponse.json({ success: false, error: "Failed to create task" }, { status: 500 });
  }
}
