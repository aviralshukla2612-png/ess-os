import PDFDocument from "pdfkit";

export interface GovernanceDossierInput {
  companyName: string;
  project: {
    projectNumber: string;
    name: string;
    status: string;
    contractValue: number;
    targetDeadline: Date | null;
    progressPercentage: number;
    scopeText: string | null;
  };
  client: {
    companyName: string;
    email: string;
    phone: string;
    taxId: string | null;
  };
  documents: Array<{
    title: string;
    category: string;
    version: number;
    visibility: string;
    approvalStatus: string;
    approvedByName: string | null;
    approvedAt: Date | null;
  }>;
  stages: Array<{
    name: string;
    status: string;
    progressPercentage: number;
    requiresClientSignOff: boolean;
    signOffStatus: string;
    signedOffByName: string | null;
    signedOffAt: Date | null;
  }>;
  changeRequests: Array<{
    requestNumber: string;
    requestedChange: string;
    costImpactAmount: number;
    timelineImpactDays: number;
    status: string;
    clientRespondedByName: string | null;
    clientRespondedAt: Date | null;
  }>;
  approvals: Array<{
    entityType: string;
    entityTitle: string;
    decision: string;
    signerName: string;
    signerEmail: string;
    contentSha256: string;
    ipAddress: string | null;
    createdAt: Date;
    notes: string | null;
  }>;
  milestones: Array<{
    title: string;
    amount: number;
    dueDate: Date;
    status: string;
    paidAmount: number;
  }>;
}

export async function generateGovernanceDossierPdf(data: GovernanceDossierInput): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: "A4", bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fmtDate = (d: Date | null | undefined) =>
      d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—";

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > 750) {
        doc.addPage();
      }
    };

    // Cover Banner
    doc.fontSize(17).font("Helvetica-Bold").fillColor("#09090b").text(data.companyName.toUpperCase(), 45, 42);
    doc.fontSize(10).font("Helvetica").fillColor("#52525b").text("PROJECT GOVERNANCE, SCOPE & APPROVAL DOSSIER", 45, 63);
    doc
      .fontSize(8.5)
      .fillColor("#71717a")
      .text(`Generated: ${fmtDate(new Date())} IST`, 350, 45, { width: 200, align: "right" });

    doc.moveTo(45, 86).lineTo(550, 86).strokeColor("#18181b").lineWidth(1.2).stroke();

    // Project Summary
    doc.y = 98;
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#09090b").text(`${data.project.projectNumber} — ${data.project.name}`);
    doc.moveDown(0.3);
    doc
      .fontSize(9.5)
      .font("Helvetica")
      .fillColor("#3f3f46")
      .text(
        `Client: ${data.client.companyName} (${data.client.email})  |  Status: ${data.project.status}  |  Contract Value: INR ${data.project.contractValue.toLocaleString("en-IN")}  |  Progress: ${data.project.progressPercentage}%`
      );
    doc.moveDown(0.8);

    const sectionTitle = (title: string) => {
      ensureSpace(45);
      doc.rect(45, doc.y, 505, 20).fill("#f4f4f5");
      doc.fillColor("#09090b").font("Helvetica-Bold").fontSize(9.5).text(title, 52, doc.y + 5);
      doc.y += 26;
    };

    // 1. Scope & Client Documents
    sectionTitle("1. BASELINE SCOPE OF WORK & SHARED DOCUMENTS");
    const visibleDocs = data.documents.filter((d) => d.visibility === "CLIENT_VISIBLE" || d.category === "SCOPE_OF_WORK");
    if (visibleDocs.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#71717a").text("No client-visible scope documents recorded yet.");
    } else {
      for (const d of visibleDocs) {
        ensureSpace(34);
        doc
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .fillColor("#09090b")
          .text(`${d.title} (v${d.version}.0 • ${d.category})`);
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#52525b")
          .text(
            `Approval: ${d.approvalStatus}${d.approvedByName ? ` — Signed by ${d.approvedByName} on ${fmtDate(d.approvedAt)}` : ""}`
          );
        doc.moveDown(0.35);
      }
    }
    doc.moveDown(0.5);

    // 2. Delivery Stage Sign-Offs
    sectionTitle("2. DELIVERY STAGES & CLIENT SIGN-OFF GATES");
    if (data.stages.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#71717a").text("No delivery stages recorded.");
    } else {
      for (const st of data.stages) {
        ensureSpace(28);
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#09090b")
          .text(`${st.name} — ${st.status} (${st.progressPercentage}%)`);
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#52525b")
          .text(
            `Client Sign-Off: ${st.signOffStatus}${st.signedOffByName ? ` by ${st.signedOffByName} (${fmtDate(st.signedOffAt)})` : ""}`
          );
        doc.moveDown(0.3);
      }
    }
    doc.moveDown(0.5);

    // 3. Change Requests
    sectionTitle("3. FORMAL CHANGE REQUESTS (SCOPE VARIATIONS)");
    if (data.changeRequests.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#71717a").text("No change requests logged.");
    } else {
      for (const cr of data.changeRequests) {
        ensureSpace(38);
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#09090b")
          .text(
            `${cr.requestNumber} [${cr.status}] — +INR ${cr.costImpactAmount.toLocaleString("en-IN")} | +${cr.timelineImpactDays} day(s)`
          );
        doc.font("Helvetica").fontSize(8.5).fillColor("#3f3f46").text(cr.requestedChange, { width: 500 });
        if (cr.clientRespondedByName) {
          doc
            .fontSize(8)
            .fillColor("#52525b")
            .text(`Client Decision By: ${cr.clientRespondedByName} on ${fmtDate(cr.clientRespondedAt)}`);
        }
        doc.moveDown(0.35);
      }
    }
    doc.moveDown(0.5);

    // 4. Immutable Digital Sign-Off Audit Ledger
    sectionTitle("4. IMMUTABLE CLIENT DIGITAL SIGN-OFF TRAIL");
    if (data.approvals.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#71717a").text("No digital client sign-offs recorded yet.");
    } else {
      for (const a of data.approvals) {
        ensureSpace(44);
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#09090b")
          .text(`[${a.decision}] ${a.entityType}: ${a.entityTitle}`);
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#3f3f46")
          .text(`Signed By: ${a.signerName} <${a.signerEmail}>  |  Timestamp: ${fmtDate(a.createdAt)}`);
        doc
          .font("Courier")
          .fontSize(7.5)
          .fillColor("#71717a")
          .text(`Verification Digest: ${a.contentSha256.slice(0, 32)}...  |  IP: ${a.ipAddress || "recorded"}`);
        if (a.notes) {
          doc.font("Helvetica").fontSize(8).fillColor("#52525b").text(`Client Remarks: ${a.notes}`);
        }
        doc.moveDown(0.4);
      }
    }
    doc.moveDown(0.5);

    // 5. Payment Milestones
    sectionTitle("5. PAYMENT MILESTONES SCHEDULE");
    if (data.milestones.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#71717a").text("No payment milestones scheduled.");
    } else {
      for (const m of data.milestones) {
        ensureSpace(24);
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#18181b")
          .text(
            `${m.title} — INR ${m.amount.toLocaleString("en-IN")}  |  Due: ${new Date(m.dueDate).toLocaleDateString("en-IN")}  |  Status: ${m.status} (Paid: INR ${m.paidAmount.toLocaleString("en-IN")})`
          );
        doc.moveDown(0.25);
      }
    }

    doc.end();
  });
}
