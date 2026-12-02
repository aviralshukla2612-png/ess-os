import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePublicPortalToken } from "@/lib/portalAuth";
import { extractClientIp } from "@/lib/rateLimit";
import { notifyAdmins } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const approvalSchema = z.object({
  entityType: z.enum([
    "SOW_DOCUMENT",
    "STAGE_SIGNOFF",
    "CHANGE_REQUEST",
    "DISCUSSION_MINUTES",
    "QUOTE",
  ]),
  entityId: z.string().trim().min(1, "entityId is required"),
  decision: z.enum(["APPROVED", "DECLINED", "REVISION_REQUESTED", "ACKNOWLEDGED"]),
  signerName: z.string().trim().min(2, "Your full name is required to sign off").max(120),
  signerEmail: z.string().trim().email("A valid email address is required").max(160),
  notes: z.string().trim().max(2000).optional().nullable(),
  confirmed: z.literal(true, {
    message: "Please check the confirmation box before submitting your sign-off.",
  }),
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
    const parsed = approvalSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid approval submission" },
        { status: 400 }
      );
    }

    const { entityType, entityId, decision, signerName, signerEmail, notes } = parsed.data;
    const ipAddress = extractClientIp(req.headers);
    const userAgent = (req.headers.get("user-agent") || "unknown").slice(0, 300);

    const outcome = await prisma.$transaction(async (tx) => {
      let entityTitle = "";
      let entityVersion: number | null = null;
      let canonicalPayload: Record<string, unknown> = {};

      if (entityType === "SOW_DOCUMENT") {
        const doc = await tx.projectDocument.findFirst({
          where: { id: entityId, projectId: portalToken.projectId, visibility: "CLIENT_VISIBLE" },
        });
        if (!doc) return { error: "Scope document not found on this project", status: 404 as const };

        entityTitle = doc.title;
        entityVersion = doc.version;
        canonicalPayload = {
          type: "SOW_DOCUMENT",
          id: doc.id,
          title: doc.title,
          version: doc.version,
          content: doc.content,
        };

        const nextStatus = decision === "APPROVED" ? "APPROVED" : "REVISION_REQUESTED";
        await tx.projectDocument.update({
          where: { id: doc.id },
          data: {
            approvalStatus: nextStatus,
            approvedByName: decision === "APPROVED" ? signerName : null,
            approvedAt: decision === "APPROVED" ? new Date() : null,
            lockedVersion: decision === "APPROVED" ? doc.version : doc.lockedVersion,
          },
        });
      } else if (entityType === "STAGE_SIGNOFF") {
        const stage = await tx.projectStage.findFirst({
          where: { id: entityId, projectId: portalToken.projectId },
          include: { checklists: { select: { title: true, status: true } } },
        });
        if (!stage) return { error: "Delivery stage not found on this project", status: 404 as const };

        entityTitle = stage.name;
        canonicalPayload = {
          type: "STAGE_SIGNOFF",
          id: stage.id,
          name: stage.name,
          progressPercentage: stage.progressPercentage,
          checklists: stage.checklists,
        };

        const nextSignOff = decision === "APPROVED" ? "APPROVED" : "REVISION_REQUESTED";
        await tx.projectStage.update({
          where: { id: stage.id },
          data: {
            signOffStatus: nextSignOff,
            signedOffByName: signerName,
            signedOffAt: new Date(),
            clientFeedback: notes || null,
            ...(decision === "APPROVED" ? { status: "COMPLETED", progressPercentage: 100 } : {}),
          },
        });
      } else if (entityType === "CHANGE_REQUEST") {
        const cr = await tx.changeRequest.findFirst({
          where: { id: entityId, projectId: portalToken.projectId },
        });
        if (!cr) return { error: "Change request not found on this project", status: 404 as const };
        if (cr.status === "APPROVED" || cr.status === "DECLINED") {
          return { error: "This change request already has a recorded final decision.", status: 409 as const };
        }

        entityTitle = `${cr.requestNumber}: ${cr.requestedChange.slice(0, 120)}`;
        canonicalPayload = {
          type: "CHANGE_REQUEST",
          id: cr.id,
          requestNumber: cr.requestNumber,
          originalRequirement: cr.originalRequirement,
          requestedChange: cr.requestedChange,
          costImpactAmount: cr.costImpactAmount,
          timelineImpactDays: cr.timelineImpactDays,
          estimatedHours: cr.estimatedHours,
        };

        const nextStatus = decision === "APPROVED" ? "APPROVED" : "DECLINED";
        await tx.changeRequest.update({
          where: { id: cr.id },
          data: {
            status: nextStatus,
            approvedAt: decision === "APPROVED" ? new Date() : null,
            clientRespondedByName: signerName,
            clientRespondedAt: new Date(),
            clientDecisionNote: notes || null,
          },
        });

        // Atomically adjust Project.contractValue & targetDeadline on client CR approval
        if (nextStatus === "APPROVED") {
          const proj = await tx.project.findUnique({
            where: { id: portalToken.projectId },
            select: { contractValue: true, targetDeadline: true },
          });
          if (proj) {
            const nextDeadline =
              proj.targetDeadline && cr.timelineImpactDays > 0
                ? new Date(proj.targetDeadline.getTime() + cr.timelineImpactDays * 86_400_000)
                : proj.targetDeadline;
            await tx.project.update({
              where: { id: portalToken.projectId },
              data: {
                contractValue: Math.round(((proj.contractValue || 0) + (cr.costImpactAmount || 0)) * 100) / 100,
                ...(nextDeadline ? { targetDeadline: nextDeadline } : {}),
              },
            });
          }
        }
      } else if (entityType === "DISCUSSION_MINUTES") {
        const disc = await tx.clientDiscussion.findFirst({
          where: { id: entityId, projectId: portalToken.projectId, visibility: "CLIENT_VISIBLE" },
        });
        if (!disc) return { error: "Meeting minutes not found on this project", status: 404 as const };

        entityTitle = disc.summary;
        canonicalPayload = {
          type: "DISCUSSION_MINUTES",
          id: disc.id,
          summary: disc.summary,
          discussionText: disc.discussionText,
          decisionsText: disc.decisionsText,
          actionItemsText: disc.actionItemsText,
        };

        await tx.clientDiscussion.update({
          where: { id: disc.id },
          data: {
            acknowledgedByName: signerName,
            acknowledgedAt: new Date(),
          },
        });
      } else if (entityType === "QUOTE") {
        const quote = await tx.quote.findFirst({
          where: { id: entityId, clientId: portalToken.clientId },
        });
        if (!quote) return { error: "Proposal / quote not found for this client", status: 404 as const };

        entityTitle = `${quote.quoteNumber}: ${quote.title}`;
        canonicalPayload = {
          type: "QUOTE",
          id: quote.id,
          quoteNumber: quote.quoteNumber,
          itemsJson: quote.itemsJson,
          grandTotal: quote.grandTotal,
        };

        await tx.quote.update({
          where: { id: quote.id },
          data: { status: decision === "APPROVED" ? "ACCEPTED" : "REJECTED" },
        });
      }

      const contentSha256 = crypto
        .createHash("sha256")
        .update(JSON.stringify(canonicalPayload))
        .digest("hex");

      const approvalRecord = await tx.clientApproval.create({
        data: {
          projectId: portalToken.projectId,
          clientId: portalToken.clientId,
          portalTokenId: portalToken.id,
          entityType,
          entityId,
          entityTitle,
          entityVersion,
          decision,
          signerName,
          signerEmail,
          notes: notes || null,
          contentSha256,
          ipAddress,
          userAgent,
        },
      });

      return { approvalRecord, entityTitle };
    });

    if ("error" in outcome) {
      return NextResponse.json({ success: false, error: outcome.error }, { status: outcome.status });
    }

    await logActivityEvent({
      eventType: "CLIENT_DIGITAL_SIGNOFF",
      actorId: portalToken.project.createdById,
      entityType: "CLIENT_APPROVAL",
      entityId: outcome.approvalRecord.id,
      projectId: portalToken.projectId,
      clientId: portalToken.clientId,
      metadata: {
        entityType,
        entityTitle: outcome.entityTitle,
        decision,
        signerName,
        signerEmail,
        contentSha256: outcome.approvalRecord.contentSha256,
      },
    });

    notifyAdmins({
      title: `Client Sign-Off (${decision}): ${portalToken.client.companyName}`,
      message: `${signerName} recorded ${decision} on "${outcome.entityTitle}" (${portalToken.project.name}).`,
      linkUrl: `/projects/${portalToken.projectId}`,
      type: "CLIENT_SIGNOFF",
      urgency: "HIGH",
      metadata: { projectId: portalToken.projectId, entityType, decision },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        message: "Your digital sign-off has been recorded permanently.",
        data: outcome.approvalRecord,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/portal/[token]/approvals error:", error);
    return NextResponse.json({ success: false, error: "Failed to record client approval" }, { status: 500 });
  }
}
