"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { apiUrl } from "@/lib/config";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Layers,
  GitPullRequest,
  MessageSquare,
  IndianRupee,
  Download,
  ExternalLink,
  ShieldCheck,
  Plus,
  X,
  Check,
  Receipt,
  Calendar,
  ArrowRight,
  Send,
} from "lucide-react";

export interface PortalWorkspaceProps {
  token: string;
  companyName: string;
  client: {
    id: string;
    companyName: string;
    email: string;
    phone: string;
    primaryContactName: string;
  };
  project: {
    id: string;
    projectNumber: string;
    name: string;
    description: string | null;
    scopeText: string | null;
    status: string;
    progressPercentage: number;
    contractValue: number;
    targetDeadline: string | null;
    liveUrl: string | null;
    stagingUrl: string | null;
    designUrl: string | null;
  };
  documents: Array<{
    id: string;
    title: string;
    category: string;
    content: string;
    version: number;
    approvalStatus: string;
    approvedByName: string | null;
    approvedAt: string | null;
    updatedAt: string;
  }>;
  stages: Array<{
    id: string;
    name: string;
    orderIndex: number;
    status: string;
    progressPercentage: number;
    requiresClientSignOff: boolean;
    signOffStatus: string;
    signedOffByName: string | null;
    signedOffAt: string | null;
    clientFeedback: string | null;
    checklists: Array<{ id: string; title: string; status: string }>;
  }>;
  changeRequests: Array<{
    id: string;
    requestNumber: string;
    requestedBy: string;
    source: string;
    originalRequirement: string;
    requestedChange: string;
    reason: string | null;
    technicalImpact: string | null;
    timelineImpactDays: number;
    costImpactAmount: number;
    estimatedHours: number;
    status: string;
    clientRespondedByName: string | null;
    clientRespondedAt: string | null;
    clientDecisionNote: string | null;
    createdAt: string;
  }>;
  discussions: Array<{
    id: string;
    date: string;
    summary: string;
    discussionText: string;
    decisionsText: string | null;
    actionItemsText: string | null;
    acknowledgedByName: string | null;
    acknowledgedAt: string | null;
  }>;
  updates: Array<{
    id: string;
    title: string;
    content: string;
    blockers: string | null;
    healthStatus: string;
    authorName: string;
    createdAt: string;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    amount: number;
    dueDate: string;
    status: string;
    paidAmount: number;
    invoiceNumber: string | null;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    totalAmount: number;
    taxAmount: number;
    grandTotal: number;
    paidAmount: number;
    status: string;
    paymentMethod: string | null;
    transactionReference: string | null;
  }>;
  quotes: Array<{
    id: string;
    quoteNumber: string;
    title: string;
    grandTotal: number;
    status: string;
    validUntil: string | null;
    createdAt: string;
  }>;
  approvals: Array<{
    id: string;
    entityType: string;
    entityTitle: string;
    entityVersion: number | null;
    decision: string;
    signerName: string;
    signerEmail: string;
    notes: string | null;
    contentSha256: string;
    createdAt: string;
  }>;
}

type PortalTab = "overview" | "scope" | "roadmap" | "changes" | "meetings" | "billing";

interface SignOffTarget {
  entityType: "SOW_DOCUMENT" | "STAGE_SIGNOFF" | "CHANGE_REQUEST" | "DISCUSSION_MINUTES" | "QUOTE";
  entityId: string;
  title: string;
  summary: string;
  decision: "APPROVED" | "DECLINED" | "REVISION_REQUESTED" | "ACKNOWLEDGED";
  confirmButtonLabel: string;
  isDestructive?: boolean;
}

export function ClientPortalWorkspace(props: PortalWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PortalTab>("overview");
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Digital Sign-Off Modal state
  const [signOffTarget, setSignOffTarget] = useState<SignOffTarget | null>(null);
  const [signerName, setSignerName] = useState(props.client.primaryContactName || "");
  const [signerEmail, setSignerEmail] = useState(props.client.email || "");
  const [signOffNotes, setSignOffNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submittingSignOff, setSubmittingSignOff] = useState(false);

  // Client Change Request Submission Modal
  const [isCrModalOpen, setIsCrModalOpen] = useState(false);
  const [crRequestedBy, setCrRequestedBy] = useState(props.client.primaryContactName || "");
  const [crOriginal, setCrOriginal] = useState("");
  const [crChange, setCrChange] = useState("");
  const [crReason, setCrReason] = useState("");
  const [submittingCr, setSubmittingCr] = useState(false);

  // Payment Proof Modal
  const [paymentInvoice, setPaymentInvoice] = useState<PortalWorkspaceProps["invoices"][number] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [transactionRef, setTransactionRef] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const fmtDate = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "TBD";

  const fmtDateTime = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  const fmtInr = (amount: number) => `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;

  // Action items needing client review
  const pendingDocs = props.documents.filter((d) => d.approvalStatus === "PENDING_APPROVAL");
  const pendingStages = props.stages.filter((s) => s.signOffStatus === "READY_FOR_REVIEW");
  const pendingCrs = props.changeRequests.filter((c) => c.status === "PENDING_CLIENT_APPROVAL");
  const unackMeetings = props.discussions.filter((d) => !d.acknowledgedAt);
  const overdueInvoices = props.invoices.filter((i) => i.status === "OVERDUE");
  const pendingActionsCount =
    pendingDocs.length + pendingStages.length + pendingCrs.length + overdueInvoices.length;

  // Contract & Billing summary
  const approvedCrTotal = props.changeRequests
    .filter((c) => c.status === "APPROVED")
    .reduce((sum, c) => sum + (c.costImpactAmount || 0), 0);
  const nonCancelledInvoices = props.invoices.filter((i) => i.status !== "CANCELLED");
  const totalBilled = nonCancelledInvoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
  const totalPaid = nonCancelledInvoices.reduce(
    (s, i) => s + (i.status === "PAID" ? i.grandTotal : Math.min(i.grandTotal, i.paidAmount || 0)),
    0
  );
  const balanceDue = Math.max(0, totalBilled - totalPaid);

  const openSignOff = (target: SignOffTarget) => {
    setSignOffTarget(target);
    setSignOffNotes("");
    setConfirmed(false);
    setBanner(null);
  };

  const handleSignOffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signOffTarget || submittingSignOff) return;
    setSubmittingSignOff(true);
    setBanner(null);

    try {
      const res = await fetch(apiUrl(`/api/portal/${encodeURIComponent(props.token)}/approvals`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: signOffTarget.entityType,
          entityId: signOffTarget.entityId,
          decision: signOffTarget.decision,
          signerName: signerName.trim(),
          signerEmail: signerEmail.trim(),
          notes: signOffNotes.trim() || undefined,
          confirmed: confirmed ? true : false,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setBanner({ type: "error", text: json.error || "Could not record your response." });
        return;
      }

      const decisionPhrase =
        signOffTarget.decision === "APPROVED"
          ? "approval"
          : signOffTarget.decision === "ACKNOWLEDGED"
          ? "acknowledgment"
          : signOffTarget.decision === "DECLINED"
          ? "decline"
          : "revision request";

      setSignOffTarget(null);
      setBanner({
        type: "success",
        text: `Recorded your ${decisionPhrase} for "${signOffTarget.title}".`,
      });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error submitting response. Please try again." });
    } finally {
      setSubmittingSignOff(false);
    }
  };

  const handleCreateCr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCr) return;
    setSubmittingCr(true);
    setBanner(null);

    try {
      const res = await fetch(apiUrl(`/api/portal/${encodeURIComponent(props.token)}/change-requests`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedBy: crRequestedBy.trim(),
          originalRequirement: crOriginal.trim(),
          requestedChange: crChange.trim(),
          reason: crReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setBanner({ type: "error", text: json.error || "Failed to submit change request." });
        return;
      }
      setIsCrModalOpen(false);
      setCrOriginal("");
      setCrChange("");
      setCrReason("");
      setBanner({
        type: "success",
        text: "Change request submitted. Our delivery team will share a cost & timeline estimate shortly.",
      });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error submitting change request." });
    } finally {
      setSubmittingCr(false);
    }
  };

  const handlePaymentProofSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentInvoice || submittingPayment) return;
    setSubmittingPayment(true);
    setBanner(null);

    try {
      const res = await fetch(apiUrl(`/api/portal/${encodeURIComponent(props.token)}/payment-proof`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: paymentInvoice.id,
          paymentMethod,
          transactionReference: transactionRef.trim(),
          payerName: signerName.trim() || props.client.primaryContactName,
          notes: paymentNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setBanner({ type: "error", text: json.error || "Could not submit payment reference." });
        return;
      }
      setPaymentInvoice(null);
      setTransactionRef("");
      setPaymentNotes("");
      setBanner({
        type: "success",
        text: `Payment reference submitted for ${paymentInvoice.invoiceNumber}. Our accounts team has been notified.`,
      });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error submitting payment reference." });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const tabs: Array<{ id: PortalTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "overview", label: "Overview", icon: <ShieldCheck className="w-3.5 h-3.5" />, badge: pendingActionsCount },
    { id: "scope", label: "Scope & SOW", icon: <FileText className="w-3.5 h-3.5" />, badge: pendingDocs.length },
    { id: "roadmap", label: "Roadmap & Sign-Offs", icon: <Layers className="w-3.5 h-3.5" />, badge: pendingStages.length },
    { id: "changes", label: "Change Requests", icon: <GitPullRequest className="w-3.5 h-3.5" />, badge: pendingCrs.length },
    { id: "meetings", label: "Meetings & Decisions", icon: <MessageSquare className="w-3.5 h-3.5" />, badge: unackMeetings.length },
    { id: "billing", label: "Billing & Invoices", icon: <IndianRupee className="w-3.5 h-3.5" />, badge: overdueInvoices.length },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100">
      {/* Sticky Top Brand Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" alt={props.companyName} />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                {props.companyName}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Client Project Portal • {props.client.companyName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
              {props.project.projectNumber}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Status Banner */}
        {banner && (
          <div
            className={`p-3.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
              banner.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Executive Hero Strip */}
        <section className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                  {props.project.status.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Target Delivery: <strong className="text-zinc-800 dark:text-zinc-200">{fmtDate(props.project.targetDeadline)}</strong>
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                {props.project.name}
              </h1>
              {props.project.description && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl leading-relaxed">
                  {props.project.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {props.project.designUrl && (
                <a
                  href={props.project.designUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Design Link</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              )}
              {props.project.stagingUrl && (
                <a
                  href={props.project.stagingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Staging Preview</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              )}
              {props.project.liveUrl && (
                <a
                  href={props.project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
                >
                  <span>Live Site</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Overall Completion</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
                {Math.round(props.project.progressPercentage)}%
              </div>
              <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-zinc-900 dark:bg-zinc-100 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, props.project.progressPercentage))}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Agreed Contract Value</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
                {fmtInr(props.project.contractValue)}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {approvedCrTotal > 0 ? `Includes ${fmtInr(approvedCrTotal)} approved changes` : "Original scope baseline"}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Balance Due</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums ${
                  balanceDue > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {fmtInr(balanceDue)}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Paid {fmtInr(totalPaid)} of {fmtInr(totalBilled)} billed
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Items Awaiting You</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums ${
                  pendingActionsCount > 0
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {pendingActionsCount}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {pendingActionsCount === 0 ? "All sign-offs up to date" : "Scope, stages, or invoices"}
              </div>
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-zinc-200 dark:border-zinc-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors shrink-0 ${
                activeTab === t.id
                  ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                    activeTab === t.id
                      ? "bg-white/20 dark:bg-black/15 text-white dark:text-zinc-900"
                      : "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* TAB 1: OVERVIEW & ACTION REQUIRED */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {pendingActionsCount > 0 && (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-amber-300/80 dark:border-amber-500/30 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      Needs Your Review &amp; Sign-Off
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                    {pendingActionsCount} pending
                  </span>
                </div>

                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {pendingDocs.map((doc) => (
                    <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Scope Document Pending Sign-Off: {doc.title} (v{doc.version}.0)
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Review deliverables, exclusions, and timeline assumptions to lock the baseline scope.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("scope")}
                        className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Review &amp; Sign</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {pendingStages.map((st) => (
                    <div key={st.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Stage Ready for Client Approval: {st.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Confirm milestone deliverables so the team can proceed to the next phase.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("roadmap")}
                        className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Review Stage</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {pendingCrs.map((cr) => (
                    <div key={cr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Change Request Awaiting Decision: {cr.requestNumber} (+{fmtInr(cr.costImpactAmount)}, +{cr.timelineImpactDays}d)
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                          {cr.requestedChange}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("changes")}
                        className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Review Estimate</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {overdueInvoices.map((inv) => (
                    <div key={inv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                          Overdue Invoice: {inv.invoiceNumber} ({fmtInr(Math.max(0, inv.grandTotal - inv.paidAmount))} due)
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Due {fmtDate(inv.dueDate)} • Download invoice or share your transfer reference.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("billing")}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Open Billing</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Published Client Progress Updates */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Project Progress Updates
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Official milestones, releases, and client dependency notices.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-zinc-500">{props.updates.length} updates</span>
              </div>

              {props.updates.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  No published progress updates yet. Updates shared by your delivery team will appear here.
                </div>
              ) : (
                <div className="space-y-3">
                  {props.updates.map((u) => (
                    <div
                      key={u.id}
                      className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                              u.healthStatus === "WAITING_ON_CLIENT"
                                ? "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/20"
                                : u.healthStatus === "AT_RISK" || u.healthStatus === "BLOCKED"
                                ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20"
                                : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20"
                            }`}
                          >
                            {u.healthStatus === "WAITING_ON_CLIENT"
                              ? "Waiting on Client"
                              : u.healthStatus.replace(/_/g, " ")}
                          </span>
                          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{u.title}</h3>
                        </div>
                        <span className="text-[11px] font-mono text-zinc-500">
                          {fmtDateTime(u.createdAt)} • {u.authorName}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-line leading-relaxed">
                        {u.content}
                      </p>

                      {u.blockers && (
                        <div className="p-3 rounded-md bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                          <strong>Dependency / Client Action Needed:</strong> {u.blockers}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SCOPE OF WORK & DOCUMENTS */}
        {activeTab === "scope" && (
          <div className="space-y-6">
            {props.documents.length === 0 ? (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-2">
                <FileText className="w-8 h-8 text-zinc-400 mx-auto" />
                <h3 className="text-sm font-semibold">No Scope Documents Shared Yet</h3>
                <p className="text-xs text-zinc-500">
                  Once your project manager shares the Scope of Work (SOW), you can review and digitally sign it here.
                </p>
              </div>
            ) : (
              props.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                          {doc.category.replace(/_/g, " ")} • v{doc.version}.0
                        </span>
                        {doc.approvalStatus === "APPROVED" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" />
                            Signed &amp; Locked
                          </span>
                        ) : doc.approvalStatus === "PENDING_APPROVAL" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
                            <Clock className="w-3 h-3" />
                            Awaiting Your Sign-Off
                          </span>
                        ) : doc.approvalStatus === "REVISION_REQUESTED" ? (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                            Revision Requested
                          </span>
                        ) : null}
                      </div>
                      <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{doc.title}</h2>
                      {doc.approvedByName && doc.approvedAt && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Approved digitally by <strong>{doc.approvedByName}</strong> on {fmtDateTime(doc.approvedAt)}
                        </p>
                      )}
                    </div>

                    {doc.approvalStatus !== "APPROVED" && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "SOW_DOCUMENT",
                              entityId: doc.id,
                              title: doc.title,
                              summary: `I confirm that I have reviewed "${doc.title}" (v${doc.version}.0), including all deliverables, exclusions, and responsibilities, and approve it as the agreed project baseline.`,
                              decision: "APPROVED",
                              confirmButtonLabel: "Sign & Lock Scope",
                            })
                          }
                          className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve &amp; Sign Scope</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "SOW_DOCUMENT",
                              entityId: doc.id,
                              title: doc.title,
                              summary: `Share specific scope clarifications or edits required before approving "${doc.title}" (v${doc.version}.0).`,
                              decision: "REVISION_REQUESTED",
                              confirmButtonLabel: "Request Revisions",
                              isDestructive: true,
                            })
                          }
                          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium"
                        >
                          Request Changes
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed font-sans">
                    {doc.content}
                  </div>
                </div>
              ))
            )}

            {/* Recorded Digital Sign-Off Proof Trail */}
            {props.approvals.length > 0 && (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      Recorded Digital Sign-Off Log
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Permanent timestamped record of all scope, stage, change, and meeting approvals.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500">{props.approvals.length} records</span>
                </div>

                <div className="space-y-2.5">
                  {props.approvals.map((a) => (
                    <div
                      key={a.id}
                      className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                              a.decision === "APPROVED" || a.decision === "ACKNOWLEDGED"
                                ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                            }`}
                          >
                            {a.decision.replace(/_/g, " ")}
                          </span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">{a.entityTitle}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Signed by <strong>{a.signerName}</strong> ({a.signerEmail}) • {fmtDateTime(a.createdAt)}
                        </div>
                        {a.notes && <div className="text-[11px] text-zinc-600 dark:text-zinc-300">Note: {a.notes}</div>}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        Ref: {a.contentSha256.slice(0, 12).toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ROADMAP & STAGE SIGN-OFFS */}
        {activeTab === "roadmap" && (
          <div className="space-y-4">
            {props.stages.length === 0 ? (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center text-xs text-zinc-500">
                Delivery stages will appear here once scheduled by your project lead.
              </div>
            ) : (
              props.stages.map((st) => (
                <div
                  key={st.id}
                  className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{st.name}</h3>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                          {st.status.replace(/_/g, " ")} • {Math.round(st.progressPercentage)}%
                        </span>
                        {st.signOffStatus === "APPROVED" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" />
                            Client Signed Off
                          </span>
                        )}
                        {st.signOffStatus === "READY_FOR_REVIEW" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
                            <Clock className="w-3 h-3" />
                            Ready for Your Review
                          </span>
                        )}
                        {st.signOffStatus === "REVISION_REQUESTED" && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                            Revisions Requested
                          </span>
                        )}
                      </div>
                      {st.signedOffByName && st.signedOffAt && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {st.signOffStatus === "APPROVED" ? "Approved" : "Reviewed"} by{" "}
                          <strong>{st.signedOffByName}</strong> on {fmtDateTime(st.signedOffAt)}
                          {st.clientFeedback ? ` — "${st.clientFeedback}"` : ""}
                        </p>
                      )}
                    </div>

                    {st.signOffStatus === "READY_FOR_REVIEW" && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "STAGE_SIGNOFF",
                              entityId: st.id,
                              title: st.name,
                              summary: `Confirm that deliverables for "${st.name}" meet expectations and approve advancing to the next project stage.`,
                              decision: "APPROVED",
                              confirmButtonLabel: "Approve Stage",
                            })
                          }
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Stage</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "STAGE_SIGNOFF",
                              entityId: st.id,
                              title: st.name,
                              summary: `Specify the revisions required on "${st.name}" so our team can address them before sign-off.`,
                              decision: "REVISION_REQUESTED",
                              confirmButtonLabel: "Send Revision Notes",
                              isDestructive: true,
                            })
                          }
                          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium"
                        >
                          Request Revisions
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-zinc-900 dark:bg-zinc-100 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(0, st.progressPercentage))}%` }}
                    />
                  </div>

                  {st.checklists.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {st.checklists.map((c) => (
                        <div
                          key={c.id}
                          className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2 text-xs"
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              c.status === "COMPLETED"
                                ? "text-emerald-500"
                                : "text-zinc-300 dark:text-zinc-700"
                            }`}
                          />
                          <span
                            className={
                              c.status === "COMPLETED"
                                ? "text-zinc-800 dark:text-zinc-200 font-medium"
                                : "text-zinc-500 dark:text-zinc-400"
                            }
                          >
                            {c.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: CHANGE REQUESTS */}
        {activeTab === "changes" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Formal Change Requests
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Any addition or modification outside the signed Scope of Work is transparently estimated for cost and timeline before work begins.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCrModalOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Request a Change</span>
              </button>
            </div>

            {props.changeRequests.length === 0 ? (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center text-xs text-zinc-500">
                No change requests submitted on this project. Everything is tracking against the original signed scope.
              </div>
            ) : (
              <div className="space-y-4">
                {props.changeRequests.map((cr) => (
                  <div
                    key={cr.id}
                    className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {cr.requestNumber}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full uppercase ${
                            cr.status === "APPROVED"
                              ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20"
                              : cr.status === "DECLINED"
                              ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20"
                              : cr.status === "PENDING_CLIENT_APPROVAL"
                              ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {cr.status.replace(/_/g, " ")}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          Requested by {cr.requestedBy} • {fmtDate(cr.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                        <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-semibold tabular-nums">
                          +{fmtInr(cr.costImpactAmount)}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-semibold tabular-nums">
                          +{cr.timelineImpactDays} day{cr.timelineImpactDays === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Original Baseline Requirement
                        </div>
                        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{cr.originalRequirement}</p>
                      </div>
                      <div className="p-3.5 rounded-lg bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/40 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                          Requested New Scope
                        </div>
                        <p className="text-zinc-900 dark:text-zinc-100 font-medium leading-relaxed">
                          {cr.requestedChange}
                        </p>
                      </div>
                    </div>

                    {(cr.reason || cr.technicalImpact) && (
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                        {cr.reason && (
                          <div>
                            <strong>Business Reason:</strong> {cr.reason}
                          </div>
                        )}
                        {cr.technicalImpact && (
                          <div>
                            <strong>Delivery Impact:</strong> {cr.technicalImpact}{" "}
                            {cr.estimatedHours > 0 ? `(${cr.estimatedHours} est. hours)` : ""}
                          </div>
                        )}
                      </div>
                    )}

                    {cr.clientRespondedByName && cr.clientRespondedAt && (
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                        Decision recorded by <strong>{cr.clientRespondedByName}</strong> on{" "}
                        {fmtDateTime(cr.clientRespondedAt)}
                        {cr.clientDecisionNote ? ` — "${cr.clientDecisionNote}"` : ""}
                      </div>
                    )}

                    {cr.status === "PENDING_CLIENT_APPROVAL" && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "CHANGE_REQUEST",
                              entityId: cr.id,
                              title: `${cr.requestNumber}: ${cr.requestedChange.slice(0, 60)}`,
                              summary: `Approving ${cr.requestNumber} authorizes adding ${fmtInr(cr.costImpactAmount)} to the project contract value and extending the target delivery schedule by ${cr.timelineImpactDays} day(s).`,
                              decision: "APPROVED",
                              confirmButtonLabel: `Approve Change (+${fmtInr(cr.costImpactAmount)})`,
                            })
                          }
                          className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve (+{fmtInr(cr.costImpactAmount)} / +{cr.timelineImpactDays}d)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openSignOff({
                              entityType: "CHANGE_REQUEST",
                              entityId: cr.id,
                              title: cr.requestNumber,
                              summary: `Declining ${cr.requestNumber} keeps the project on its original agreed scope, price, and delivery timeline.`,
                              decision: "DECLINED",
                              confirmButtonLabel: "Decline & Keep Original Scope",
                              isDestructive: true,
                            })
                          }
                          className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium"
                        >
                          Decline (Stay on Original Scope)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: MEETINGS & DECISIONS */}
        {activeTab === "meetings" && (
          <div className="space-y-4">
            {props.discussions.length === 0 ? (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center text-xs text-zinc-500">
                No shared meeting minutes recorded yet. Summaries and agreed decisions from calls will appear here.
              </div>
            ) : (
              props.discussions.map((d) => (
                <div
                  key={d.id}
                  className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                    <div>
                      <div className="text-[11px] font-mono text-zinc-500">{fmtDate(d.date)}</div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{d.summary}</h3>
                    </div>

                    {d.acknowledgedByName ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Acknowledged by {d.acknowledgedByName}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openSignOff({
                            entityType: "DISCUSSION_MINUTES",
                            entityId: d.id,
                            title: d.summary,
                            summary: `Confirm that these meeting notes and recorded decisions accurately reflect our discussion on ${fmtDate(d.date)}.`,
                            decision: "ACKNOWLEDGED",
                            confirmButtonLabel: "Acknowledge Minutes",
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold shrink-0"
                      >
                        Acknowledge Minutes
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {d.discussionText}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {d.decisionsText && (
                      <div className="p-3.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Agreed Decisions
                        </div>
                        <div className="whitespace-pre-line text-zinc-800 dark:text-zinc-200 leading-relaxed">
                          {d.decisionsText}
                        </div>
                      </div>
                    )}
                    {d.actionItemsText && (
                      <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Next Action Items
                        </div>
                        <div className="whitespace-pre-line text-zinc-800 dark:text-zinc-200 leading-relaxed">
                          {d.actionItemsText}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: BILLING, QUOTES & INVOICES */}
        {activeTab === "billing" && (
          <div className="space-y-6">
            {/* Payment Milestones Schedule */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Payment Milestones Schedule
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Agreed commercial milestones across the project lifecycle.
                </p>
              </div>

              {props.milestones.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">No milestones scheduled yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] uppercase font-mono text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="py-2.5 pr-4">Milestone</th>
                        <th className="py-2.5 pr-4">Due Date</th>
                        <th className="py-2.5 pr-4 text-right">Amount</th>
                        <th className="py-2.5 pr-4">Invoice</th>
                        <th className="py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {props.milestones.map((m) => (
                        <tr key={m.id}>
                          <td className="py-3 pr-4 font-medium text-zinc-900 dark:text-zinc-100">{m.title}</td>
                          <td className="py-3 pr-4 font-mono text-zinc-500">{fmtDate(m.dueDate)}</td>
                          <td className="py-3 pr-4 font-mono font-semibold tabular-nums text-right">
                            {fmtInr(m.amount)}
                          </td>
                          <td className="py-3 pr-4 font-mono text-zinc-500">{m.invoiceNumber || "—"}</td>
                          <td className="py-3 text-right">
                            <span
                              className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                                m.status === "PAID"
                                  ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : m.status === "OVERDUE"
                                  ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                              }`}
                            >
                              {m.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Tax Invoices */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Tax Invoices &amp; Payment Receipts
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Download official GST invoices or submit your bank transfer / UPI reference for quick verification.
                </p>
              </div>

              {props.invoices.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">No invoices issued yet.</div>
              ) : (
                <div className="space-y-3">
                  {props.invoices.map((inv) => {
                    const remaining =
                      inv.status === "PAID"
                        ? 0
                        : Math.max(0, (inv.grandTotal || 0) - (inv.paidAmount || 0));
                    return (
                      <div
                        key={inv.id}
                        className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-xs text-zinc-950 dark:text-zinc-50">
                              {inv.invoiceNumber}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                                inv.status === "PAID"
                                  ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : inv.status === "OVERDUE"
                                  ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                  : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              }`}
                            >
                              {inv.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                            Total: <strong className="text-zinc-900 dark:text-zinc-100">{fmtInr(inv.grandTotal)}</strong>
                            {inv.paidAmount > 0 && inv.status !== "PAID" && ` • Paid: ${fmtInr(inv.paidAmount)} • Due: ${fmtInr(remaining)}`}
                            {" • "}Due {fmtDate(inv.dueDate)}
                          </div>
                          {inv.transactionReference && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                              Payment Ref ({inv.paymentMethod || "Transfer"}): {inv.transactionReference}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <a
                            href={apiUrl(`/api/portal/${encodeURIComponent(props.token)}/invoices/${inv.id}/pdf`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Invoice PDF</span>
                          </a>

                          {inv.status !== "PAID" && inv.status !== "CANCELLED" && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentInvoice(inv);
                                setTransactionRef(inv.transactionReference || "");
                                setPaymentMethod(inv.paymentMethod || "UPI");
                                setPaymentNotes("");
                              }}
                              className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>Submit Payment Ref</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Proposals & Quotes */}
            {props.quotes.length > 0 && (
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Proposals &amp; Quotations
                  </h2>
                </div>
                <div className="space-y-3">
                  {props.quotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {q.quoteNumber}
                          </span>
                          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {q.status}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{q.title}</div>
                        <div className="text-xs font-mono text-zinc-500 tabular-nums">
                          Grand Total: {fmtInr(q.grandTotal)} • Issued {fmtDate(q.createdAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={apiUrl(`/api/portal/${encodeURIComponent(props.token)}/quotes/${q.id}/pdf`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Quote PDF</span>
                        </a>
                        {q.status === "SENT" && (
                          <button
                            type="button"
                            onClick={() =>
                              openSignOff({
                                entityType: "QUOTE",
                                entityId: q.id,
                                title: `${q.quoteNumber}: ${q.title}`,
                                summary: `Accept commercial proposal ${q.quoteNumber} for ${fmtInr(q.grandTotal)} inclusive of taxes.`,
                                decision: "APPROVED",
                                confirmButtonLabel: "Accept Proposal",
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            Accept Proposal
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Zero-Friction Digital Sign-Off Modal */}
      {signOffTarget && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  Digital Sign-Off Confirmation
                </div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {signOffTarget.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSignOffTarget(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {signOffTarget.summary}
            </p>

            <form onSubmit={handleSignOffSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="e.g. Rajesh Mehta"
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Your Work Email *
                </label>
                <input
                  type="email"
                  required
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Remarks / Feedback {signOffTarget.isDestructive ? "*" : "(Optional)"}
                </label>
                <textarea
                  rows={3}
                  required={Boolean(signOffTarget.isDestructive)}
                  value={signOffNotes}
                  onChange={(e) => setSignOffNotes(e.target.value)}
                  placeholder={
                    signOffTarget.isDestructive
                      ? "Please specify the exact edits or reason..."
                      : "Optional notes for the delivery team..."
                  }
                  className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  required
                  className="mt-0.5 rounded border-zinc-300"
                />
                <span className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  I am authorized to represent <strong>{props.client.companyName}</strong> and confirm this digital sign-off with timestamped audit record.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSignOffTarget(null)}
                  className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSignOff || !confirmed}
                  className={`h-9 px-4 rounded-lg text-white font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 ${
                    signOffTarget.isDestructive
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{submittingSignOff ? "Recording..." : signOffTarget.confirmButtonLabel}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Client Submit Change Request Modal */}
      {isCrModalOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="text-base font-semibold">Submit a Change Request</h3>
              <button type="button" onClick={() => setIsCrModalOpen(false)} className="p-1 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCr} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  value={crRequestedBy}
                  onChange={(e) => setCrRequestedBy(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Current Agreed Behavior / Baseline *</label>
                <textarea
                  rows={2}
                  required
                  value={crOriginal}
                  onChange={(e) => setCrOriginal(e.target.value)}
                  placeholder="What was originally planned?"
                  className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Requested Addition / Change *</label>
                <textarea
                  rows={3}
                  required
                  value={crChange}
                  onChange={(e) => setCrChange(e.target.value)}
                  placeholder="Describe the new feature or workflow change you would like estimated..."
                  className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Business Goal (Optional)</label>
                <input
                  type="text"
                  value={crReason}
                  onChange={(e) => setCrReason(e.target.value)}
                  placeholder="Why is this change helpful?"
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCrModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCr}
                  className="h-9 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingCr ? "Submitting..." : "Submit for Estimate"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submit Payment Proof (UTR / UPI) Modal */}
      {paymentInvoice && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-zinc-500">{paymentInvoice.invoiceNumber}</div>
                <h3 className="text-base font-semibold">Submit Payment Reference</h3>
              </div>
              <button type="button" onClick={() => setPaymentInvoice(null)} className="p-1 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePaymentProofSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                >
                  <option value="UPI">UPI</option>
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="RAZORPAY">Online Payment Link</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">UTR / Transaction Reference Number *</label>
                <input
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="e.g. UTR42381920411 or UPI Ref ID"
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Additional Notes (Optional)</label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. Transferred from HDFC Corporate account"
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentInvoice(null)}
                  className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="h-9 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold disabled:opacity-50"
                >
                  {submittingPayment ? "Sending..." : "Submit Reference"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
