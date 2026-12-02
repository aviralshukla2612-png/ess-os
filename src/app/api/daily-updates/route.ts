import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { parsePaginationParams } from "@/lib/validations";
import { z } from "zod";

const createDailyUpdateSchema = z.object({
  projectId: z.string().trim().optional().nullable(),
  title: z.string().trim().min(2, "Title is required").max(200),
  content: z.string().trim().min(2, "Content is required").max(4000),
  blockers: z.string().trim().max(2000).optional().nullable(),
  healthStatus: z.enum(["ON_TRACK", "AT_RISK", "BLOCKED", "WAITING_ON_CLIENT"]).default("ON_TRACK"),
  visibility: z.enum(["INTERNAL", "CLIENT_VISIBLE"]).default("INTERNAL"),
});

export async function GET(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const dateParam = searchParams.get("date");
    const employeeId = searchParams.get("employeeId");
    const projectId = searchParams.get("projectId");
    const healthStatus = searchParams.get("healthStatus");

    const canViewAllFeed =
      authRes.activeRole === "OWNER" ||
      hasSubAdminModule(authRes, "daily-updates") ||
      hasSubAdminModule(authRes, "projects") ||
      hasSubAdminModule(authRes, "overview");

    const whereClause: any = {};

    // Allowlist-based scoping: only Owner/permitted Sub-Admin sees everyone's updates
    if (!canViewAllFeed) {
      whereClause.authorId = authRes.id;
    } else if (employeeId && employeeId !== "ALL") {
      const emp = await prisma.employee.findUnique({
        where: { id: employeeId },
        select: { userId: true },
      });
      whereClause.authorId = emp?.userId || employeeId;
    }

    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const { startOfDay, endOfDay } = getISTDayRange(dateParam);
      whereClause.createdAt = { gte: startOfDay, lte: endOfDay };
    }

    if (projectId && projectId !== "ALL") {
      whereClause.projectId = projectId;
    }

    if (healthStatus && healthStatus !== "ALL") {
      whereClause.healthStatus = healthStatus;
    }

    const [totalCount, rawUpdates] = await Promise.all([
      prisma.clientUpdate.count({ where: whereClause }),
      prisma.clientUpdate.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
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
              client: { select: { companyName: true } },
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

    const { startOfDay: todayStart, endOfDay: todayEnd } = getISTDayRange();
    const statsWhere: any = { createdAt: { gte: todayStart, lte: todayEnd } };
    if (!canViewAllFeed) {
      statsWhere.authorId = authRes.id;
    }

    const [todayUpdatesCount, distinctProjectsCount, blockersCount, criticalCount] = await Promise.all([
      prisma.clientUpdate.count({ where: statsWhere }),
      prisma.clientUpdate.groupBy({ by: ["projectId"], where: statsWhere }),
      prisma.clientUpdate.count({ where: { ...statsWhere, blockers: { not: null } } }),
      prisma.clientUpdate.count({ where: { ...statsWhere, healthStatus: { in: ["AT_RISK", "BLOCKED"] } } }),
    ]);

    const validDistinctProjects = distinctProjectsCount.filter((p) => p.projectId !== null);

    const formattedUpdates = rawUpdates.map((u) => {
      const memberships = u.project?.memberships || [];
      const membership = memberships.find(
        (m) =>
          (m.employee && m.employee.userId === u.author?.id) ||
          m.employeeId === u.author?.employeeProfile?.id
      );

      return {
        id: u.id,
        projectId: u.projectId,
        projectCode: u.project?.projectNumber || (u.projectId ? u.projectId : "GENERAL"),
        projectName: u.project?.name || "General Workspace",
        clientName: u.project?.client?.companyName || null,
        title: u.title,
        content: u.content,
        blockers: u.blockers || null,
        healthStatus: u.healthStatus || "ON_TRACK",
        visibility: u.visibility || "INTERNAL",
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
          id: u.author?.id || "unknown",
          employeeId: u.author?.employeeProfile?.id,
          name: u.author?.name || "Team Member",
          email: u.author?.email || "",
          designation: u.author?.designation || "Staff",
          avatarUrl: u.author?.avatarUrl,
          roleInProject: membership?.roleInProject || u.author?.designation || "Team Member",
        },
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        updates: formattedUpdates,
        isEmployeeView: !canViewAllFeed,
        pagination: {
          total: totalCount,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(totalCount / limit)),
        },
        stats: {
          totalSubmissionsToday: todayUpdatesCount,
          projectsUpdatedToday: validDistinctProjects.length,
          blockersCount,
          criticalAlertsCount: criticalCount,
        },
      },
    });
  } catch (error) {
    console.error("GET /api/daily-updates error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch daily updates" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createDailyUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Title and content are required" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const projectId = body.projectId && body.projectId.length > 0 ? body.projectId : null;

    if (projectId) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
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

      const canPostAnyProject =
        authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
      const isAssigned = project.memberships.some(
        (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
      );

      if (!canPostAnyProject && !isAssigned) {
        return NextResponse.json(
          { success: false, error: "Forbidden: You are not an active member on this project" },
          { status: 403 }
        );
      }
    }

    const newUpdate = await prisma.clientUpdate.create({
      data: {
        projectId: projectId || undefined,
        title: body.title,
        content: body.content,
        blockers: body.blockers || null,
        healthStatus: body.healthStatus,
        visibility: body.visibility,
        authorId: authRes.id,
      },
    });

    return NextResponse.json({ success: true, data: newUpdate }, { status: 201 });
  } catch (error) {
    console.error("POST /api/daily-updates error:", error);
    return NextResponse.json({ success: false, error: "Failed to create daily update" }, { status: 500 });
  }
}
