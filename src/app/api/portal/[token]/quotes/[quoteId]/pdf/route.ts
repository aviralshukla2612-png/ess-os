import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePublicPortalToken } from "@/lib/portalAuth";
import { generateQuotePdfBuffer } from "@/lib/pdf/quotePdf";

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string; quoteId: string }> }
) {
  const { token, quoteId } = await context.params;
  const validated = await validatePublicPortalToken(req, token);
  if ("error" in validated) return validated.error;
  const { portalToken } = validated;

  try {
    const [quote, companySetting] = await Promise.all([
      prisma.quote.findFirst({
        where: { id: quoteId, clientId: portalToken.clientId },
        include: {
          client: { select: { billingAddress: true, taxId: true } },
        },
      }),
      prisma.systemSetting.findUnique({ where: { key: "companyName" } }),
    ]);

    if (!quote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    const pdfBuffer = await generateQuotePdfBuffer({
      quoteNumber: quote.quoteNumber,
      clientName: quote.clientName,
      title: quote.title,
      itemsJson: quote.itemsJson,
      subtotal: quote.subtotal,
      taxRate: quote.taxRate,
      taxAmount: quote.taxAmount,
      grandTotal: quote.grandTotal,
      status: quote.status,
      validUntil: quote.validUntil,
      notes: quote.notes,
      createdAt: quote.createdAt,
      companyName: companySetting?.value || "Emperor Smart Solutions",
      clientBillingAddress: quote.client?.billingAddress,
      clientTaxId: quote.client?.taxId,
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${quote.quoteNumber}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/portal/[token]/quotes/[quoteId]/pdf error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate quote PDF" }, { status: 500 });
  }
}
