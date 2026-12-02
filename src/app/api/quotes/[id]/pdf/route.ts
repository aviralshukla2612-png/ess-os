import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateQuotePdfBuffer } from "@/lib/pdf/quotePdf";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const [quote, companySetting] = await Promise.all([
      prisma.quote.findUnique({
        where: { id },
        include: {
          createdBy: { select: { name: true, email: true } },
          lead: { select: { assignedSalespersonId: true, createdById: true } },
          client: { select: { billingAddress: true, taxId: true, createdById: true } },
        },
      }),
      prisma.systemSetting.findUnique({ where: { key: "companyName" } }),
    ]);

    if (!quote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES") {
      const ownsQuote =
        quote.createdById === authRes.id ||
        quote.lead?.assignedSalespersonId === authRes.id ||
        quote.lead?.createdById === authRes.id ||
        quote.client?.createdById === authRes.id;
      if (!ownsQuote) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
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
    console.error("GET /api/quotes/[id]/pdf error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate quote PDF" }, { status: 500 });
  }
}
