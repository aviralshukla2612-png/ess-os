import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePublicPortalToken } from "@/lib/portalAuth";
import { notifyAdmins } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const paymentProofSchema = z.object({
  invoiceId: z.string().trim().min(1, "invoiceId is required"),
  paymentMethod: z.enum(["NEFT", "RTGS", "IMPS", "UPI", "BANK_TRANSFER", "CHEQUE", "RAZORPAY", "OTHER"]).default("UPI"),
  transactionReference: z.string().trim().min(4, "Please enter a valid UTR / Transaction Reference").max(120),
  payerName: z.string().trim().min(2).max(120).optional(),
  notes: z.string().trim().max(600).optional(),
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
    const parsed = paymentProofSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid payment reference" },
        { status: 400 }
      );
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id: parsed.data.invoiceId,
        clientId: portalToken.clientId,
        projectId: portalToken.projectId,
      },
    });

    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found for this project" }, { status: 404 });
    }
    if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
      return NextResponse.json({ success: false, error: "This invoice is already settled or cancelled." }, { status: 409 });
    }

    const noteLine = `Client payment reference submitted (${parsed.data.paymentMethod}: ${parsed.data.transactionReference})${
      parsed.data.payerName ? ` by ${parsed.data.payerName}` : ""
    }${parsed.data.notes ? ` — ${parsed.data.notes}` : ""}`;

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        paymentMethod: parsed.data.paymentMethod,
        transactionReference: parsed.data.transactionReference,
        notes: invoice.notes ? `${invoice.notes}\n${noteLine}` : noteLine,
      },
    });

    await logActivityEvent({
      eventType: "CLIENT_SUBMITTED_PAYMENT_REFERENCE",
      actorId: portalToken.project.createdById,
      entityType: "INVOICE",
      entityId: invoice.id,
      clientId: portalToken.clientId,
      projectId: portalToken.projectId,
      metadata: {
        invoiceNumber: invoice.invoiceNumber,
        paymentMethod: parsed.data.paymentMethod,
        transactionReference: parsed.data.transactionReference,
      },
    });

    notifyAdmins({
      title: `Payment Reference Submitted: ${invoice.invoiceNumber}`,
      message: `${portalToken.client.companyName} submitted ${parsed.data.paymentMethod} ref "${parsed.data.transactionReference}" for ₹${invoice.grandTotal.toLocaleString("en-IN")}. Please verify in Finance.`,
      linkUrl: "/finance",
      type: "PAYMENT_PROOF",
      urgency: "HIGH",
      metadata: { invoiceId: invoice.id },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Payment reference submitted. Our accounts team will verify and mark the invoice paid.",
      data: {
        id: updated.id,
        transactionReference: updated.transactionReference,
        paymentMethod: updated.paymentMethod,
      },
    });
  } catch (error) {
    console.error("POST /api/portal/[token]/payment-proof error:", error);
    return NextResponse.json({ success: false, error: "Failed to record payment reference" }, { status: 500 });
  }
}
