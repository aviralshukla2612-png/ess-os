import { NextResponse } from "next/server";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { requireAuth, requireRole, hasSubAdminModule } from "@/lib/auth";
import { projectUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

const safeFormatDate = (dateVal: any, fallback = "TBD") => {
  if (!dateVal) return fallback;
  try {
    const d = new Date(dateVal);
    return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString();
  } catch {
    return fallback;
  }
};

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const project = await prisma.project.findFirst({
      where: { OR: [{ id }, { projectNumber: id }] },
      include: {
        client: { select: { id: true, companyName: true } },
        invoices: { select: { grandTotal: true, status: true, dueDate: true } },
        portalTokens: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        tasks: {
          include: { assignedTo: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
        documents: {
          include: { updatedBy: { select: { name: true } } },
          orderBy: { updatedAt: "desc" },
        },
        changeRequests: { orderBy: { createdAt: "desc" } },
        clientUpdates: {
          include: { author: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        memberships: {
          include: {
            employee: {
              select: {
                id: true,
                userId: true,
                user: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const memberships = project.memberships || [];
    const canManageProjects =
      authRes.activeRole === "OWNER" ||
      authRes.activeRole === "SALES" ||
      hasSubAdminModule(authRes, "projects") ||
      hasSubAdminModule(authRes, "overview");

    const isAssigned = memberships.some(
      (m) =>
        m.isActive &&
        (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id)
    );

    if (!canManageProjects && !isAssigned) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You are not assigned to this project workspace" },
        { status: 403 }
      );
    }

    const hideFinancials = !canManageProjects;
    const now = new Date();
    const paidValue = project.invoices
      .filter((i) => i.status === "PAID")
      .reduce((s, i) => s + (i.grandTotal || 0), 0);
    const overdueValue = project.invoices
      .filter((i) => i.status === "OVERDUE" || (i.status === "UNPAID" && new Date(i.dueDate) < now))
      .reduce((s, i) => s + (i.grandTotal || 0), 0);

    const tmMembership = memberships.find(
      (m) => (m.roleInProject === "TM" || m.roleInProject === "Tech Lead") && m.isActive
    );
    const activeTasks = project.tasks.filter((t) => t.status !== "ARCHIVED");
    const completedTasks = activeTasks.filter((t) => t.status === "COMPLETED" || t.status === "DONE");
    const calculatedProgress =
      activeTasks.length > 0
        ? Math.round((completedTasks.length / activeTasks.length) * 100)
        : project.progressPercentage || 0;

    return NextResponse.json({
      success: true,
      data: {
        id: project.id,
        projectCode: project.projectNumber || project.id,
        name: project.name || "Untitled Project",
        clientId: project.clientId,
        clientName: project.client ? project.client.companyName : "Client Account",
        portalToken: project.portalTokens[0]?.token || null,
        tmId: tmMembership?.employee?.id || "UNASSIGNED",
        tmName: tmMembership?.employee?.user?.name
          ? `${tmMembership.employee.user.name} (Tech Lead)`
          : "Unassigned",
        progress: calculatedProgress,
        currentStage: project.status || "PLANNING",
        status: project.status || "PLANNING",
        priority: project.priority || "MEDIUM",
        health: project.priority === "URGENT" || project.priority === "HIGH" ? "AT_RISK" : "ON_TRACK",
        contractValue: hideFinancials ? null : project.contractValue || 0,
        paidValue: hideFinancials ? null : Math.round(paidValue * 100) / 100,
        overdueValue: hideFinancials ? null : Math.round(overdueValue * 100) / 100,
        deadline: safeFormatDate(project.targetDeadline, "TBD"),
        targetDeadline: project.targetDeadline,
        stagingUrl: project.stagingUrl || null,
        liveUrl: project.liveUrl || null,
        designUrl: project.designUrl || null,
        scopeItems: project.scopeText ? project.scopeText.split("\n").filter(Boolean) : [],
        teamMembers: memberships.map((m) => ({
          id: m.id,
          membershipId: m.id,
          employeeId: m.employee?.id || m.employeeId,
          name: m.employee?.user?.name || "Team Member",
          email: m.employee?.user?.email || "",
          role: m.roleInProject || "Member",
          active: m.isActive,
          assignedDate: safeFormatDate(m.assignedAt, "Recently"),
          compensationAmount: hideFinancials ? null : m.compensationAmount,
        })),
        removalHistory: memberships
          .filter((m) => !m.isActive)
          .map((m) => ({
            id: m.id,
            membershipId: m.id,
            employeeId: m.employee?.id || m.employeeId,
            name: m.employee?.user?.name || "Former Member",
            role: m.roleInProject || "Member",
            removedDate: safeFormatDate(m.removedAt, "Recently"),
            reason: m.removalReason || "Reassigned",
          })),
        tasks: (hideFinancials
          ? project.tasks.filter((t) => t.assignedToId === authRes.id || !t.assignedToId)
          : project.tasks
        ).map((t) => ({
          id: t.id,
          title: t.title || "Task",
          description: t.description || "",
          assignee: t.assignedTo?.name || "Unassigned",
          assigneeId: t.assignedToId,
          status: t.status || "PLANNING",
          priority: t.priority || "MEDIUM",
          isMostImportant: t.isMostImportant || false,
          deadline: safeFormatDate(t.deadline, null as any),
          targetDeadline: t.deadline,
          completedAt: t.completedAt,
        })),
        livingDocs: project.documents.map((d) => ({
          id: d.id,
          title: d.title || "Document",
          version: `v${d.version || 1}.0`,
          lastUpdated: safeFormatDate(d.updatedAt, "Recently"),
          author: d.updatedBy?.name || "Team Member",
          content: d.content || "",
        })),
        changeRequests: project.changeRequests.map((cr) => ({
          id: cr.requestNumber || cr.id,
          title: cr.requestedChange,
          value: hideFinancials ? null : cr.costImpactAmount,
          status: cr.status || "PENDING",
          date: safeFormatDate(cr.createdAt, "Recently"),
        })),
        clientUpdates: project.clientUpdates.map((u) => ({
          id: u.id,
          title: u.title || "Update",
          content: u.content || "",
          authorName: u.author?.name || "Team Member",
          createdAt: u.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/projects/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch project" }, { status: 500 });
  }
}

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
    const parsed = projectUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid project update" },
        { status: 400 }
      );
    }

    const existing = await prisma.project.findFirst({
      where: { OR: [{ id }, { projectNumber: id }] },
      include: {
        memberships: {
          where: { isActive: true },
          select: { employeeId: true, roleInProject: true, employee: { select: { userId: true } } },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const canManageProjects =
      authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");

    const isAssignedTM = existing.memberships.some(
      (m) =>
        (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id) &&
        (m.roleInProject === "TM" || m.roleInProject === "Tech Lead")
    );

    if (!canManageProjects && !isAssignedTM) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only Project Admin or assigned Tech Lead can modify project settings" },
        { status: 403 }
      );
    }

    const updateData: Record<string, any> = { ...parsed.data };
    // Non-admin Tech Leads cannot alter contractValue
    if (!canManageProjects) {
      delete updateData.contractValue;
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: updateData,
    });

    await logActivityEvent({
      eventType: "PROJECT_UPDATED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: project.id,
      projectId: project.id,
      metadata: { fields: Object.keys(updateData) },
    });

    return NextResponse.json({
      success: true,
      data: canManageProjects ? project : { ...project, contractValue: null },
    });
  } catch (error) {
    console.error("PATCH /api/projects/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "projects");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const existing = await prisma.project.findFirst({
      where: { OR: [{ id }, { projectNumber: id }] },
      select: { id: true, name: true, projectNumber: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    await prisma.project.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "PROJECT_DELETED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: existing.id,
      metadata: { name: existing.name, projectNumber: existing.projectNumber },
    });

    return NextResponse.json({ success: true, message: "Project deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/projects/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete project" }, { status: 500 });
  }
}
