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
        client: {
          select: {
            id: true,
            companyName: true,
            createdById: true,
            email: true,
            phone: true,
          },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            grandTotal: true,
            paidAmount: true,
            status: true,
            dueDate: true,
            issueDate: true,
            transactionReference: true,
          },
          orderBy: { issueDate: "desc" },
        },
        portalTokens: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        stages: {
          include: {
            checklists: { orderBy: { createdAt: "asc" } },
          },
          orderBy: { orderIndex: "asc" },
        },
        tasks: {
          include: { assignedTo: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
        documents: {
          include: {
            updatedBy: { select: { name: true } },
            versions: {
              include: { updatedBy: { select: { name: true } } },
              orderBy: { version: "desc" },
            },
          },
          orderBy: { updatedAt: "desc" },
        },
        changeRequests: { orderBy: { createdAt: "desc" } },
        discussions: {
          include: {
            createdBy: { select: { id: true, name: true } },
            clientContact: { select: { id: true, name: true, designation: true } },
          },
          orderBy: { date: "desc" },
        },
        paymentMilestones: { orderBy: { dueDate: "asc" } },
        approvals: { orderBy: { createdAt: "desc" }, take: 50 },
        clientUpdates: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                designation: true,
                avatarUrl: true,
              },
            },
          },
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
    const isAdminProjectManager =
      authRes.activeRole === "OWNER" ||
      hasSubAdminModule(authRes, "projects") ||
      hasSubAdminModule(authRes, "overview");

    // Strict Sales territory isolation: SALES can only access projects belonging to clients they created
    const isOwnSalesClient =
      authRes.activeRole === "SALES" &&
      (project.client?.createdById === authRes.id || project.createdById === authRes.id);

    const isAssigned = memberships.some(
      (m) =>
        m.isActive &&
        (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id)
    );

    const isAssignedTM = memberships.some(
      (m) =>
        m.isActive &&
        (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id) &&
        (m.roleInProject === "TM" || m.roleInProject === "Tech Lead")
    );

    if (!isAdminProjectManager && !isOwnSalesClient && !isAssigned) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You are not assigned to this project workspace" },
        { status: 403 }
      );
    }

    const canViewFinancials = isAdminProjectManager || isOwnSalesClient;
    const now = new Date();
    const paidValue = project.invoices
      .filter((i) => i.status === "PAID")
      .reduce((s, i) => s + (i.grandTotal || 0), 0);
    const partialPaidValue = project.invoices
      .filter((i) => i.status !== "PAID" && i.status !== "CANCELLED")
      .reduce((s, i) => s + (i.paidAmount || 0), 0);
    const overdueValue = project.invoices
      .filter((i) => i.status === "OVERDUE" || (i.status === "UNPAID" && new Date(i.dueDate) < now))
      .reduce((s, i) => s + Math.max(0, (i.grandTotal || 0) - (i.paidAmount || 0)), 0);

    const tmMembership = memberships.find(
      (m) => (m.roleInProject === "TM" || m.roleInProject === "Tech Lead") && m.isActive
    );
    const activeTasks = project.tasks.filter((t) => t.status !== "ARCHIVED");
    const completedTasks = activeTasks.filter((t) => t.status === "COMPLETED" || t.status === "DONE");
    const calculatedProgress =
      activeTasks.length > 0
        ? Math.round((completedTasks.length / activeTasks.length) * 100)
        : project.stages.length > 0
        ? Math.round(
            project.stages.reduce((s, st) => s + (st.progressPercentage || 0), 0) / project.stages.length
          )
        : project.progressPercentage || 0;

    const activePortalToken = project.portalTokens.find(
      (t) => t.isActive && new Date(t.expiresAt) > now
    );

    return NextResponse.json({
      success: true,
      data: {
        id: project.id,
        projectCode: project.projectNumber || project.id,
        name: project.name || "Untitled Project",
        description: project.description || "",
        scopeText: project.scopeText || "",
        clientId: project.clientId,
        clientName: project.client ? project.client.companyName : "Client Account",
        clientEmail: project.client?.email || "",
        canManageGovernance: isAdminProjectManager || isAssignedTM,
        canManageFinancials: canViewFinancials,
        portalToken: activePortalToken?.token || null,
        portalTokens: canViewFinancials
          ? project.portalTokens.map((t) => ({
              id: t.id,
              token: t.token,
              label: t.label,
              isActive: t.isActive,
              expiresAt: t.expiresAt,
              lastAccessedAt: t.lastAccessedAt,
              accessCount: t.accessCount,
              createdAt: t.createdAt,
            }))
          : [],
        tmId: tmMembership?.employee?.id || "UNASSIGNED",
        tmName: tmMembership?.employee?.user?.name
          ? `${tmMembership.employee.user.name} (Tech Lead)`
          : "Unassigned",
        progress: calculatedProgress,
        currentStage: project.status || "PLANNING",
        status: project.status || "PLANNING",
        priority: project.priority || "MEDIUM",
        health: project.priority === "URGENT" || project.priority === "HIGH" ? "AT_RISK" : "ON_TRACK",
        contractValue: canViewFinancials ? project.contractValue || 0 : null,
        paidValue: canViewFinancials ? Math.round((paidValue + partialPaidValue) * 100) / 100 : null,
        overdueValue: canViewFinancials ? Math.round(overdueValue * 100) / 100 : null,
        deadline: safeFormatDate(project.targetDeadline, "TBD"),
        targetDeadline: project.targetDeadline,
        stagingUrl: project.stagingUrl || null,
        liveUrl: project.liveUrl || null,
        designUrl: project.designUrl || null,
        scopeItems: project.scopeText ? project.scopeText.split("\n").filter(Boolean) : [],
        stages: project.stages.map((st) => ({
          id: st.id,
          name: st.name,
          orderIndex: st.orderIndex,
          weight: st.weight,
          progressPercentage: st.progressPercentage,
          status: st.status,
          requiresClientSignOff: st.requiresClientSignOff,
          signOffStatus: st.signOffStatus,
          signedOffByName: st.signedOffByName,
          signedOffAt: st.signedOffAt,
          clientFeedback: st.clientFeedback,
          checklists: st.checklists.map((c) => ({
            id: c.id,
            title: c.title,
            status: c.status,
            notes: c.notes,
            required: c.required,
          })),
        })),
        teamMembers: memberships.map((m) => ({
          id: m.id,
          membershipId: m.id,
          employeeId: m.employee?.id || m.employeeId,
          name: m.employee?.user?.name || "Team Member",
          email: m.employee?.user?.email || "",
          role: m.roleInProject || "Member",
          active: m.isActive,
          assignedDate: safeFormatDate(m.assignedAt, "Recently"),
          compensationAmount: canViewFinancials ? m.compensationAmount : null,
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
        tasks: (!canViewFinancials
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
          category: d.category || "GENERAL",
          version: `v${d.version || 1}.0`,
          versionNumber: d.version || 1,
          visibility: d.visibility || "INTERNAL",
          approvalStatus: d.approvalStatus || "DRAFT",
          approvedByName: d.approvedByName || null,
          approvedAt: d.approvedAt || null,
          lockedVersion: d.lockedVersion || null,
          lastUpdated: safeFormatDate(d.updatedAt, "Recently"),
          author: d.updatedBy?.name || "Team Member",
          content: d.content || "",
          versions: d.versions.map((v) => ({
            id: v.id,
            version: v.version,
            content: v.content,
            changeReason: v.changeReason,
            updatedBy: v.updatedBy?.name || "Team Member",
            createdAt: v.createdAt,
          })),
        })),
        changeRequests: project.changeRequests.map((cr) => ({
          id: cr.id,
          requestNumber: cr.requestNumber || cr.id,
          title: cr.requestedChange,
          originalRequirement: cr.originalRequirement,
          requestedChange: cr.requestedChange,
          reason: cr.reason,
          technicalImpact: cr.technicalImpact,
          requestedBy: cr.requestedBy,
          source: cr.source,
          timelineImpactDays: cr.timelineImpactDays,
          estimatedHours: cr.estimatedHours,
          value: canViewFinancials ? cr.costImpactAmount : null,
          costImpactAmount: canViewFinancials ? cr.costImpactAmount : null,
          status: cr.status || "DRAFT",
          clientRespondedByName: cr.clientRespondedByName,
          clientRespondedAt: cr.clientRespondedAt,
          clientDecisionNote: cr.clientDecisionNote,
          date: safeFormatDate(cr.createdAt, "Recently"),
          createdAt: cr.createdAt,
        })),
        discussions: project.discussions.map((d) => ({
          id: d.id,
          date: d.date,
          summary: d.summary,
          discussionText: d.discussionText,
          decisionsText: d.decisionsText,
          actionItemsText: d.actionItemsText,
          visibility: d.visibility,
          acknowledgedByName: d.acknowledgedByName,
          acknowledgedAt: d.acknowledgedAt,
          createdBy: d.createdBy?.name || "Team Member",
          clientContact: d.clientContact?.name || null,
        })),
        paymentMilestones: canViewFinancials
          ? project.paymentMilestones.map((pm) => ({
              id: pm.id,
              title: pm.title,
              amount: pm.amount,
              dueDate: pm.dueDate,
              status: pm.status,
              paidAmount: pm.paidAmount,
              paidAt: pm.paidAt,
              paymentMethod: pm.paymentMethod,
              transactionReference: pm.transactionReference,
              invoiceNumber: pm.invoiceNumber,
              notes: pm.notes,
            }))
          : [],
        invoices: canViewFinancials ? project.invoices : [],
        approvals: project.approvals.map((a) => ({
          id: a.id,
          entityType: a.entityType,
          entityId: a.entityId,
          entityTitle: a.entityTitle,
          entityVersion: a.entityVersion,
          decision: a.decision,
          signerName: a.signerName,
          signerEmail: a.signerEmail,
          notes: a.notes,
          contentSha256: a.contentSha256,
          createdAt: a.createdAt,
        })),
        clientUpdates: project.clientUpdates.map((u) => ({
          id: u.id,
          projectId: u.projectId,
          projectName: project.name,
          projectCode: project.projectNumber,
          title: u.title || "Update",
          content: u.content || "",
          blockers: u.blockers || null,
          healthStatus: u.healthStatus || "ON_TRACK",
          visibility: u.visibility || "INTERNAL",
          authorName: u.author?.name || "Team Member",
          author: {
            id: u.author?.id || "unknown",
            name: u.author?.name || "Team Member",
            email: u.author?.email || "",
            designation: u.author?.designation || "Team Member",
            avatarUrl: u.author?.avatarUrl || null,
            roleInProject: u.author?.designation || "Team Member",
          },
          createdAt: u.createdAt,
          formattedDate: new Date(u.createdAt).toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          }),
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
    if (!canManageProjects) {
      delete updateData.contractValue;
    }

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    for (const [k, v] of Object.entries(updateData)) {
      const prev = (existing as Record<string, unknown>)[k];
      if (String(prev ?? "") !== String(v ?? "")) {
        changes[k] = { before: prev ?? null, after: v ?? null };
      }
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
      metadata: { fields: Object.keys(updateData), changes },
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
