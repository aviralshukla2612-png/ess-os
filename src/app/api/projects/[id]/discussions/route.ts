import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createDiscussionSchema = z.object({
  date: z.string().optional(),
  summary: z.string().trim().min(3, "Meeting headline is required").max(200),
  discussionText: z.string().trim().min(3, "Meeting notes are required").max(5000),
  decisionsText: z.string().trim().max(3000).optional().nullable(),
  actionItemsText: z.string().trim().max(3000).optional().nullable(),
  visibility: z.enum(["CLIENT_VISIBLE", "INTERNAL"]).default("CLIENT_VISIBLE"),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, false);
  if ("error" in access) return access.error;

  const discussions = await prisma.clientDiscussion.findMany({
    where: { projectId: access.project.id },
    include: {
      createdBy: { select: { name: true } },
      clientContact: { select: { name: true, designation: true } },
    },
    orderBy: { date: "desc" },
  });

  return NextResponse.json({ success: true, data: discussions });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createDiscussionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid meeting minutes" },
        { status: 400 }
      );
    }

    const parsedDate = parsed.data.date ? new Date(parsed.data.date) : new Date();
    const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const created = await prisma.clientDiscussion.create({
      data: {
        projectId: access.project.id,
        date: safeDate,
        summary: parsed.data.summary,
        discussionText: parsed.data.discussionText,
        decisionsText: parsed.data.decisionsText || null,
        actionItemsText: parsed.data.actionItemsText || null,
        visibility: parsed.data.visibility,
        createdById: authRes.id,
      },
      include: { createdBy: { select: { name: true } } },
    });

    await logActivityEvent({
      eventType: "MEETING_MINUTES_LOGGED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: access.project.id,
      projectId: access.project.id,
      clientId: access.project.clientId,
      metadata: { discussionId: created.id, summary: created.summary, visibility: created.visibility },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects/[id]/discussions error:", error);
    return NextResponse.json({ success: false, error: "Failed to log meeting minutes" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  const { searchParams } = new URL(req.url);
  const discussionId = searchParams.get("discussionId");
  if (!discussionId) {
    return NextResponse.json({ success: false, error: "discussionId query parameter required" }, { status: 400 });
  }

  await prisma.clientDiscussion.deleteMany({
    where: { id: discussionId, projectId: access.project.id },
  });

  return NextResponse.json({ success: true });
}
