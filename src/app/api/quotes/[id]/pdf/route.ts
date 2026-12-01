import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import PDFDocument from "pdfkit";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "quotes");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const quote = await prisma.quote.findUnique({
      where: { id },
      include: { createdBy: { select: { name: true, email: true } } },
    });

    if (!quote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && quote.createdById !== authRes.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    let items: Array<{ description: string; qty: number; rate: number }> = [];
    try {
      items = JSON.parse(quote.itemsJson || "[]");
    } catch {
      items = [];
    }

    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 45, size: "A4", bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc.fontSize(20).font("Helvetica-Bold").fillColor("#1e293b").text("EMPEROR SMART SOLUTIONS", 45, 45);
      doc.fontSize(10).font("Helvetica").fillColor("#64748b").text("Commercial Proposal & Quotation", 45, 70);

      doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .fillColor("#4f46e5")
        .text(quote.quoteNumber, 380, 48, { align: "right", width: 170 });
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#475569")
        .text(
          `Date: ${new Date(quote.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
          380,
          65,
          { align: "right", width: 170 }
        );
      if (quote.validUntil) {
        doc.text(
          `Valid Until: ${new Date(quote.validUntil).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
          380,
          78,
          { align: "right", width: 170 }
        );
      }

      doc.moveTo(45, 102).lineTo(550, 102).strokeColor("#cbd5e1").stroke();

      doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a").text("Prepared For:", 45, 118);
      doc.fontSize(12).font("Helvetica-Bold").text(quote.clientName, 45, 133);
      doc.fontSize(10).font("Helvetica").fillColor("#334155").text(quote.title, 45, 150, { width: 500 });

      let y = 185;
      doc.rect(45, y, 505, 24).fill("#1e293b");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
      doc.text("Deliverable / Item", 55, y + 7, { width: 270 });
      doc.text("Qty", 335, y + 7, { width: 45, align: "right" });
      doc.text("Rate (INR)", 385, y + 7, { width: 75, align: "right" });
      doc.text("Amount (INR)", 465, y + 7, { width: 75, align: "right" });
      y += 28;

      doc.font("Helvetica").fontSize(9).fillColor("#0f172a");
      for (const item of items) {
        if (y > 700) {
          doc.addPage();
          y = 50;
        }
        const lineAmt = Number(item.qty) * Number(item.rate);
        doc.text(String(item.description || "").slice(0, 140), 55, y, { width: 270 });
        doc.text(String(item.qty), 335, y, { width: 45, align: "right" });
        doc.text(Number(item.rate).toLocaleString("en-IN"), 385, y, { width: 75, align: "right" });
        doc.text(lineAmt.toLocaleString("en-IN"), 465, y, { width: 75, align: "right" });
        y += 22;
        doc.moveTo(45, y - 4).lineTo(550, y - 4).strokeColor("#e2e8f0").stroke();
      }

      y += 14;
      doc.font("Helvetica").fontSize(10).fillColor("#334155");
      doc.text("Subtotal:", 360, y, { width: 100, align: "right" });
      doc.text(`INR ${quote.subtotal.toLocaleString("en-IN")}`, 465, y, { width: 85, align: "right" });
      y += 18;
      doc.text(`Tax (${quote.taxRate}%):`, 360, y, { width: 100, align: "right" });
      doc.text(`INR ${quote.taxAmount.toLocaleString("en-IN")}`, 465, y, { width: 85, align: "right" });
      y += 22;
      doc.font("Helvetica-Bold").fontSize(12).fillColor("#4f46e5");
      doc.text("Grand Total:", 360, y, { width: 100, align: "right" });
      doc.text(`INR ${quote.grandTotal.toLocaleString("en-IN")}`, 465, y, { width: 85, align: "right" });

      if (quote.notes) {
        y += 38;
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#0f172a").text("Notes & Commercial Terms:", 45, y);
        doc.font("Helvetica").fontSize(9).fillColor("#475569").text(quote.notes, 45, y + 14, { width: 500 });
      }

      doc.end();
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
