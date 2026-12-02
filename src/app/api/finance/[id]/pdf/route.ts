import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateInvoicePdfBuffer } from "@/lib/pdf/invoicePdf";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "finance");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const [invoice, companySetting] = await Promise.all([
      prisma.invoice.findUnique({
        where: { id },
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
    console.error("GET /api/finance/[id]/pdf error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate invoice PDF" }, { status: 500 });
  }
}
