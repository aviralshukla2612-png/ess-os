import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const patchInvoiceSchema = z.object({
  status: z.enum(["UNPAID", "PAID", "OVERDUE", "CANCELLED", "PARTIALLY_PAID"]).optional(),
  paidAmount: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
  paymentMethod: z.string().trim().max(60).optional().nullable(),
  transactionReference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

/**
 * Recomputes a client's canonical totalBusiness and outstandingBalance directly from
 * all non-cancelled invoices, eliminating any possibility of balance drift or double-counting.
 */
async function syncClientLedger(tx: any, clientId: string) {
  const activeInvoices = await tx.invoice.findMany({
    where: { clientId, status: { not: "CANCELLED" } },
    select: { grandTotal: true, paidAmount: true, status: true },
  });

  let totalBusiness = 0;
  let outstandingBalance = 0;

  for (const inv of activeInvoices) {
    const gt = Math.max(0, Number(inv.grandTotal) || 0);
    totalBusiness += gt;
    const effectivePaid = inv.status === "PAID" ? gt : Math.min(gt, Math.max(0, Number(inv.paidAmount) || 0));
    outstandingBalance += Math.max(0, gt - effectivePaid);
  }

  await tx.client.update({
    where: { id: clientId },
    data: {
      totalBusiness: Math.round(totalBusiness * 100) / 100,
      outstandingBalance: Math.round(outstandingBalance * 100) / 100,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "finance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = patchInvoiceSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid invoice update payload" },
        { status: 400 }
      );
    }

    const body = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findUnique({ where: { id } });
      if (!existing) return null;

      let nextStatus = body.status || existing.status;
      let nextPaidAmount =
        body.paidAmount !== undefined
          ? Math.min(existing.grandTotal, Math.max(0, body.paidAmount))
          : existing.paidAmount;
      let nextPaidAt = existing.paidAt;

      if (nextStatus === "PAID") {
        nextPaidAmount = existing.grandTotal;
        nextPaidAt = existing.paidAt || new Date();
      } else if (nextStatus === "CANCELLED") {
        // Retain payment history note if any, but excluded from ledger by syncClientLedger
      } else if (body.paidAmount !== undefined) {
        if (nextPaidAmount >= existing.grandTotal) {
          nextStatus = "PAID";
          nextPaidAmount = existing.grandTotal;
          nextPaidAt = new Date();
        } else if (nextPaidAmount > 0) {
          nextStatus = "PARTIALLY_PAID";
          nextPaidAt = new Date();
        } else {
          nextStatus = new Date(existing.dueDate) < new Date() ? "OVERDUE" : "UNPAID";
          nextPaidAt = null;
        }
      } else if (nextStatus === "UNPAID" || nextStatus === "OVERDUE") {
        nextPaidAmount = 0;
        nextPaidAt = null;
      }

      const inv = await tx.invoice.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          paidAmount: Math.round(nextPaidAmount * 100) / 100,
          paidAt: nextPaidAt,
          ...(body.paymentMethod !== undefined ? { paymentMethod: body.paymentMethod } : {}),
          ...(body.transactionReference !== undefined
            ? { transactionReference: body.transactionReference }
            : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });

      await syncClientLedger(tx, existing.clientId);
      return inv;
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
    }

    await logActivityEvent({
      eventType: "INVOICE_STATUS_UPDATED",
      actorId: authRes.id,
      entityType: "INVOICE",
      entityId: updated.id,
      clientId: updated.clientId,
      projectId: updated.projectId,
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        status: updated.status,
        paidAmount: updated.paidAmount,
        paymentMethod: updated.paymentMethod,
        transactionReference: updated.transactionReference,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/finance/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update invoice" }, { status: 500 });
  }
}
