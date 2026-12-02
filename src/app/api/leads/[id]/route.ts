import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { leadUpdateSchema, normalizeLeadStage } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import { createAndSendNotification } from "@/lib/notifications";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const isManager = authRes.activeRole !== "SALES";
    const { id } = await context.params;
    const lead = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      include: {
        followups: {
          include: { salesperson: { select: { id: true, name: true } } },
          orderBy: { scheduledAt: "desc" },
        },
        activities: { orderBy: { createdAt: "desc" } },
        quotes: {
          include: { createdBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
        assignedSalesperson: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
      },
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

    const salesReps = isManager
      ? await prisma.user.findMany({
        where: { isActive: true, activeRole: { in: ["OWNER", "SALES", "SUB_ADMIN"] } },
        select: { id: true, name: true, designation: true },
        orderBy: { name: "asc" },
      })
      : [];

    const effectiveGstNo = lead.description?.startsWith("GST: ")
      ? lead.description.replace("GST: ", "")
      : lead.description || undefined;

    const notes = lead.activities
      .filter((a) => a.action === "LEAD_NOTE")
      .map((a) => {
        let text = "";
        let author = lead.createdBy?.name || "Sales";
        try {
          const parsed = JSON.parse(a.detailsJson || "{}");
          text = parsed.text || "";
          author = parsed.author || author;
        } catch {
          text = a.detailsJson || "";
        }
        return { id: a.id, author, text, time: a.createdAt.toISOString() };
      });

    return NextResponse.json({
      success: true,
      data: {
        ...lead,
        clientName: lead.companyName || lead.contactPerson,
        phone: lead.mobile,
        whatsapp: lead.whatsapp || "",
        source: lead.source || "WEBSITE",
        stage: normalizeLeadStage(lead.status),
        status: normalizeLeadStage(lead.status),
        leadValue: lead.estimatedBudget,
        expectedRevenue: lead.expectedValue,
        projectScope: lead.interestedService,
        leadPriority: lead.priority,
        remarks: lead.remarks || "",
        lostReason: lead.lostReason || null,
        convertedClientId: lead.convertedClientId || null,
        gstNo: effectiveGstNo,
        assignedSalespersonId: lead.assignedSalespersonId || null,
        assignedSales: lead.assignedSalesperson?.name || lead.createdBy?.name || "Unassigned",
        salesReps,
        notes,
        quotes: lead.quotes.map((q) => ({
          id: q.id,
          quoteNumber: q.quoteNumber,
          title: q.title,
          subtotal: q.subtotal,
          taxRate: q.taxRate,
          taxAmount: q.taxAmount,
          grandTotal: q.grandTotal,
          status: q.status,
          validUntil: q.validUntil ? q.validUntil.toISOString() : null,
          createdBy: q.createdBy?.name || "Sales",
          createdAt: q.createdAt.toISOString(),
        })),
        callHistory: lead.followups.map((f) => ({
          id: f.id,
          caller: f.salesperson?.name || "Sales",
          notes: f.notes || "",
          date: f.scheduledAt.toISOString(),
          outcome: f.result || f.status,
          status: f.status,
          communicationType: f.communicationType,
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/leads/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch lead" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const existing = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      include: { assignedSalesperson: { select: { id: true, name: true } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    if (
      authRes.activeRole === "SALES" &&
      existing.assignedSalespersonId !== authRes.id &&
      existing.createdById !== authRes.id
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = leadUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid lead update" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const updateData: Record<string, any> = {};

    const nextStage = body.stage || body.status;
    if (nextStage !== undefined) {
      updateData.status = nextStage;
      if (nextStage !== "LOST" && existing.status === "LOST") {
        updateData.lostReason = null;
      }
    }
    if (body.leadPriority !== undefined || body.priority !== undefined) {
      updateData.priority = body.leadPriority || body.priority;
    }
    if (body.clientName !== undefined || body.companyName !== undefined) {
      updateData.companyName = body.clientName ?? body.companyName;
    }
    if (body.contactPerson !== undefined) updateData.contactPerson = body.contactPerson;
    if (body.phone !== undefined || body.mobile !== undefined) {
      updateData.mobile = body.phone ?? body.mobile;
    }
    if (body.whatsapp !== undefined) updateData.whatsapp = body.whatsapp || null;
    if (body.email !== undefined) updateData.email = body.email || null;
    if (body.source !== undefined) updateData.source = body.source;
    if (body.projectScope !== undefined || body.interestedService !== undefined) {
      updateData.interestedService = body.projectScope ?? body.interestedService;
    }
    if (body.leadValue !== undefined || body.estimatedBudget !== undefined) {
      updateData.estimatedBudget = body.leadValue ?? body.estimatedBudget;
    }
    if (body.expectedRevenue !== undefined || body.expectedValue !== undefined) {
      updateData.expectedValue = body.expectedRevenue ?? body.expectedValue;
    }
    if (body.gstNo !== undefined) {
      updateData.description = body.gstNo ? `GST: ${body.gstNo}` : null;
    }
    if (body.remarks !== undefined) updateData.remarks = body.remarks;
    if (body.lostReason !== undefined) updateData.lostReason = body.lostReason || null;
    if (body.nextFollowupAt !== undefined) updateData.nextFollowupAt = body.nextFollowupAt;

    let reassignedToName: string | null = null;
    if (
      authRes.activeRole !== "SALES" &&
      body.assignedSalespersonId !== undefined &&
      body.assignedSalespersonId !== existing.assignedSalespersonId
    ) {
      if (body.assignedSalespersonId) {
        const rep = await prisma.user.findFirst({
          where: { id: body.assignedSalespersonId, isActive: true },
          select: { id: true, name: true },
        });
        if (!rep) {
          return NextResponse.json(
            { success: false, error: "Selected salesperson was not found" },
            { status: 400 }
          );
        }
        updateData.assignedSalespersonId = rep.id;
        reassignedToName = rep.name;
      } else {
        updateData.assignedSalespersonId = null;
      }
    }

    const lead = await prisma.lead.update({
      where: { id: existing.id },
      data: updateData,
      include: { assignedSalesperson: { select: { id: true, name: true } } },
    });

    const summaryParts: string[] = [];
    if (nextStage && nextStage !== existing.status) {
      summaryParts.push(
        nextStage === "LOST" && lead.lostReason
          ? `Moved from ${existing.status} to LOST (${lead.lostReason})`
          : `Moved stage from ${existing.status} to ${nextStage}`
      );
    }
    if (reassignedToName) {
      summaryParts.push(`Reassigned to ${reassignedToName}`);
    }
    const activityText =
      summaryParts.length > 0
        ? summaryParts.join(" · ")
        : `Updated lead fields (${Object.keys(updateData).join(", ")})`;

    await prisma.leadActivity
      .create({
        data: {
          leadId: existing.id,
          actorId: authRes.id,
          action: reassignedToName ? "LEAD_REASSIGNED" : "LEAD_UPDATED",
          detailsJson: JSON.stringify({
            text: activityText,
            updatedFields: Object.keys(updateData),
            author: authRes.name,
            stage: lead.status,
          }),
        },
      })
      .catch(() => { });

    if (reassignedToName && lead.assignedSalespersonId && lead.assignedSalespersonId !== authRes.id) {
      createAndSendNotification({
        recipientId: lead.assignedSalespersonId,
        title: `Lead Assigned: ${lead.companyName || lead.contactPerson}`,
        message: `${authRes.name} reassigned ${lead.leadNumber} to you.`,
        linkUrl: `/leads/${lead.id}`,
        type: "LEAD_CREATED",
        urgency: "MEDIUM",
      }).catch(() => { });
    }

    await logActivityEvent({
      eventType: "LEAD_UPDATED",
      actorId: authRes.id,
      entityType: "LEAD",
      entityId: lead.id,
      metadata: {
        leadNumber: lead.leadNumber,
        stage: lead.status,
        lostReason: lead.lostReason || undefined,
      },
    });

    const effectiveGstNo = lead.description?.startsWith("GST: ")
      ? lead.description.replace("GST: ", "")
      : lead.description || undefined;

    return NextResponse.json({
      success: true,
      data: {
        id: lead.id,
        leadNumber: lead.leadNumber,
        clientName: lead.companyName || lead.contactPerson,
        contactPerson: lead.contactPerson,
        email: lead.email || "",
        phone: lead.mobile,
        whatsapp: lead.whatsapp || "",
        source: lead.source || "WEBSITE",
        stage: normalizeLeadStage(lead.status),
        status: normalizeLeadStage(lead.status),
        leadValue: lead.estimatedBudget,
        expectedRevenue: lead.expectedValue,
        projectScope: lead.interestedService,
        assignedSalespersonId: lead.assignedSalespersonId || null,
        assignedSales: lead.assignedSalesperson?.name || "Unassigned",
        gstNo: effectiveGstNo,
        remarks: lead.remarks || "",
        lostReason: lead.lostReason || null,
        convertedClientId: lead.convertedClientId || null,
        nextFollowupDate: lead.nextFollowupAt ? lead.nextFollowupAt.toISOString() : null,
        leadPriority: lead.priority,
        updatedAt: lead.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("PATCH /api/leads/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update lead" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  // Hard delete restricted strictly to Organization OWNER to protect audit history & follow-ups
  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json(
      {
        success: false,
        error: "Forbidden: Only the Organization Owner can permanently delete leads. Mark the lead as LOST with a reason instead.",
      },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      select: { id: true, leadNumber: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    await prisma.lead.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "LEAD_DELETED",
      actorId: authRes.id,
      entityType: "LEAD",
      entityId: existing.id,
      metadata: { leadNumber: existing.leadNumber },
    });

    return NextResponse.json({ success: true, message: "Lead deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/leads/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete lead" }, { status: 500 });
  }
}
