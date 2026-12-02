import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import crypto from "crypto";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const lead = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
    });

    if (!lead) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    if (
      authRes.activeRole === "SALES" &&
      lead.assignedSalespersonId !== authRes.id &&
      lead.createdById !== authRes.id
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    if (lead.status === "LOST") {
      return NextResponse.json(
        { success: false, error: "Cannot convert a LOST lead. Re-open the lead first." },
        { status: 400 }
      );
    }

    const actorId = authRes.id;
    const ownerId = lead.assignedSalespersonId || lead.createdById || actorId;

    // Atomic claim guarded on `convertedClientId: null` (NOT `status !== "WON"`!)
    // so leads dragged to the WON column on Kanban can be cleanly converted without TOCTOU races.
    const result = await prisma.$transaction(async (tx) => {
      const pendingClientId = crypto.randomUUID();
      const claimed = await tx.lead.updateMany({
        where: {
          id: lead.id,
          convertedClientId: null,
          status: { not: "LOST" },
        },
        data: {
          status: "WON",
          convertedClientId: pendingClientId,
        },
      });

      if (claimed.count === 0) {
        const currentLead = await tx.lead.findUnique({ where: { id: lead.id } });
        let existingClient = null;
        if (currentLead?.convertedClientId) {
          existingClient = await tx.client.findUnique({
            where: { id: currentLead.convertedClientId },
            include: {
              projects: { orderBy: { createdAt: "desc" }, take: 1 },
              portalTokens: {
                where: { isActive: true, expiresAt: { gt: new Date() } },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          });
        }
        return {
          alreadyConverted: true as const,
          lead: currentLead || lead,
          client: existingClient,
          project: existingClient?.projects[0] || null,
          portalToken: existingClient?.portalTokens[0]?.token || null,
        };
      }

      const company = lead.companyName || lead.contactPerson || "New Client Enterprise";
      const suffix = `${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;
      const uniqueClientCode = `CLT-${suffix}`;
      const uniquePrjCode = `PRJ-${new Date().getFullYear()}-${suffix}`;
      const dealValue = Math.max(0, lead.expectedValue || lead.estimatedBudget || 0);
      const gstNumber = lead.description?.startsWith("GST: ")
        ? lead.description.replace("GST: ", "").trim()
        : null;

      const newClient = await tx.client.create({
        data: {
          id: pendingClientId,
          clientNumber: uniqueClientCode,
          companyName: company,
          email: lead.email || `client-${suffix}@placeholder.local`,
          phone: lead.mobile,
          taxId: gstNumber,
          notes: lead.remarks || null,
          totalBusiness: 0,
          outstandingBalance: 0,
          createdById: ownerId,
          contacts: {
            create: [
              {
                name: lead.contactPerson || "Primary Contact",
                designation: "Primary Contact",
                email: lead.email || null,
                phone: lead.mobile,
                isPrimary: true,
              },
            ],
          },
        },
        include: { contacts: true },
      });

      const newProject = await tx.project.create({
        data: {
          projectNumber: uniquePrjCode,
          name: `${company} — ${lead.interestedService || "Core Delivery"}`,
          clientId: newClient.id,
          scopeText: lead.interestedService || null,
          contractValue: dealValue,
          status: "PLANNING",
          priority: lead.priority === "HOT" ? "HIGH" : lead.priority || "MEDIUM",
          progressPercentage: 0,
          createdById: actorId,
          stages: {
            create: [
              { name: "1. Discovery & Scope Sign-Off", orderIndex: 1, weight: 15, status: "IN_PROGRESS", requiresClientSignOff: true, signOffStatus: "NONE" },
              { name: "2. UI/UX Design & Prototype", orderIndex: 2, weight: 20, status: "PENDING", requiresClientSignOff: true, signOffStatus: "NONE" },
              { name: "3. Core Engineering & Integration", orderIndex: 3, weight: 45, status: "PENDING", requiresClientSignOff: false, signOffStatus: "NONE" },
              { name: "4. QA, Staging UAT & Handover", orderIndex: 4, weight: 20, status: "PENDING", requiresClientSignOff: true, signOffStatus: "NONE" },
            ],
          },
        },
        include: { client: true },
      });

      // Attach any existing Quotes created for this Lead directly to the new Client
      await tx.quote.updateMany({
        where: { leadId: lead.id, clientId: null },
        data: { clientId: newClient.id },
      });

      // Generate cryptographically secure 256-bit Client Portal Token automatically
      const portalToken = crypto.randomBytes(32).toString("base64url");
      await tx.clientPortalToken.create({
        data: {
          clientId: newClient.id,
          projectId: newProject.id,
          token: portalToken,
          expiresAt: new Date(Date.now() + 90 * 86_400_000),
          isActive: true,
        },
      });

      const updatedLead = await tx.lead.findUnique({ where: { id: lead.id } });

      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          actorId,
          action: "LEAD_CONVERTED",
          detailsJson: JSON.stringify({
            text: `Converted to Client ${newClient.companyName} (${newClient.clientNumber}) & Project ${newProject.projectNumber}`,
            author: authRes.name,
            clientId: newClient.id,
            projectId: newProject.id,
          }),
        },
      });

      await tx.activityEvent.create({
        data: {
          eventType: "LEAD_WON_CONVERTED",
          actorId,
          entityType: "LEAD",
          entityId: lead.id,
          clientId: newClient.id,
          projectId: newProject.id,
          metadataJson: JSON.stringify({
            leadNumber: lead.leadNumber,
            clientNumber: newClient.clientNumber,
            projectNumber: newProject.projectNumber,
            contractValue: dealValue,
          }),
        },
      });

      return {
        alreadyConverted: false as const,
        lead: updatedLead || lead,
        client: newClient,
        project: newProject,
        portalToken,
      };
    });

    return NextResponse.json({
      success: true,
      alreadyConverted: result.alreadyConverted,
      message: result.alreadyConverted
        ? "Lead is already converted to a Client account"
        : "Lead converted to Client and Project successfully",
      data: {
        lead: result.lead,
        client: result.client,
        project: result.project,
        portalToken: result.portalToken,
      },
    });
  } catch (error) {
    console.error("Lead conversion transaction failed:", error);
    return NextResponse.json(
      { success: false, error: "Failed to convert lead" },
      { status: 500 }
    );
  }
}
