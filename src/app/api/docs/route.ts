import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasSubAdminModule } from "@/lib/auth";
import { parsePaginationParams } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createDocSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required"),
  title: z.string().trim().min(2, "Title is required").max(200),
  category: z.enum(["GENERAL", "ARCHITECTURE", "SPEC", "HANDOVER", "API", "RUNBOOK"]).default("GENERAL"),
  content: z.string().trim().min(1, "Document content is required").max(50_000),
});

export async function GET(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const projectId = searchParams.get("projectId") || "ALL";
    const search = (searchParams.get("search") || "").trim();

    const canViewAll =
      authRes.activeRole === "OWNER" ||
      hasSubAdminModule(authRes, "projects") ||
      hasSubAdminModule(authRes, "overview");

    const where: any = {};
    if (!canViewAll) {
      where.project = {
        memberships: {
          some: {
            isActive: true,
            OR: [
              ...(authRes.employeeId ? [{ employeeId: authRes.employeeId }] : []),
              { employee: { userId: authRes.id } },
            ],
          },
        },
      };
    }

    if (projectId !== "ALL") where.projectId = projectId;
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { category: { contains: search } },
        { content: { contains: search } },
      ];
    }

    const [total, docs] = await Promise.all([
      prisma.projectDocument.count({ where }),
      prisma.projectDocument.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        include: {
          project: { select: { id: true, name: true, projectNumber: true } },
          updatedBy: { select: { id: true, name: true } },
          versions: {
            orderBy: { version: "desc" },
            take: 10,
            include: { updatedBy: { select: { name: true } } },
          },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: docs.map((d) => ({
        id: d.id,
        projectId: d.projectId,
        project: d.project.name,
        projectCode: d.project.projectNumber,
        title: d.title,
        category: d.category,
        content: d.content,
        summary: d.content.slice(0, 220),
        version: `v${d.version}.0`,
        versionNumber: d.version,
        updatedBy: d.updatedBy?.name || "Team Member",
        updatedAt: d.updatedAt.toISOString(),
        versions: d.versions.map((v) => ({
          id: v.id,
          version: v.version,
          content: v.content,
          changeReason: v.changeReason || "",
          updatedBy: v.updatedBy?.name || "Team Member",
          createdAt: v.createdAt.toISOString(),
        })),
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/docs error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch project documents" }, { status: 500 });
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
    const parsed = createDocSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid document payload" },
        { status: 400 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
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

    const canManage = authRes.activeRole === "OWNER" || hasSubAdminModule(authRes, "projects");
    const isAssigned = project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );
    if (!canManage && !isAssigned) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const doc = await prisma.projectDocument.create({
      data: {
        projectId: project.id,
        title: parsed.data.title,
        category: parsed.data.category,
        content: parsed.data.content,
        version: 1,
        createdById: authRes.id,
        updatedById: authRes.id,
        versions: {
          create: {
            version: 1,
            content: parsed.data.content,
            changeReason: "Initial document version",
            updatedById: authRes.id,
          },
        },
      },
      include: { project: { select: { name: true } } },
    });

    await logActivityEvent({
      eventType: "PROJECT_DOC_CREATED",
      actorId: authRes.id,
      entityType: "PROJECT_DOCUMENT",
      entityId: doc.id,
      projectId: project.id,
      metadata: { title: doc.title },
    });

    return NextResponse.json({ success: true, data: doc }, { status: 201 });
  } catch (error) {
    console.error("POST /api/docs error:", error);
    return NextResponse.json({ success: false, error: "Failed to create document" }, { status: 500 });
  }
}
