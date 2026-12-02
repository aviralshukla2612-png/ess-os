import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePublicPortalToken } from "@/lib/portalAuth";
import { notifyAdmins } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const clientCrSchema = z.object({
  requestedBy: z.string().trim().min(2, "Your name is required").max(120),
  originalRequirement: z.string().trim().min(3, "Current behavior / baseline is required").max(2000),
  requestedChange: z.string().trim().min(5, "Please describe the requested change").max(2000),
  reason: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const validated = await validatePublicPortalToken(req, token);
  if ("error" in validated) return validated.error;
  const { portalToken } = validated;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = clientCrSchema.safeParse(rawBody);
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
        projectId: portalToken.projectId,
        requestedBy: `${parsed.data.requestedBy} (Client)`,
        source: "CLIENT",
        originalRequirement: parsed.data.originalRequirement,
        requestedChange: parsed.data.requestedChange,
        reason: parsed.data.reason || null,
        status: "PENDING_ESTIMATE",
        timelineImpactDays: 0,
        costImpactAmount: 0,
        estimatedHours: 0,
      },
    });

    await logActivityEvent({
      eventType: "CLIENT_SUBMITTED_CHANGE_REQUEST",
      actorId: portalToken.project.createdById,
      entityType: "CHANGE_REQUEST",
      entityId: created.id,
      projectId: portalToken.projectId,
      clientId: portalToken.clientId,
      metadata: { requestNumber: crNumber, requestedBy: created.requestedBy },
    });

    notifyAdmins({
      title: `New Client Change Request: ${crNumber}`,
      message: `${parsed.data.requestedBy} (${portalToken.client.companyName}) submitted a change request on ${portalToken.project.name}.`,
      linkUrl: `/projects/${portalToken.projectId}`,
      type: "CHANGE_REQUEST",
      urgency: "HIGH",
      metadata: { projectId: portalToken.projectId, changeRequestId: created.id },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        message: "Change request submitted. Our delivery team will provide a cost and timeline estimate for your approval.",
        data: created,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/portal/[token]/change-requests error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit change request" }, { status: 500 });
  }
}
