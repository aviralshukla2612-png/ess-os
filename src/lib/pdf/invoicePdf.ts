import PDFDocument from "pdfkit";

export interface InvoicePdfInput {
  invoiceNumber: string;
  issueDate: Date | string;
  dueDate: Date | string;
  totalAmount: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  status: string;
  paymentMethod?: string | null;
  transactionReference?: string | null;
  notes?: string | null;
  itemsJson?: string | null;
  client: {
    companyName: string;
    billingAddress?: string | null;
    taxId?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  project: {
    name: string;
    projectNumber?: string | null;
  };
  companyName?: string;
}

export async function generateInvoicePdfBuffer(inv: InvoicePdfInput): Promise<Buffer> {
  let items: Array<{ description: string; amount?: number; qty?: number; rate?: number }> = [];
  try {
    const parsed = JSON.parse(inv.itemsJson || "[]");
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }

  if (items.length === 0) {
    items = [{ description: `${inv.project.name} — Billing Invoice`, amount: inv.totalAmount }];
  }

  const now = new Date();
  const effectiveStatus =
    (inv.status === "UNPAID" || inv.status === "PARTIALLY_PAID") && new Date(inv.dueDate) < now
      ? "OVERDUE"
      : inv.status;
  const effectivePaid = inv.status === "PAID" ? inv.grandTotal : Math.min(inv.grandTotal, Math.max(0, inv.paidAmount || 0));
  const balanceDue = Math.max(0, Math.round((inv.grandTotal - effectivePaid) * 100) / 100);
  const companyTitle = (inv.companyName || "EMPEROR SMART SOLUTIONS").toUpperCase();

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: "A4", bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Header
    doc.fontSize(18).font("Helvetica-Bold").fillColor("#09090b").text(companyTitle, 45, 42, { width: 320 });
    doc.fontSize(9.5).font("Helvetica").fillColor("#52525b").text("TAX INVOICE", 45, 65);

    // Invoice metadata right column
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#1d4ed8").text(inv.invoiceNumber, 365, 42, {
      align: "right",
      width: 185,
    });
    doc.fontSize(9).font("Helvetica").fillColor("#3f3f46");
    doc.text(
      `Issue Date: ${new Date(inv.issueDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
      365,
      60,
      { align: "right", width: 185 }
    );
    doc.text(
      `Due Date: ${new Date(inv.dueDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
      365,
      73,
      { align: "right", width: 185 }
    );

    const statusColor =
      effectiveStatus === "PAID"
        ? "#047857"
        : effectiveStatus === "OVERDUE"
        ? "#be123c"
        : "#b45309";
    doc.font("Helvetica-Bold").fillColor(statusColor).text(`Status: ${effectiveStatus.replace(/_/g, " ")}`, 365, 86, {
      align: "right",
      width: 185,
    });

    doc.moveTo(45, 108).lineTo(550, 108).strokeColor("#e4e4e7").stroke();

    // Bill To & Project Info
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#71717a").text("BILL TO", 45, 122);
    doc.fontSize(11.5).font("Helvetica-Bold").fillColor("#09090b").text(inv.client.companyName, 45, 136, { width: 260 });
    let leftY = doc.y + 3;
    doc.fontSize(9).font("Helvetica").fillColor("#3f3f46");
    if (inv.client.billingAddress) {
      doc.text(inv.client.billingAddress, 45, leftY, { width: 260 });
      leftY = doc.y + 2;
    }
    if (inv.client.taxId) {
      doc.text(`GSTIN: ${inv.client.taxId}`, 45, leftY, { width: 260 });
      leftY = doc.y + 2;
    }
    if (inv.client.email) {
      doc.text(inv.client.email, 45, leftY, { width: 260 });
      leftY = doc.y + 2;
    }

    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#71717a").text("PROJECT REFERENCE", 330, 122, { width: 220 });
    doc.fontSize(10.5).font("Helvetica-Bold").fillColor("#09090b").text(inv.project.name, 330, 136, { width: 220 });
    if (inv.project.projectNumber) {
      doc.fontSize(9).font("Helvetica").fillColor("#52525b").text(inv.project.projectNumber, 330, doc.y + 2, { width: 220 });
    }

    let y = Math.max(leftY + 14, 200);

    // Table Header
    doc.rect(45, y, 505, 24).fill("#18181b");
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
    doc.text("Description", 55, y + 7, { width: 355 });
    doc.text("Amount (INR)", 420, y + 7, { width: 120, align: "right" });
    y += 30;

    doc.font("Helvetica").fontSize(9.5).fillColor("#18181b");
    for (const item of items) {
      const desc = String(item.description || "Deliverable milestone");
      const lineAmt =
        typeof item.amount === "number"
          ? item.amount
          : Number(item.qty || 1) * Number(item.rate || 0);
      const rowHeight = Math.max(22, doc.heightOfString(desc, { width: 355 }) + 10);

      if (y + rowHeight > 690) {
        doc.addPage();
        y = 50;
      }

      doc.text(desc, 55, y, { width: 355 });
      doc.text(lineAmt.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 420, y, {
        width: 120,
        align: "right",
      });
      y += rowHeight;
      doc.moveTo(45, y - 4).lineTo(550, y - 4).strokeColor("#f4f4f5").stroke();
    }

    // Totals box
    y += 12;
    if (y > 650) {
      doc.addPage();
      y = 50;
    }

    const fmtInr = (v: number) =>
      `INR ${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    doc.font("Helvetica").fontSize(9.5).fillColor("#3f3f46");
    doc.text("Subtotal:", 330, y, { width: 105, align: "right" });
    doc.text(fmtInr(inv.totalAmount), 440, y, { width: 105, align: "right" });
    y += 18;

    const effectiveTaxRate =
      inv.taxRate || (inv.totalAmount > 0 ? Math.round((inv.taxAmount / inv.totalAmount) * 100) : 18);
    doc.text(`GST (${effectiveTaxRate}%):`, 330, y, { width: 105, align: "right" });
    doc.text(fmtInr(inv.taxAmount), 440, y, { width: 105, align: "right" });
    y += 20;

    doc.moveTo(330, y - 4).lineTo(550, y - 4).strokeColor("#d4d4d8").stroke();
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#09090b");
    doc.text("Grand Total:", 330, y + 2, { width: 105, align: "right" });
    doc.text(fmtInr(inv.grandTotal), 440, y + 2, { width: 105, align: "right" });
    y += 24;

    if (effectivePaid > 0) {
      doc.font("Helvetica").fontSize(9.5).fillColor("#047857");
      doc.text("Amount Paid:", 330, y, { width: 105, align: "right" });
      doc.text(`- ${fmtInr(effectivePaid)}`, 440, y, { width: 105, align: "right" });
      y += 18;
    }

    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(balanceDue > 0 ? "#be123c" : "#047857");
    doc.text("Balance Due:", 330, y, { width: 105, align: "right" });
    doc.text(fmtInr(balanceDue), 440, y, { width: 105, align: "right" });
    y += 30;

    if (inv.transactionReference || inv.paymentMethod) {
      doc.rect(45, y, 505, 42).fill("#f4f4f5");
      doc.fillColor("#18181b").font("Helvetica-Bold").fontSize(9).text("Payment Record", 55, y + 8);
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#3f3f46")
        .text(
          `Method: ${inv.paymentMethod || "Bank Transfer / UPI"}   |   Reference / UTR: ${inv.transactionReference || "Recorded"}`,
          55,
          y + 23,
          { width: 485 }
        );
      y += 54;
    }

    if (inv.notes) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#18181b").text("Notes & Payment Terms:", 45, y);
      doc.font("Helvetica").fontSize(8.5).fillColor("#52525b").text(inv.notes, 45, y + 14, { width: 505 });
    }

    doc
      .fontSize(8)
      .fillColor("#a1a1aa")
      .text("This is a computer-generated invoice issued by " + companyTitle + ".", 45, 780, {
        width: 505,
        align: "center",
      });

    doc.end();
  });
}
