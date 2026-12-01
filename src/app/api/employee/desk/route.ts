import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { z } from "zod";

const addNoteSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required"),
  content: z.string().trim().min(1, "Note content is required").max(2000),
});

export async function GET() {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const [tasks, memberships, notes] = await Promise.all([
      prisma.task.findMany({
        where: {
          assignedToId: authRes.id,
          status: { not: "ARCHIVED" },
        },
        include: { project: { select: { id: true, name: true, projectNumber: true } } },
        orderBy: [{ isMostImportant: "desc" }, { deadline: "asc" }, { createdAt: "desc" }],
        take: 50,
      }),
      authRes.employeeId
        ? prisma.projectMembership.findMany({
            where: { employeeId: authRes.employeeId, isActive: true },
            include: { project: { select: { id: true, name: true, projectNumber: true, status: true } } },
            take: 25,
          })
        : Promise.resolve([]),
      prisma.projectNote.findMany({
        where: { authorId: authRes.id },
        include: { project: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        tasks: tasks.map((t) => ({
          id: t.id,
          projectId: t.projectId,
          projectName: t.project?.name || "Project",
          projectCode: t.project?.projectNumber || "",
          title: t.title,
          description: t.description || "",
          status: t.status,
          priority: t.priority,
          isMostImportant: t.isMostImportant,
          deadline: t.deadline ? t.deadline.toISOString() : null,
        })),
        projects: memberships.map((m) => ({
          id: m.project.id,
          name: m.project.name,
          projectNumber: m.project.projectNumber,
          status: m.project.status,
          roleInProject: m.roleInProject,
        })),
        notes: notes.map((n) => ({
          id: n.id,
          projectId: n.projectId,
          projectName: n.project?.name || "Workspace",
          text: n.content,
          createdAt: n.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/employee/desk error:", error);
    return NextResponse.json({ success: false, error: "Failed to load workspace desk" }, { status: 500 });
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
    const parsed = addNoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid note" },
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

    const isAssigned = project.memberships.some(
      (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
    );
    if (authRes.activeRole !== "OWNER" && !isAssigned) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const note = await prisma.projectNote.create({
      data: {
        projectId: project.id,
        authorId: authRes.id,
        content: parsed.data.content,
        visibility: "INTERNAL",
      },
      include: { project: { select: { id: true, name: true } } },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: note.id,
          projectId: note.projectId,
          projectName: note.project.name,
          text: note.content,
          createdAt: note.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/employee/desk error:", error);
    return NextResponse.json({ success: false, error: "Failed to save note" }, { status: 500 });
  }
}
