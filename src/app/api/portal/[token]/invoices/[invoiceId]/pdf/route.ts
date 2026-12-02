import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePublicPortalToken } from "@/lib/portalAuth";
import { generateInvoicePdfBuffer } from "@/lib/pdf/invoicePdf";

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string; invoiceId: string }> }
) {
  const { token, invoiceId } = await context.params;
  const validated = await validatePublicPortalToken(req, token);
  if ("error" in validated) return validated.error;
  const { portalToken } = validated;

  try {
    // Strictly scoped to this portal token's exact client & project (zero cross-project IDOR)
    const [invoice, companySetting] = await Promise.all([
      prisma.invoice.findFirst({
        where: {
          id: invoiceId,
          clientId: portalToken.clientId,
          projectId: portalToken.projectId,
        },
        include: {
          client: {
            select: {
              companyName: true,
              billingAddress: true,
              taxId: true,
              email: true,
              phone: true,
            },
          },
          project: { select: { name: true, projectNumber: true } },
        },
      }),
      prisma.systemSetting.findUnique({ where: { key: "companyName" } }),
    ]);

    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
    }

    const pdfBuffer = await generateInvoicePdfBuffer({
      ...invoice,
      companyName: companySetting?.value || "Emperor Smart Solutions",
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/portal/[token]/invoices/[invoiceId]/pdf error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate invoice PDF" }, { status: 500 });
  }
}
