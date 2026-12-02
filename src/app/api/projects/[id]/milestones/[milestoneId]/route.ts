import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const patchMilestoneSchema = z.object({
  action: z.enum(["UPDATE", "GENERATE_INVOICE"]).default("UPDATE"),
  status: z.enum(["UPCOMING", "INVOICED", "PAID", "OVERDUE"]).optional(),
  paidAmount: z.coerce.number().finite().min(0).optional(),
  paymentMethod: z.string().trim().max(60).optional().nullable(),
  transactionReference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  taxRate: z.coerce.number().min(0).max(50).default(18),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; milestoneId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, milestoneId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  if (!access.isAdmin && !access.isFinanceAdmin) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = patchMilestoneSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid milestone payload" },
        { status: 400 }
      );
    }

    const milestone = await prisma.paymentMilestone.findFirst({
      where: { id: milestoneId, projectId: access.project.id },
    });
    if (!milestone) {
      return NextResponse.json({ success: false, error: "Milestone not found" }, { status: 404 });
    }

    if (parsed.data.action === "GENERATE_INVOICE") {
      if (milestone.invoiceNumber) {
        return NextResponse.json(
          { success: false, error: `Invoice ${milestone.invoiceNumber} was already generated for this milestone.` },
          { status: 409 }
        );
      }

      const amountPaise = Math.round(milestone.amount * 100);
      const taxPaise = Math.round((amountPaise * parsed.data.taxRate) / 100);
      const totalAmount = amountPaise / 100;
      const taxAmount = taxPaise / 100;
      const grandTotal = (amountPaise + taxPaise) / 100;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

      const result = await prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber,
            projectId: access.project.id,
            clientId: access.project.clientId,
            dueDate: milestone.dueDate,
            totalAmount,
            taxRate: parsed.data.taxRate,
            taxAmount,
            grandTotal,
            paidAmount: 0,
            status: "UNPAID",
            notes: milestone.notes,
            itemsJson: JSON.stringify([{ description: milestone.title, amount: totalAmount }]),
          },
        });

        const updatedMilestone = await tx.paymentMilestone.update({
          where: { id: milestone.id },
          data: {
            invoiceNumber: invoice.invoiceNumber,
            status: milestone.status === "PAID" ? "PAID" : "INVOICED",
          },
        });

        // Recompute client ledger cleanly
        const activeInvoices = await tx.invoice.findMany({
          where: { clientId: access.project.clientId, status: { not: "CANCELLED" } },
          select: { grandTotal: true, paidAmount: true, status: true },
        });
        const totalBusiness = activeInvoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
        const outstandingBalance = activeInvoices.reduce((s, i) => {
          const gt = i.grandTotal || 0;
          const paid = i.status === "PAID" ? gt : Math.min(gt, Math.max(0, i.paidAmount || 0));
          return s + Math.max(0, gt - paid);
        }, 0);

        await tx.client.update({
          where: { id: access.project.clientId },
          data: {
            totalBusiness: Math.round(totalBusiness * 100) / 100,
            outstandingBalance: Math.round(outstandingBalance * 100) / 100,
          },
        });

        return { invoice, milestone: updatedMilestone };
      });

      await logActivityEvent({
        eventType: "INVOICE_GENERATED_FROM_MILESTONE",
        actorId: authRes.id,
        entityType: "INVOICE",
        entityId: result.invoice.id,
        projectId: access.project.id,
        clientId: access.project.clientId,
        metadata: { invoiceNumber: result.invoice.invoiceNumber, milestoneId: milestone.id, grandTotal },
      });

      return NextResponse.json({ success: true, data: result });
    }

    const updated = await prisma.paymentMilestone.update({
      where: { id: milestone.id },
      data: {
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.paidAmount !== undefined ? { paidAmount: parsed.data.paidAmount } : {}),
        ...(parsed.data.status === "PAID"
          ? { paidAmount: milestone.amount, paidAt: new Date() }
          : {}),
        ...(parsed.data.paymentMethod !== undefined ? { paymentMethod: parsed.data.paymentMethod } : {}),
        ...(parsed.data.transactionReference !== undefined
          ? { transactionReference: parsed.data.transactionReference }
          : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/projects/[id]/milestones/[milestoneId] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update milestone" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; milestoneId: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id, milestoneId } = await context.params;
  const access = await resolveProjectAccess(id, authRes, true);
  if ("error" in access) return access.error;

  await prisma.paymentMilestone.deleteMany({
    where: { id: milestoneId, projectId: access.project.id },
  });

  return NextResponse.json({ success: true });
}
