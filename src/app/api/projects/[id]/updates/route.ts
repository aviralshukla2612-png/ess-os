import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { parsePaginationParams } from "@/lib/validations";
import { z } from "zod";

const postUpdateSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  content: z.string().trim().min(2, "Content is required").max(4000),
  blockers: z.string().trim().max(2000).optional().nullable(),
  healthStatus: z.enum(["ON_TRACK", "AT_RISK", "BLOCKED"]).default("ON_TRACK"),
  visibility: z.enum(["CLIENT_VISIBLE", "INTERNAL"]).default("CLIENT_VISIBLE"),
});

export async function GET(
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
    const { page, limit, skip } = parsePaginationParams(req.url, 30, 100);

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

    const canViewAll =
      authRes.activeRole === "OWNER" ||
      hasSubAdminModule(authRes, "projects") ||
      hasSubAdminModule(authRes, "daily-updates") ||
      hasSubAdminModule(authRes, "overview");
    const isAssigned = project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );

    if (!canViewAll && !isAssigned) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [total, updates] = await Promise.all([
      prisma.clientUpdate.count({ where: { projectId: project.id } }),
      prisma.clientUpdate.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              email: true,
              designation: true,
              department: true,
              avatarUrl: true,
              activeRole: true,
              employeeProfile: { select: { id: true, employeeIdCode: true } },
            },
          },
          project: {
            select: {
              id: true,
              projectNumber: true,
              name: true,
              memberships: {
                where: { isActive: true },
                select: {
                  employeeId: true,
                  roleInProject: true,
                  employee: { select: { userId: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const formatted = updates.map((u) => {
      const membership = u.project?.memberships.find((m) => m.employee.userId === u.author.id);
      return {
        id: u.id,
        projectId: u.projectId,
        projectCode: u.project?.projectNumber || u.projectId,
        projectName: u.project?.name || "Project",
        title: u.title,
        content: u.content,
        blockers: u.blockers || null,
        healthStatus: u.healthStatus || "ON_TRACK",
        visibility: u.visibility,
        createdAt: u.createdAt,
        formattedDate: new Date(u.createdAt).toLocaleDateString("en-US", {
          timeZone: "Asia/Kolkata",
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }),
        author: {
          id: u.author.id,
          name: u.author.name,
          email: u.author.email,
          designation: u.author.designation || "Team Member",
          department: u.author.department,
          avatarUrl: u.author.avatarUrl,
          roleInProject: membership?.roleInProject || u.author.designation || "Contributor",
        },
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/projects/[id]/updates error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch project updates" }, { status: 500 });
  }
}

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
    const parsed = postUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Title and content are required" },
        { status: 400 }
      );
    }

    const project = await prisma.project.findFirst({
      where: { OR: [{ id: projectId }, { projectNumber: projectId }] },
      include: {
        memberships: {
          where: { isActive: true },
          include: { employee: { select: { userId: true } } },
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
        { success: false, error: "Forbidden: You are not an active member on this project" },
        { status: 403 }
      );
    }

    const body = parsed.data;
    const newUpdate = await prisma.clientUpdate.create({
      data: {
        projectId: project.id,
        title: body.title,
        content: body.content,
        blockers: body.blockers || null,
        healthStatus: body.healthStatus,
        visibility: body.visibility,
        authorId: authRes.id,
      },
      include: {
        author: {
          select: { id: true, name: true, email: true, designation: true, department: true, avatarUrl: true },
        },
      },
    });

    // Notify Tech Lead + active Owners / permitted Sub-Admins only
    const notifyUserIds = new Set<string>();
    const tm = project.memberships.find(
      (m) => (m.roleInProject === "TM" || m.roleInProject === "Tech Lead") && m.employee?.userId !== authRes.id
    );
    if (tm?.employee?.userId) notifyUserIds.add(tm.employee.userId);

    const admins = await prisma.user.findMany({
      where: {
        isActive: true,
        activeRole: { in: ["OWNER", "SUB_ADMIN"] },
        id: { not: authRes.id },
      },
      select: { id: true, activeRole: true, subAdminPermissions: true },
    });

    for (const a of admins) {
      if (a.activeRole === "OWNER") {
        notifyUserIds.add(a.id);
      } else {
        try {
          const perms = JSON.parse(a.subAdminPermissions || "[]");
          if (Array.isArray(perms) && (perms.includes("projects") || perms.includes("daily-updates"))) {
            notifyUserIds.add(a.id);
          }
        } catch {
          // Skip invalid permissions
        }
      }
    }

    const isBlocker = body.healthStatus === "BLOCKED" || Boolean(body.blockers);
    await Promise.allSettled(
      Array.from(notifyUserIds).map((recipientId) =>
        createAndSendNotification({
          recipientId,
          title: `${isBlocker ? "Blocker Reported" : "Daily Progress Update"}: ${project.name}`,
          message: `${authRes.name} posted: "${newUpdate.title}".${newUpdate.blockers ? ` Blocker: ${newUpdate.blockers}` : ""}`,
          type: "PROJECT_UPDATE",
          urgency: isBlocker ? "HIGH" : "MEDIUM",
          linkUrl: `/projects/${project.id}`,
        })
      )
    );

    return NextResponse.json(
      {
        success: true,
        message: "Daily progress report submitted successfully",
        data: {
          id: newUpdate.id,
          projectId: newUpdate.projectId,
          projectCode: project.projectNumber,
          projectName: project.name,
          title: newUpdate.title,
          content: newUpdate.content,
          blockers: newUpdate.blockers,
          healthStatus: newUpdate.healthStatus,
          visibility: newUpdate.visibility,
          createdAt: newUpdate.createdAt,
          formattedDate: new Date(newUpdate.createdAt).toLocaleDateString("en-US", {
            timeZone: "Asia/Kolkata",
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          }),
          author: newUpdate.author,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/projects/[id]/updates error:", error);
    return NextResponse.json({ success: false, error: "Failed to post progress update" }, { status: 500 });
  }
}
