import PDFDocument from "pdfkit";

export interface QuotePdfInput {
  quoteNumber: string;
  clientName: string;
  title: string;
  itemsJson: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  status: string;
  validUntil?: Date | string | null;
  notes?: string | null;
  createdAt: Date | string;
  companyName?: string;
  clientBillingAddress?: string | null;
  clientTaxId?: string | null;
}

export async function generateQuotePdfBuffer(quote: QuotePdfInput): Promise<Buffer> {
  let items: Array<{ description: string; qty?: number; quantity?: number; rate?: number; unitPrice?: number }> = [];
  try {
    const parsed = JSON.parse(quote.itemsJson || "[]");
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }

  const companyTitle = (quote.companyName || "EMPEROR SMART SOLUTIONS").toUpperCase();

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: "A4", bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).font("Helvetica-Bold").fillColor("#09090b").text(companyTitle, 45, 45, { width: 320 });
    doc.fontSize(9.5).font("Helvetica").fillColor("#52525b").text("Commercial Proposal & Quotation", 45, 68);

    doc
      .fontSize(11.5)
      .font("Helvetica-Bold")
      .fillColor("#1d4ed8")
      .text(quote.quoteNumber, 370, 45, { align: "right", width: 180 });
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#52525b")
      .text(
        `Date: ${new Date(quote.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
        370,
        62,
        { align: "right", width: 180 }
      );
    if (quote.validUntil) {
      doc.text(
        `Valid Until: ${new Date(quote.validUntil).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
        370,
        75,
        { align: "right", width: 180 }
      );
    }
    doc.font("Helvetica-Bold").fillColor("#3f3f46").text(`Status: ${quote.status}`, 370, 88, {
      align: "right",
      width: 180,
    });

    doc.moveTo(45, 108).lineTo(550, 108).strokeColor("#e4e4e7").stroke();

    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#71717a").text("PREPARED FOR", 45, 122);
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#09090b").text(quote.clientName, 45, 136, { width: 500 });
    let headerY = doc.y + 2;
    doc.fontSize(9).font("Helvetica").fillColor("#3f3f46");
    if (quote.clientBillingAddress) {
      doc.text(quote.clientBillingAddress, 45, headerY, { width: 420 });
      headerY = doc.y + 2;
    }
    if (quote.clientTaxId) {
      doc.text(`GSTIN: ${quote.clientTaxId}`, 45, headerY, { width: 420 });
      headerY = doc.y + 2;
    }
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#18181b").text(quote.title, 45, headerY + 6, { width: 500 });

    let y = Math.max(doc.y + 16, 195);
    doc.rect(45, y, 505, 24).fill("#18181b");
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
    doc.text("Deliverable / Scope Item", 55, y + 7, { width: 265 });
    doc.text("Qty", 330, y + 7, { width: 45, align: "right" });
    doc.text("Rate (INR)", 380, y + 7, { width: 80, align: "right" });
    doc.text("Amount (INR)", 465, y + 7, { width: 80, align: "right" });
    y += 30;

    doc.font("Helvetica").fontSize(9).fillColor("#18181b");
    for (const item of items) {
      const desc = String(item.description || "");
      const qty = Number(item.qty ?? item.quantity ?? 1);
      const rate = Number(item.rate ?? item.unitPrice ?? 0);
      const lineAmt = qty * rate;

      // Dynamic row height prevents overlapping on long multi-line descriptions
      const descHeight = doc.heightOfString(desc, { width: 265 });
      const rowHeight = Math.max(22, descHeight + 10);

      if (y + rowHeight > 700) {
        doc.addPage();
        y = 50;
      }

      doc.text(desc, 55, y, { width: 265 });
      doc.text(String(qty), 330, y, { width: 45, align: "right" });
      doc.text(rate.toLocaleString("en-IN"), 380, y, { width: 80, align: "right" });
      doc.text(lineAmt.toLocaleString("en-IN"), 465, y, { width: 80, align: "right" });
      y += rowHeight;
      doc.moveTo(45, y - 4).lineTo(550, y - 4).strokeColor("#f4f4f5").stroke();
    }

    y += 14;
    if (y > 670) {
      doc.addPage();
      y = 50;
    }

    doc.font("Helvetica").fontSize(9.5).fillColor("#3f3f46");
    doc.text("Subtotal:", 350, y, { width: 105, align: "right" });
    doc.text(`INR ${quote.subtotal.toLocaleString("en-IN")}`, 460, y, { width: 85, align: "right" });
    y += 18;
    doc.text(`GST (${quote.taxRate}%):`, 350, y, { width: 105, align: "right" });
    doc.text(`INR ${quote.taxAmount.toLocaleString("en-IN")}`, 460, y, { width: 85, align: "right" });
    y += 22;
    doc.font("Helvetica-Bold").fontSize(11.5).fillColor("#1d4ed8");
    doc.text("Grand Total:", 350, y, { width: 105, align: "right" });
    doc.text(`INR ${quote.grandTotal.toLocaleString("en-IN")}`, 460, y, { width: 85, align: "right" });

    if (quote.notes) {
      y += 36;
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#09090b").text("Commercial Terms & Notes:", 45, y);
      doc.font("Helvetica").fontSize(9).fillColor("#52525b").text(quote.notes, 45, y + 14, { width: 505 });
    }

    doc.end();
  });
}
