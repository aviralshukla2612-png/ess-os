import React from "react";
import { notFound } from "next/navigation";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { ClientPortalWorkspace } from "@/components/portal/ClientPortalWorkspace";

export const dynamic = "force-dynamic";

export default async function ClientPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await ensureDbReady();
  const { token } = await params;

  if (!token || token.length < 16 || token.length > 128) {
    notFound();
  }

  const portalToken = await prisma.clientPortalToken.findUnique({
    where: { token },
    include: {
      client: {
        select: {
          id: true,
          companyName: true,
          email: true,
          phone: true,
          contacts: {
            where: { isPrimary: true },
            take: 1,
            select: { name: true },
          },
        },
      },
      project: {
        include: {
          // STRICTLY CLIENT_VISIBLE ONLY — NEVER leak internal documents, internal notes, or internal daily updates
          documents: {
            where: { visibility: "CLIENT_VISIBLE" },
            orderBy: { updatedAt: "desc" },
          },
          stages: {
            include: { checklists: { orderBy: { createdAt: "asc" } } },
            orderBy: { orderIndex: "asc" },
          },
          changeRequests: {
            where: { status: { not: "DRAFT" } },
            orderBy: { createdAt: "desc" },
          },
          discussions: {
            where: { visibility: "CLIENT_VISIBLE" },
            orderBy: { date: "desc" },
          },
          clientUpdates: {
            where: { visibility: "CLIENT_VISIBLE" },
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 30,
          },
          paymentMilestones: {
            orderBy: { dueDate: "asc" },
          },
          invoices: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { issueDate: "desc" },
          },
          approvals: {
            orderBy: { createdAt: "desc" },
            take: 50,
          },
        },
      },
    },
  });

  const now = new Date();
  if (!portalToken || !portalToken.isActive || new Date(portalToken.expiresAt) < now) {
    notFound();
  }

  // Record access telemetry asynchronously without blocking SSR render
  prisma.clientPortalToken
    .update({
      where: { id: portalToken.id },
      data: { lastAccessedAt: now, accessCount: { increment: 1 } },
    })
    .catch(() => {});

  const [companySetting, clientQuotes] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { key: "companyName" } }),
    prisma.quote.findMany({
      where: { clientId: portalToken.clientId, status: { in: ["SENT", "ACCEPTED", "REJECTED"] } },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  const project = portalToken.project;

  // Compute live progress from stages when stages exist
  const stageAvgProgress =
    project.stages.length > 0
      ? Math.round(
          project.stages.reduce((sum, st) => sum + (st.progressPercentage || 0), 0) /
            project.stages.length
        )
      : project.progressPercentage || 0;

  return (
    <ClientPortalWorkspace
      token={token}
      companyName={companySetting?.value || "Emperor Smart Solutions"}
      client={{
        id: portalToken.client.id,
        companyName: portalToken.client.companyName,
        email: portalToken.client.email,
        phone: portalToken.client.phone,
        primaryContactName: portalToken.client.contacts[0]?.name || portalToken.client.companyName,
      }}
      project={{
        id: project.id,
        projectNumber: project.projectNumber,
        name: project.name,
        description: project.description,
        scopeText: project.scopeText,
        status: project.status,
        progressPercentage: stageAvgProgress,
        contractValue: project.contractValue,
        targetDeadline: project.targetDeadline ? project.targetDeadline.toISOString() : null,
        liveUrl: project.liveUrl,
        stagingUrl: project.stagingUrl,
        designUrl: project.designUrl,
      }}
      documents={project.documents.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        content: d.content,
        version: d.version,
        approvalStatus: d.approvalStatus,
        approvedByName: d.approvedByName,
        approvedAt: d.approvedAt ? d.approvedAt.toISOString() : null,
        updatedAt: d.updatedAt.toISOString(),
      }))}
      stages={project.stages.map((st) => ({
        id: st.id,
        name: st.name,
        orderIndex: st.orderIndex,
        status: st.status,
        progressPercentage: st.progressPercentage,
        requiresClientSignOff: st.requiresClientSignOff,
        signOffStatus: st.signOffStatus,
        signedOffByName: st.signedOffByName,
        signedOffAt: st.signedOffAt ? st.signedOffAt.toISOString() : null,
        clientFeedback: st.clientFeedback,
        checklists: st.checklists.map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
        })),
      }))}
      changeRequests={project.changeRequests.map((cr) => ({
        id: cr.id,
        requestNumber: cr.requestNumber,
        requestedBy: cr.requestedBy,
        source: cr.source,
        originalRequirement: cr.originalRequirement,
        requestedChange: cr.requestedChange,
        reason: cr.reason,
        technicalImpact: cr.technicalImpact,
        timelineImpactDays: cr.timelineImpactDays,
        costImpactAmount: cr.costImpactAmount,
        estimatedHours: cr.estimatedHours,
        status: cr.status,
        clientRespondedByName: cr.clientRespondedByName,
        clientRespondedAt: cr.clientRespondedAt ? cr.clientRespondedAt.toISOString() : null,
        clientDecisionNote: cr.clientDecisionNote,
        createdAt: cr.createdAt.toISOString(),
      }))}
      discussions={project.discussions.map((d) => ({
        id: d.id,
        date: d.date.toISOString(),
        summary: d.summary,
        discussionText: d.discussionText,
        decisionsText: d.decisionsText,
        actionItemsText: d.actionItemsText,
        acknowledgedByName: d.acknowledgedByName,
        acknowledgedAt: d.acknowledgedAt ? d.acknowledgedAt.toISOString() : null,
      }))}
      updates={project.clientUpdates.map((u) => ({
        id: u.id,
        title: u.title,
        content: u.content,
        blockers: u.blockers,
        healthStatus: u.healthStatus,
        authorName: u.author?.name || "Delivery Team",
        createdAt: u.createdAt.toISOString(),
      }))}
      milestones={project.paymentMilestones.map((m) => ({
        id: m.id,
        title: m.title,
        amount: m.amount,
        dueDate: m.dueDate.toISOString(),
        status:
          m.status === "UPCOMING" && new Date(m.dueDate) < now ? "OVERDUE" : m.status,
        paidAmount: m.paidAmount,
        invoiceNumber: m.invoiceNumber,
      }))}
      invoices={project.invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate.toISOString(),
        dueDate: inv.dueDate.toISOString(),
        totalAmount: inv.totalAmount,
        taxAmount: inv.taxAmount,
        grandTotal: inv.grandTotal,
        paidAmount: inv.paidAmount,
        status:
          (inv.status === "UNPAID" || inv.status === "PARTIALLY_PAID") &&
          new Date(inv.dueDate) < now
            ? "OVERDUE"
            : inv.status,
        paymentMethod: inv.paymentMethod,
        transactionReference: inv.transactionReference,
      }))}
      quotes={clientQuotes.map((q) => ({
        id: q.id,
        quoteNumber: q.quoteNumber,
        title: q.title,
        grandTotal: q.grandTotal,
        status: q.status,
        validUntil: q.validUntil ? q.validUntil.toISOString() : null,
        createdAt: q.createdAt.toISOString(),
      }))}
      approvals={project.approvals.map((a) => ({
        id: a.id,
        entityType: a.entityType,
        entityTitle: a.entityTitle,
        entityVersion: a.entityVersion,
        decision: a.decision,
        signerName: a.signerName,
        signerEmail: a.signerEmail,
        notes: a.notes,
        contentSha256: a.contentSha256,
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
