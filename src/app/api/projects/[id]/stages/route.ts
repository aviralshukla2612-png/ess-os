import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createStageSchema = z.object({
  name: z.string().trim().min(2, "Stage name is required").max(160),
  weight: z.coerce.number().min(1).max(100).default(20),
  requiresClientSignOff: z.boolean().default(true),
  checklists: z.array(z.string().trim().min(1).max(200)).max(25).optional(),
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

  const stages = await prisma.projectStage.findMany({
    where: { projectId: access.project.id },
    include: { checklists: { orderBy: { createdAt: "asc" } } },
    orderBy: { orderIndex: "asc" },
  });

  return NextResponse.json({ success: true, data: stages });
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
    const parsed = createStageSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid stage data" },
        { status: 400 }
      );
    }

    const existingCount = await prisma.projectStage.count({ where: { projectId: access.project.id } });
    const created = await prisma.projectStage.create({
      data: {
        projectId: access.project.id,
        name: parsed.data.name,
        orderIndex: existingCount + 1,
        weight: parsed.data.weight,
        requiresClientSignOff: parsed.data.requiresClientSignOff,
        status: "PENDING",
        signOffStatus: "NONE",
        ...(parsed.data.checklists && parsed.data.checklists.length > 0
          ? {
              checklists: {
                create: parsed.data.checklists.map((title) => ({
                  title,
                  status: "PENDING",
                })),
              },
            }
          : {}),
      },
      include: { checklists: true },
    });

    await logActivityEvent({
      eventType: "PROJECT_STAGE_CREATED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: access.project.id,
      projectId: access.project.id,
      metadata: { stageId: created.id, name: created.name },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects/[id]/stages error:", error);
    return NextResponse.json({ success: false, error: "Failed to create stage" }, { status: 500 });
  }
}
