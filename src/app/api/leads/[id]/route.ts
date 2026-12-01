import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { leadUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const lead = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      include: {
        followups: {
          include: { salesperson: { select: { id: true, name: true } } },
          orderBy: { scheduledAt: "desc" },
        },
        activities: { orderBy: { createdAt: "desc" } },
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
        stage: lead.status,
        leadValue: lead.estimatedBudget,
        expectedRevenue: lead.expectedValue,
        projectScope: lead.interestedService,
        leadPriority: lead.priority,
        remarks: lead.remarks || "",
        gstNo: effectiveGstNo,
        assignedSales: lead.assignedSalesperson?.name || lead.createdBy?.name || "Unassigned",
        notes,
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
      include: { assignedSalesperson: { select: { name: true } } },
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

    if (body.stage !== undefined || body.status !== undefined) {
      updateData.status = body.stage || body.status;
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
    if (body.email !== undefined) updateData.email = body.email || null;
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
    if (body.lostReason !== undefined) updateData.lostReason = body.lostReason;
    if (body.nextFollowupAt !== undefined) updateData.nextFollowupAt = body.nextFollowupAt;

    const lead = await prisma.lead.update({
      where: { id: existing.id },
      data: updateData,
      include: { assignedSalesperson: { select: { name: true } } },
    });

    await prisma.leadActivity
      .create({
        data: {
          leadId: existing.id,
          actorId: authRes.id,
          action: "LEAD_UPDATED",
          detailsJson: JSON.stringify({
            updatedFields: Object.keys(updateData),
            author: authRes.name,
            stage: lead.status,
          }),
        },
      })
      .catch(() => {});

    await logActivityEvent({
      eventType: "LEAD_UPDATED",
      actorId: authRes.id,
      entityType: "LEAD",
      entityId: lead.id,
      metadata: { leadNumber: lead.leadNumber, stage: lead.status },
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
        stage: lead.status,
        leadValue: lead.estimatedBudget,
        expectedRevenue: lead.expectedValue,
        projectScope: lead.interestedService,
        assignedSales: lead.assignedSalesperson?.name || "Unassigned",
        gstNo: effectiveGstNo,
        remarks: lead.remarks || "",
        nextFollowupDate: lead.nextFollowupAt ? lead.nextFollowupAt.toISOString() : null,
        leadPriority: lead.priority,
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

  try {
    const { id } = await context.params;
    const existing = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      select: { id: true, leadNumber: true, createdById: true, assignedSalespersonId: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    if (
      authRes.activeRole === "SALES" &&
      existing.createdById !== authRes.id &&
      existing.assignedSalespersonId !== authRes.id
    ) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only delete leads assigned to or created by you" },
        { status: 403 }
      );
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
