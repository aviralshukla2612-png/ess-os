import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { invoiceUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "finance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = invoiceUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid invoice status" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findUnique({ where: { id } });
      if (!existing) return null;

      const inv = await tx.invoice.update({
        where: { id: existing.id },
        data: { status: parsed.data.status },
      });

      // Adjust client's outstandingBalance cleanly when transitioning to/from PAID
      if (existing.status !== "PAID" && parsed.data.status === "PAID") {
        const client = await tx.client.findUnique({
          where: { id: existing.clientId },
          select: { outstandingBalance: true },
        });
        const nextBalance = Math.max(0, (client?.outstandingBalance || 0) - existing.grandTotal);
        await tx.client.update({
          where: { id: existing.clientId },
          data: { outstandingBalance: Math.round(nextBalance * 100) / 100 },
        });
      } else if (existing.status === "PAID" && parsed.data.status !== "PAID") {
        await tx.client.update({
          where: { id: existing.clientId },
          data: { outstandingBalance: { increment: existing.grandTotal } },
        });
      }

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
      metadata: { invoiceNumber: updated.invoiceNumber, status: updated.status },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/finance/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update invoice" }, { status: 500 });
  }
}
