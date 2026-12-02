import { NextResponse } from "next/server";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { requireAuth, requireRole, hasSubAdminModule } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { projectCreateSchema, parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

const safeFormatDate = (dateVal: any, fallback = "TBD") => {
  if (!dateVal) return fallback;
  try {
    const d = new Date(dateVal);
    return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString();
  } catch {
    return fallback;
  }
};

export async function GET(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const canViewAllProjects =
    authRes.activeRole === "OWNER" ||
    hasSubAdminModule(authRes, "projects") ||
    hasSubAdminModule(authRes, "finance") ||
    hasSubAdminModule(authRes, "overview");

  const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
  const search = (searchParams.get("search") || "").trim();
  const statusFilter = searchParams.get("status") || "ALL";

  const whereClause: any = {};
  if (!canViewAllProjects) {
    const empId = authRes.employeeId;
    const memberFilter = {
      memberships: {
        some: {
          OR: [
            ...(empId ? [{ employeeId: empId }] : []),
            { employee: { userId: authRes.id } },
          ],
          isActive: true,
        },
      },
    };
    if (authRes.activeRole === "SALES") {
      whereClause.OR = [{ client: { createdById: authRes.id } }, memberFilter];
    } else {
      Object.assign(whereClause, memberFilter);
    }
  }

  if (statusFilter !== "ALL") {
    whereClause.status = statusFilter;
  }
  if (search) {
    const searchCond = [
      { name: { contains: search } },
      { projectNumber: { contains: search } },
      { client: { companyName: { contains: search } } },
    ];
    if (whereClause.OR) {
      whereClause.AND = [{ OR: whereClause.OR }, { OR: searchCond }];
      delete whereClause.OR;
    } else {
      whereClause.OR = searchCond;
    }
  }

  try {
    const [total, projects] = await Promise.all([
      prisma.project.count({ where: whereClause }),
      prisma.project.findMany({
        where: whereClause,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          client: { select: { id: true, companyName: true } },
          invoices: { select: { grandTotal: true, status: true, dueDate: true } },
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
            take: 15,
          },
        },
      }),
    ]);

    const hideFinancials = !canViewAllProjects;
    const now = new Date();

    const formatted = projects.map((p) => {
      const memberships = p.memberships || [];
      const tasks = p.tasks || [];
      const documents = p.documents || [];
      const changeRequests = p.changeRequests || [];
      const clientUpdates = p.clientUpdates || [];
      const invoices = p.invoices || [];

      const paidValue = invoices
        .filter((i) => i.status === "PAID")
        .reduce((s, i) => s + (i.grandTotal || 0), 0);
      const overdueValue = invoices
        .filter((i) => i.status === "OVERDUE" || (i.status === "UNPAID" && new Date(i.dueDate) < now))
        .reduce((s, i) => s + (i.grandTotal || 0), 0);

      const tmMembership = memberships.find(
        (m) => (m.roleInProject === "TM" || m.roleInProject === "Tech Lead") && m.isActive
      );
      const activeTasks = tasks.filter((t) => t.status !== "ARCHIVED");
      const completedTasks = activeTasks.filter((t) => t.status === "COMPLETED" || t.status === "DONE");
      const calculatedProgress =
        activeTasks.length > 0
          ? Math.round((completedTasks.length / activeTasks.length) * 100)
          : p.progressPercentage || 0;

      return {
        id: p.id,
        projectCode: p.projectNumber || p.id,
        name: p.name || "Untitled Project",
        clientId: p.clientId,
        clientName: p.client ? p.client.companyName : "Client Account",
        tmId: tmMembership?.employee?.id || "UNASSIGNED",
        tmName: tmMembership?.employee?.user?.name
          ? `${tmMembership.employee.user.name} (Tech Lead)`
          : "Unassigned",
        progress: calculatedProgress,
        currentStage: p.status || "PLANNING",
        status: p.status || "PLANNING",
        priority: p.priority || "MEDIUM",
        health: p.priority === "URGENT" || p.priority === "HIGH" ? "AT_RISK" : "ON_TRACK",
        contractValue: hideFinancials ? null : p.contractValue || 0,
        paidValue: hideFinancials ? null : Math.round(paidValue * 100) / 100,
        overdueValue: hideFinancials ? null : Math.round(overdueValue * 100) / 100,
        deadline: safeFormatDate(p.targetDeadline, "TBD"),
        targetDeadline: p.targetDeadline,
        stagingUrl: p.stagingUrl || null,
        liveUrl: p.liveUrl || null,
        designUrl: p.designUrl || null,
        scopeItems: p.scopeText ? p.scopeText.split("\n").filter(Boolean) : [],
        teamMembers: memberships.map((m) => ({
          id: m.id,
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
            employeeId: m.employee?.id || m.employeeId,
            name: m.employee?.user?.name || "Former Member",
            role: m.roleInProject,
            removedDate: safeFormatDate(m.removedAt, "Recently"),
            reason: m.removalReason || "Reassigned",
          })),
        tasks: (hideFinancials
          ? tasks.filter((t) => t.assignedToId === authRes.id || !t.assignedToId)
          : tasks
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
          completedAt: t.completedAt,
        })),
        livingDocs: documents.map((d) => ({
          id: d.id,
          title: d.title || "Document",
          version: `v${d.version || 1}.0`,
          lastUpdated: safeFormatDate(d.updatedAt, "Recently"),
          author: d.updatedBy?.name || "Team Member",
          content: d.content || "",
        })),
        changeRequests: changeRequests.map((cr) => ({
          id: cr.requestNumber || cr.id,
          title: cr.requestedChange,
          value: hideFinancials ? null : cr.costImpactAmount,
          status: cr.status || "PENDING",
          date: safeFormatDate(cr.createdAt, "Recently"),
        })),
        clientUpdates: clientUpdates.map((u) => ({
          id: u.id,
          title: u.title || "Update",
          content: u.content || "",
          authorName: u.author?.name || "Team Member",
          createdAt: u.createdAt,
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/projects error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch projects" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await ensureDbReady();
  const authRes = await requireRole(["OWNER", "SALES"], "projects");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = projectCreateSchema.safeParse({
      ...rawBody,
      targetDeadline: rawBody?.targetDeadline ?? rawBody?.deadline,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid project payload" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const suffix = `${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

    // Require explicit clientId OR clientName (NEVER silently attach to an arbitrary firstClient)
    let targetClientId = body.clientId;
    if (targetClientId) {
      const clientExists = await prisma.client.findUnique({
        where: { id: targetClientId },
        select: { id: true },
      });
      if (!clientExists) {
        return NextResponse.json({ success: false, error: "Specified client not found" }, { status: 404 });
      }
    } else if (body.clientName) {
      let existingClient = await prisma.client.findFirst({
        where: { companyName: { equals: body.clientName } },
        select: { id: true },
      });
      if (!existingClient) {
        const safeSlug = body.clientName.toLowerCase().replace(/[^a-z0-9]/g, "") || "client";
        existingClient = await prisma.client.create({
          data: {
            clientNumber: `CLT-${new Date().getFullYear()}-${suffix}`,
            companyName: body.clientName,
            phone: body.clientPhone || "0000000000",
            email: body.clientEmail || `contact-${suffix}@${safeSlug}.local`,
            createdById: authRes.id,
          },
          select: { id: true },
        });
      }
      targetClientId = existingClient.id;
    } else {
      return NextResponse.json(
        { success: false, error: "Either clientId or clientName is required" },
        { status: 400 }
      );
    }

    const uniqueCode = `PRJ-${new Date().getFullYear()}-${suffix}`;

    const membershipsToCreate: any[] = [];
    if (body.assigneeId) {
      const emp = await prisma.employee.findFirst({
        where: {
          OR: [{ id: body.assigneeId }, { userId: body.assigneeId }, { employeeIdCode: body.assigneeId }],
        },
        select: { id: true },
      });
      if (emp) {
        membershipsToCreate.push({
          employeeId: emp.id,
          roleInProject: rawBody?.assigneeRole || "TM",
          isActive: true,
          assignedById: authRes.id,
        });
      }
    }

    const newProject = await prisma.project.create({
      data: {
        projectNumber: uniqueCode,
        name: body.name,
        clientId: targetClientId,
        description: body.description ?? null,
        scopeText: body.scopeText ?? null,
        contractValue: body.contractValue,
        status: body.status,
        priority: body.priority,
        progressPercentage: 0,
        startDate: body.startDate ?? null,
        targetDeadline: body.targetDeadline ?? null,
        stagingUrl: body.stagingUrl ?? null,
        liveUrl: body.liveUrl ?? null,
        designUrl: body.designUrl ?? null,
        createdById: authRes.id,
        ...(membershipsToCreate.length > 0 ? { memberships: { create: membershipsToCreate } } : {}),
      },
      include: {
        client: { select: { id: true, companyName: true } },
        memberships: {
          include: {
            employee: {
              select: { id: true, userId: true, user: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    await logActivityEvent({
      eventType: "PROJECT_CREATED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: newProject.id,
      clientId: newProject.clientId,
      projectId: newProject.id,
      metadata: { projectNumber: newProject.projectNumber, name: newProject.name },
    });

    await Promise.allSettled(
      newProject.memberships
        .filter((m) => m.employee?.userId && m.employee.userId !== authRes.id)
        .map((mem) =>
          createAndSendNotification({
            recipientId: mem.employee.userId,
            title: `Project Assigned: ${newProject.name}`,
            message: `You have been allocated to "${newProject.name}" as ${mem.roleInProject}.`,
            type: "PROJECT_ASSIGNMENT",
            urgency: "HIGH",
            linkUrl: `/projects/${newProject.id}`,
          })
        )
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          id: newProject.id,
          projectCode: newProject.projectNumber,
          name: newProject.name,
          clientId: newProject.clientId,
          clientName: newProject.client?.companyName || "Client Account",
          tmId: newProject.memberships[0]?.employeeId || "UNASSIGNED",
          tmName: newProject.memberships[0]?.employee?.user?.name || "Unassigned",
          progress: newProject.progressPercentage,
          currentStage: newProject.status,
          status: newProject.status,
          priority: newProject.priority,
          contractValue: newProject.contractValue,
          paidValue: 0,
          overdueValue: 0,
          deadline: safeFormatDate(newProject.targetDeadline, "TBD"),
          targetDeadline: newProject.targetDeadline,
          stagingUrl: newProject.stagingUrl,
          liveUrl: newProject.liveUrl,
          designUrl: newProject.designUrl,
          health: newProject.priority === "URGENT" || newProject.priority === "HIGH" ? "AT_RISK" : "ON_TRACK",
          scopeItems: newProject.scopeText ? newProject.scopeText.split("\n").filter(Boolean) : [],
          teamMembers: newProject.memberships.map((m) => ({
            id: m.id,
            employeeId: m.employeeId,
            name: m.employee?.user?.name || "Team Member",
            role: m.roleInProject,
            active: m.isActive,
            assignedDate: safeFormatDate(m.assignedAt, "Recently"),
          })),
          removalHistory: [],
          tasks: [],
          livingDocs: [],
          changeRequests: [],
          clientUpdates: [],
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/projects error:", error);
    return NextResponse.json({ success: false, error: "Failed to create project" }, { status: 500 });
  }
}
