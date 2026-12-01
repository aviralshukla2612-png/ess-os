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

    // Atomic transaction with conditional status guard eliminates TOCTOU duplicate conversions
    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.lead.updateMany({
        where: { id: lead.id, status: { notIn: ["WON", "LOST"] } },
        data: { status: "WON" },
      });

      if (claimed.count === 0) {
        const currentLead = await tx.lead.findUnique({ where: { id: lead.id } });
        let existingClient = null;
        if (currentLead?.convertedClientId) {
          existingClient = await tx.client.findUnique({
            where: { id: currentLead.convertedClientId },
            include: { projects: true },
          });
        } else if (currentLead?.email) {
          existingClient = await tx.client.findFirst({
            where: { email: currentLead.email },
            include: { projects: true },
          });
        }
        return {
          alreadyConverted: true as const,
          lead: currentLead || lead,
          client: existingClient,
          project: existingClient?.projects[0] || null,
        };
      }

      const company = lead.companyName || lead.contactPerson || "New Client Enterprise";
      const suffix = `${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;
      const uniqueClientCode = `CLT-${suffix}`;
      const uniquePrjCode = `PRJ-${new Date().getFullYear()}-${suffix}`;
      const dealValue = Math.max(0, lead.expectedValue || lead.estimatedBudget || 0);

      const newClient = await tx.client.create({
        data: {
          clientNumber: uniqueClientCode,
          companyName: company,
          email: lead.email || `client-${suffix}@placeholder.local`,
          phone: lead.mobile,
          totalBusiness: dealValue,
          outstandingBalance: dealValue,
          createdById: actorId,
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
          contractValue: dealValue,
          status: "PLANNING",
          priority: lead.priority === "HOT" ? "HIGH" : lead.priority || "MEDIUM",
          progressPercentage: 0,
          createdById: actorId,
        },
        include: { client: true },
      });

      // Generate real CSPRNG Client Portal Token automatically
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

      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: { convertedClientId: newClient.id },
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
        lead: updatedLead,
        client: newClient,
        project: newProject,
        portalToken,
      };
    });

    return NextResponse.json({
      success: true,
      alreadyConverted: result.alreadyConverted,
      message: result.alreadyConverted
        ? "Lead is already converted to WON stage"
        : "Lead converted to Client and Project successfully",
      data: {
        lead: result.lead,
        client: result.client,
        project: result.project,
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
