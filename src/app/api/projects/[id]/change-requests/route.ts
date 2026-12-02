import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const createCrSchema = z.object({
  requestedBy: z.string().trim().min(2, "Requested by is required").max(120),
  source: z.enum(["CLIENT", "INTERNAL"]).default("CLIENT"),
  originalRequirement: z.string().trim().min(3, "Original requirement is required").max(2000),
  requestedChange: z.string().trim().min(3, "Requested change description is required").max(2000),
  reason: z.string().trim().max(1000).optional().nullable(),
  technicalImpact: z.string().trim().max(2000).optional().nullable(),
  timelineImpactDays: z.coerce.number().int().min(0).max(365).default(0),
  costImpactAmount: z.coerce.number().finite().min(0).max(1_000_000_000).default(0),
  estimatedHours: z.coerce.number().finite().min(0).max(10_000).default(0),
  status: z.enum(["DRAFT", "PENDING_ESTIMATE", "PENDING_CLIENT_APPROVAL"]).default("PENDING_CLIENT_APPROVAL"),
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

  const list = await prisma.changeRequest.findMany({
    where: { projectId: access.project.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ success: true, data: list });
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
    const parsed = createCrSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid change request" },
        { status: 400 }
      );
    }

    const crNumber = `CR-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${crypto.randomInt(10, 99)}`;
    const created = await prisma.changeRequest.create({
      data: {
        requestNumber: crNumber,
        projectId: access.project.id,
        requestedBy: parsed.data.requestedBy,
        source: parsed.data.source,
        originalRequirement: parsed.data.originalRequirement,
        requestedChange: parsed.data.requestedChange,
        reason: parsed.data.reason || null,
        technicalImpact: parsed.data.technicalImpact || null,
        timelineImpactDays: parsed.data.timelineImpactDays,
        costImpactAmount: Math.round(parsed.data.costImpactAmount * 100) / 100,
        estimatedHours: parsed.data.estimatedHours,
        status: parsed.data.status,
      },
    });

    await logActivityEvent({
      eventType: "CHANGE_REQUEST_CREATED",
      actorId: authRes.id,
      entityType: "CHANGE_REQUEST",
      entityId: created.id,
      projectId: access.project.id,
      clientId: access.project.clientId,
      metadata: {
        requestNumber: created.requestNumber,
        costImpactAmount: created.costImpactAmount,
        timelineImpactDays: created.timelineImpactDays,
        status: created.status,
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects/[id]/change-requests error:", error);
    return NextResponse.json({ success: false, error: "Failed to create change request" }, { status: 500 });
  }
}
