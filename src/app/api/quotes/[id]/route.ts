import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { quoteUpdateSchema, normalizeLeadStage } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

const EARLY_LEAD_STAGES = ["NEW", "CONTACTED", "REQUIREMENTS"];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = quoteUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid quote update" },
        { status: 400 }
      );
    }

    const existing = await prisma.quote.findUnique({
      where: { id },
      include: {
        lead: { select: { assignedSalespersonId: true, createdById: true } },
        client: { select: { createdById: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES") {
      const ownsQuote =
        existing.createdById === authRes.id ||
        existing.lead?.assignedSalespersonId === authRes.id ||
        existing.lead?.createdById === authRes.id ||
        existing.client?.createdById === authRes.id;
      if (!ownsQuote) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }

    const updateData: Record<string, any> = {};
    const body = parsed.data;
    if (body.title !== undefined) updateData.title = body.title;
    if (body.clientName !== undefined) updateData.clientName = body.clientName;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.validUntil !== undefined) updateData.validUntil = body.validUntil;
    if (body.notes !== undefined) updateData.notes = body.notes;

    if (body.items !== undefined || body.taxRate !== undefined) {
      const items = body.items ?? JSON.parse(existing.itemsJson || "[]");
      const taxRate = body.taxRate ?? existing.taxRate;
      const subtotalPaise = items.reduce(
        (sum: number, item: any) => sum + Math.round(Number(item.qty) * Number(item.rate) * 100),
        0
      );
      const taxPaise = Math.round((subtotalPaise * taxRate) / 100);
      updateData.itemsJson = JSON.stringify(items);
      updateData.taxRate = taxRate;
      updateData.subtotal = subtotalPaise / 100;
      updateData.taxAmount = taxPaise / 100;
      updateData.grandTotal = (subtotalPaise + taxPaise) / 100;
    }

    const updated = await prisma.quote.update({
      where: { id: existing.id },
      data: updateData,
    });

    // Closed-loop Quote <-> Lead automation
    if (existing.leadId && body.status && body.status !== existing.status) {
      const linkedLead = await prisma.lead.findUnique({
        where: { id: existing.leadId },
        select: { id: true, status: true },
      });
      if (linkedLead) {
        if (body.status === "SENT") {
          if (EARLY_LEAD_STAGES.includes(normalizeLeadStage(linkedLead.status))) {
            await prisma.lead.update({
              where: { id: linkedLead.id },
              data: { status: "PROPOSAL" },
            });
          }
          await prisma.leadActivity
            .create({
              data: {
                leadId: linkedLead.id,
                actorId: authRes.id,
                action: "QUOTE_SENT",
                detailsJson: JSON.stringify({
                  text: `Proposal ${updated.quoteNumber} marked SENT (₹${updated.grandTotal.toLocaleString("en-IN")})`,
                  author: authRes.name,
                }),
              },
            })
            .catch(() => { });
        } else if (body.status === "ACCEPTED") {
          await prisma.lead.update({
            where: { id: linkedLead.id },
            data: {
              expectedValue: updated.grandTotal,
              status: linkedLead.status === "LOST" ? "NEGOTIATION" : linkedLead.status,
            },
          });
          await prisma.leadActivity
            .create({
              data: {
                leadId: linkedLead.id,
                actorId: authRes.id,
                action: "QUOTE_ACCEPTED",
                detailsJson: JSON.stringify({
                  text: `Proposal ${updated.quoteNumber} ACCEPTED — Expected deal value synced to ₹${updated.grandTotal.toLocaleString("en-IN")}`,
                  author: authRes.name,
                }),
              },
            })
            .catch(() => { });
        }
      }
    }

    await logActivityEvent({
      eventType: "QUOTE_UPDATED",
      actorId: authRes.id,
      entityType: "QUOTE",
      entityId: updated.id,
      metadata: { quoteNumber: updated.quoteNumber, status: updated.status },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/quotes/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update quote" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES") {
      if (existing.createdById !== authRes.id) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      if (existing.status !== "DRAFT") {
        return NextResponse.json(
          {
            success: false,
            error: "Forbidden: Only the Organization Owner can delete sent or accepted proposals.",
          },
          { status: 403 }
        );
      }
    }

    await prisma.quote.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "QUOTE_DELETED",
      actorId: authRes.id,
      entityType: "QUOTE",
      entityId: existing.id,
      metadata: { quoteNumber: existing.quoteNumber },
    });

    return NextResponse.json({ success: true, message: "Quote deleted" });
  } catch (error) {
    console.error("DELETE /api/quotes/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete quote" }, { status: 500 });
  }
}
