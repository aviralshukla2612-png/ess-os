"use client";

import React, { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { apiUrl, BASE_PATH } from "@/lib/config";
import {
  CheckCircle2,
  Clock,
  Plus,
  Send,
  Copy,
  RefreshCw,
  Trash2,
  FileText,
  Layers,
  GitPullRequest,
  MessageSquare,
  IndianRupee,
  ShieldCheck,
  ExternalLink,
  Globe,
  Lock,
  Receipt,
  Check,
  X,
  Eye,
} from "lucide-react";

const SOW_TEMPLATE = `# Baseline Scope of Work (SOW)

## 1. In-Scope Deliverables
- Module 1: Core user interface & responsive layout
- Module 2: Authentication, user roles, and dashboard workflows
- Module 3: Integrations & administrative controls

## 2. Explicit Out-of-Scope / Exclusions
- Features or integrations not explicitly listed in Section 1
- Third-party hosting, domain, SMS/WhatsApp, or payment gateway subscription charges
- Unlimited design revisions after UI/UX Stage Sign-Off

## 3. Client Responsibilities & Review SLA
- Provide brand assets, domain/hosting credentials, and content prior to development start
- Review milestone submissions within 3 business days; delays extend delivery timelines day-for-day

## 4. Change Request Policy
Any additional feature or change beyond Section 1 will be scoped as a formal Change Request (CR) with explicit cost and timeline approval prior to execution.`;

interface Props {
  section: "stages" | "docs" | "changes" | "meetings" | "milestones" | "portal";
  project: any;
  onRefresh: () => Promise<void> | void;
}

export function ProjectGovernancePanels({ section, project, onRefresh }: Props) {
  const { showToast } = useToast();
  const canManage = Boolean(project.canManageGovernance);
  const canFinance = Boolean(project.canManageFinancials);

  const [busyId, setBusyId] = useState<string | null>(null);

  // Stage form
  const [stageOpen, setStageOpen] = useState(false);
  const [stageName, setStageName] = useState("");
  const [stageChecklists, setStageChecklists] = useState("");
  const [newChecklistByStage, setNewChecklistByStage] = useState<Record<string, string>>({});

  // Doc form
  const [docOpen, setDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("SCOPE_OF_WORK");
  const [docVisibility, setDocVisibility] = useState<"INTERNAL" | "CLIENT_VISIBLE">("CLIENT_VISIBLE");
  const [docSendForSignOff, setDocSendForSignOff] = useState(true);
  const [docContent, setDocContent] = useState("");
  const [previewVersionContent, setPreviewVersionContent] = useState<{ title: string; version: number; content: string } | null>(null);

  // CR form
  const [crOpen, setCrOpen] = useState(false);
  const [crRequestedBy, setCrRequestedBy] = useState(project.clientName || "");
  const [crOriginal, setCrOriginal] = useState("");
  const [crRequested, setCrRequested] = useState("");
  const [crReason, setCrReason] = useState("");
  const [crTechImpact, setCrTechImpact] = useState("");
  const [crCost, setCrCost] = useState("0");
  const [crDays, setCrDays] = useState("0");
  const [crHours, setCrHours] = useState("0");
  const [editingCr, setEditingCr] = useState<any | null>(null);

  // Meeting form
  const [meetOpen, setMeetOpen] = useState(false);
  const [meetSummary, setMeetSummary] = useState("");
  const [meetNotes, setMeetNotes] = useState("");
  const [meetDecisions, setMeetDecisions] = useState("");
  const [meetActions, setMeetActions] = useState("");
  const [meetVisibility, setMeetVisibility] = useState<"CLIENT_VISIBLE" | "INTERNAL">("CLIENT_VISIBLE");

  // Milestone form
  const [msOpen, setMsOpen] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msAmount, setMsAmount] = useState("");
  const [msDueDate, setMsDueDate] = useState("");
  const [msNotes, setMsNotes] = useState("");

  // Portal Token form
  const [tokenLabel, setTokenLabel] = useState(`Client Access — ${project.clientName || "Primary"}`);
  const [tokenDays, setTokenDays] = useState("60");

  const fmtInr = (val: number) => `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
  const fmtDate = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

  // ── 1. STAGES & CLIENT SIGN-OFFS ───────────────────────────────────────────
  if (section === "stages") {
    const stages: any[] = project.stages || [];

    const handleCreateStage = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusyId("create-stage");
      try {
        const checklists = stageChecklists
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        const res = await fetch(apiUrl(`/api/projects/${project.id}/stages`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: stageName.trim(),
            requiresClientSignOff: true,
            checklists,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to add stage");
        showToast("Delivery stage created.", "success");
        setStageName("");
        setStageChecklists("");
        setStageOpen(false);
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to add stage", "error");
      } finally {
        setBusyId(null);
      }
    };

    const patchStage = async (stageId: string, payload: Record<string, unknown>, toastMsg: string) => {
      setBusyId(stageId);
      try {
        const res = await fetch(apiUrl(`/api/projects/${project.id}/stages/${stageId}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to update stage");
        showToast(toastMsg, "success");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Update failed", "error");
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Delivery Stages &amp; Client Sign-Off Gates ({stages.length})</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Track checklists and submit completed phases to the Client Portal for formal approval.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setStageOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Stage</span>
            </button>
          )}
        </div>

        {stageOpen && (
          <form
            onSubmit={handleCreateStage}
            className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
          >
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">New Delivery Stage</div>
            <input
              type="text"
              required
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              placeholder="e.g. 5. UAT & Production Go-Live"
              className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
            />
            <textarea
              rows={3}
              value={stageChecklists}
              onChange={(e) => setStageChecklists(e.target.value)}
              placeholder="Optional deliverables checklist (one item per line)"
              className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStageOpen(false)}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-stage"}
                className="h-8 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
              >
                Create Stage
              </button>
            </div>
          </form>
        )}

        {stages.length === 0 ? (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No stages configured yet. Add stages to enable Client Portal milestone sign-offs.
          </div>
        ) : (
          stages.map((st) => (
            <div
              key={st.id}
              className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{st.name}</h4>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {st.status} • {Math.round(st.progressPercentage)}%
                    </span>
                    {st.signOffStatus === "APPROVED" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" /> Signed Off by {st.signedOffByName}
                      </span>
                    )}
                    {st.signOffStatus === "READY_FOR_REVIEW" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
                        <Clock className="w-3 h-3" /> Sent to Client Portal
                      </span>
                    )}
                    {st.signOffStatus === "REVISION_REQUESTED" && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                        Revisions Requested: {st.clientFeedback || "See audit trail"}
                      </span>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                    <select
                      value={st.status}
                      disabled={busyId === st.id}
                      onChange={(e) =>
                        patchStage(st.id, { status: e.target.value }, `Stage marked ${e.target.value}.`)
                      }
                      className="h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-medium"
                    >
                      <option value="PENDING">Pending</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="ON_HOLD">On Hold</option>
                    </select>

                    {st.signOffStatus !== "APPROVED" && st.signOffStatus !== "READY_FOR_REVIEW" && (
                      <button
                        type="button"
                        disabled={busyId === st.id}
                        onClick={() =>
                          patchStage(
                            st.id,
                            { signOffStatus: "READY_FOR_REVIEW", requiresClientSignOff: true },
                            "Stage submitted to Client Portal for sign-off."
                          )
                        }
                        className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3 h-3" />
                        <span>Request Client Sign-Off</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-zinc-900 dark:bg-zinc-100 rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, st.progressPercentage))}%` }}
                />
              </div>

              {/* Checklist items */}
              <div className="space-y-2 pt-1">
                {(st.checklists || []).map((c: any) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={c.status === "COMPLETED"}
                      disabled={!canManage || busyId === st.id}
                      onChange={() =>
                        patchStage(st.id, { toggleChecklistId: c.id }, "Checklist updated.")
                      }
                    />
                    <span className={c.status === "COMPLETED" ? "line-through text-zinc-400" : "text-zinc-800 dark:text-zinc-200"}>
                      {c.title}
                    </span>
                  </label>
                ))}

                {canManage && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newChecklistByStage[st.id] || ""}
                      onChange={(e) =>
                        setNewChecklistByStage((prev) => ({ ...prev, [st.id]: e.target.value }))
                      }
                      placeholder="Add deliverable checklist item..."
                      className="flex-1 h-8 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      disabled={!newChecklistByStage[st.id]?.trim() || busyId === st.id}
                      onClick={() => {
                        const title = (newChecklistByStage[st.id] || "").trim();
                        if (!title) return;
                        setNewChecklistByStage((prev) => ({ ...prev, [st.id]: "" }));
                        void patchStage(st.id, { addChecklistTitle: title }, "Deliverable item added.");
                      }}
                      className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40"
                    >
                      + Add Item
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  // ── 2. SCOPE & LIVING DOCS ──────────────────────────────────────────────────
  if (section === "docs") {
    const docs: any[] = project.livingDocs || [];

    const handleCreateDoc = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusyId("create-doc");
      try {
        const res = await fetch(apiUrl("/api/docs"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: project.id,
            title: docTitle.trim(),
            category: docCategory,
            visibility: docSendForSignOff ? "CLIENT_VISIBLE" : docVisibility,
            approvalStatus: docSendForSignOff ? "PENDING_APPROVAL" : "DRAFT",
            content: docContent.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to save document");
        showToast(
          docSendForSignOff ? "Scope document published to Client Portal for sign-off." : "Document saved.",
          "success"
        );
        setDocOpen(false);
        setDocTitle("");
        setDocContent("");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to save document", "error");
      } finally {
        setBusyId(null);
      }
    };

    const handleDocAction = async (docId: string, payload: Record<string, unknown>, msg: string) => {
      setBusyId(docId);
      try {
        const res = await fetch(apiUrl(`/api/docs/${docId}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to update document");
        showToast(msg, "success");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Update failed", "error");
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Scope of Work (SOW) &amp; Project Documents ({docs.length})</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Publish client-facing Scope of Work agreements for digital sign-off or keep internal architecture specs private.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDocCategory("SCOPE_OF_WORK");
                setDocTitle(`Baseline Scope of Work (SOW) — ${project.name}`);
                setDocContent(SOW_TEMPLATE);
                setDocVisibility("CLIENT_VISIBLE");
                setDocSendForSignOff(true);
                setDocOpen(true);
              }}
              className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold"
            >
              + New SOW Template
            </button>
            <button
              type="button"
              onClick={() => {
                setDocCategory("SPEC");
                setDocTitle("");
                setDocContent("");
                setDocVisibility("INTERNAL");
                setDocSendForSignOff(false);
                setDocOpen(true);
              }}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Document</span>
            </button>
          </div>
        </div>

        {docOpen && (
          <form
            onSubmit={handleCreateDoc}
            className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 outline-none focus:border-blue-600"
                >
                  <option value="SCOPE_OF_WORK">Scope of Work (SOW)</option>
                  <option value="SPEC">Specification</option>
                  <option value="ARCHITECTURE">Architecture</option>
                  <option value="HANDOVER">Handover</option>
                  <option value="API">Integration Spec</option>
                  <option value="RUNBOOK">Runbook</option>
                  <option value="GENERAL">General</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docVisibility === "CLIENT_VISIBLE" || docSendForSignOff}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDocVisibility(checked ? "CLIENT_VISIBLE" : "INTERNAL");
                    if (!checked) setDocSendForSignOff(false);
                  }}
                />
                <span className="font-medium">Visible on Client Portal</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docSendForSignOff}
                  onChange={(e) => {
                    setDocSendForSignOff(e.target.checked);
                    if (e.target.checked) setDocVisibility("CLIENT_VISIBLE");
                  }}
                />
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  Request Client Digital Sign-Off
                </span>
              </label>
            </div>

            <textarea
              required
              rows={9}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Document contents..."
              className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono text-[11px] leading-relaxed outline-none focus:border-blue-600"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDocOpen(false)}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-doc"}
                className="h-8 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
              >
                Save &amp; Publish Document
              </button>
            </div>
          </form>
        )}

        {docs.length === 0 ? (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No documents attached yet. Use &ldquo;New SOW Template&rdquo; above to lock baseline scope with the client.
          </div>
        ) : (
          docs.map((doc) => (
            <div
              key={doc.id}
              className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {doc.category} • {doc.version}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                        doc.visibility === "CLIENT_VISIBLE"
                          ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
                      }`}
                    >
                      {doc.visibility === "CLIENT_VISIBLE" ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {doc.visibility === "CLIENT_VISIBLE" ? "Client Portal" : "Internal Only"}
                    </span>
                    {doc.approvalStatus === "APPROVED" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Signed by {doc.approvedByName}
                      </span>
                    )}
                    {doc.approvalStatus === "PENDING_APPROVAL" && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        Awaiting Client Sign-Off
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{doc.title}</h4>
                </div>

                {canManage && doc.approvalStatus !== "APPROVED" && (
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {doc.visibility !== "CLIENT_VISIBLE" ? (
                      <button
                        type="button"
                        disabled={busyId === doc.id}
                        onClick={() =>
                          handleDocAction(
                            doc.id,
                            { visibility: "CLIENT_VISIBLE", approvalStatus: "PENDING_APPROVAL" },
                            "Shared on Client Portal for digital sign-off."
                          )
                        }
                        className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3 h-3" />
                        <span>Send for Client Sign-Off</span>
                      </button>
                    ) : doc.approvalStatus !== "PENDING_APPROVAL" ? (
                      <button
                        type="button"
                        disabled={busyId === doc.id}
                        onClick={() =>
                          handleDocAction(
                            doc.id,
                            { approvalStatus: "PENDING_APPROVAL" },
                            "Marked ready for Client Sign-Off."
                          )
                        }
                        className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                      >
                        Request Sign-Off
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                {doc.content}
              </div>

              {Array.isArray(doc.versions) && doc.versions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                  <span className="text-zinc-500 font-medium">Versions:</span>
                  {doc.versions.map((v: any) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setPreviewVersionContent({ title: doc.title, version: v.version, content: v.content })
                      }
                      className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-mono text-zinc-700 dark:text-zinc-300"
                    >
                      v{v.version}.0
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {previewVersionContent && (
          <div className="fixed inset-0 z-50 bg-zinc-950/60 flex items-center justify-center p-4">
            <div className="max-w-2xl w-full bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <h4 className="text-sm font-semibold">
                  {previewVersionContent.title} — Version {previewVersionContent.version}.0
                </h4>
                <button type="button" onClick={() => setPreviewVersionContent(null)} className="p-1 text-zinc-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs whitespace-pre-wrap max-h-[60vh] overflow-y-auto font-mono">
                {previewVersionContent.content}
              </pre>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 3. CHANGE REQUESTS ──────────────────────────────────────────────────────
  if (section === "changes") {
    const crs: any[] = project.changeRequests || [];

    const handleSaveCr = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusyId("save-cr");
      try {
        const endpoint = editingCr
          ? apiUrl(`/api/projects/${project.id}/change-requests/${editingCr.id}`)
          : apiUrl(`/api/projects/${project.id}/change-requests`);
        const res = await fetch(endpoint, {
          method: editingCr ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestedBy: crRequestedBy.trim(),
            originalRequirement: crOriginal.trim(),
            requestedChange: crRequested.trim(),
            reason: crReason.trim() || undefined,
            technicalImpact: crTechImpact.trim() || undefined,
            costImpactAmount: Math.max(0, Number(crCost) || 0),
            timelineImpactDays: Math.max(0, Math.floor(Number(crDays) || 0)),
            estimatedHours: Math.max(0, Number(crHours) || 0),
            status: "PENDING_CLIENT_APPROVAL",
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to save change request");
        showToast("Change request saved & published to Client Portal for approval.", "success");
        setCrOpen(false);
        setEditingCr(null);
        setCrOriginal("");
        setCrRequested("");
        setCrReason("");
        setCrTechImpact("");
        setCrCost("0");
        setCrDays("0");
        setCrHours("0");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to save CR", "error");
      } finally {
        setBusyId(null);
      }
    };

    const updateCrStatus = async (crId: string, status: string) => {
      setBusyId(crId);
      try {
        const res = await fetch(apiUrl(`/api/projects/${project.id}/change-requests/${crId}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to update CR");
        showToast(`Change request marked ${status.replace(/_/g, " ")}.`, "success");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Update failed", "error");
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <GitPullRequest className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Formal Change Requests ({crs.length})</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Scope out-of-baseline requests with cost &amp; timeline impact and send them to the Client Portal for approval.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingCr(null);
                setCrOpen((v) => !v);
              }}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Change Request</span>
            </button>
          )}
        </div>

        {crOpen && (
          <form
            onSubmit={handleSaveCr}
            className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
          >
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              {editingCr ? `Scope & Send ${editingCr.requestNumber} to Client` : "New Change Request"}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Requested By *</label>
                <input
                  type="text"
                  required
                  value={crRequestedBy}
                  onChange={(e) => setCrRequestedBy(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium mb-1">+Cost (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={crCost}
                    onChange={(e) => setCrCost(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">+Days</label>
                  <input
                    type="number"
                    min={0}
                    value={crDays}
                    onChange={(e) => setCrDays(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Est. Hrs</label>
                  <input
                    type="number"
                    min={0}
                    value={crHours}
                    onChange={(e) => setCrHours(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Original Baseline Requirement *</label>
                <textarea
                  rows={2}
                  required
                  value={crOriginal}
                  onChange={(e) => setCrOriginal(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Requested New Change *</label>
                <textarea
                  rows={2}
                  required
                  value={crRequested}
                  onChange={(e) => setCrRequested(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={crReason}
                onChange={(e) => setCrReason(e.target.value)}
                placeholder="Business reason (optional)"
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
              <input
                type="text"
                value={crTechImpact}
                onChange={(e) => setCrTechImpact(e.target.value)}
                placeholder="Delivery / technical impact notes (optional)"
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCrOpen(false);
                  setEditingCr(null);
                }}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "save-cr"}
                className="h-8 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                Save &amp; Send to Client Portal
              </button>
            </div>
          </form>
        )}

        {crs.length === 0 ? (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No change requests logged on this project yet.
          </div>
        ) : (
          crs.map((cr) => (
            <div
              key={cr.id}
              className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {cr.requestNumber}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full uppercase ${
                      cr.status === "APPROVED"
                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : cr.status === "DECLINED"
                        ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                        : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {cr.status.replace(/_/g, " ")}
                  </span>
                  <span className="text-zinc-500">{cr.requestedBy}</span>
                </div>

                <div className="flex items-center gap-2 font-mono">
                  {cr.costImpactAmount !== null && (
                    <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-semibold">
                      +{fmtInr(cr.costImpactAmount)}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-semibold">
                    +{cr.timelineImpactDays || 0}d
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-[10px] uppercase font-semibold text-zinc-500 mb-0.5">Original Baseline</div>
                  <div className="text-zinc-700 dark:text-zinc-300">{cr.originalRequirement}</div>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-[10px] uppercase font-semibold text-blue-600 dark:text-blue-400 mb-0.5">
                    Requested Change
                  </div>
                  <div className="text-zinc-900 dark:text-zinc-100 font-medium">{cr.requestedChange}</div>
                </div>
              </div>

              {cr.clientRespondedByName && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Client response recorded by <strong>{cr.clientRespondedByName}</strong>
                  {cr.clientDecisionNote ? `: "${cr.clientDecisionNote}"` : ""}
                </div>
              )}

              {canManage && cr.status !== "APPROVED" && cr.status !== "DECLINED" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCr(cr);
                      setCrRequestedBy(cr.requestedBy || "");
                      setCrOriginal(cr.originalRequirement || "");
                      setCrRequested(cr.requestedChange || "");
                      setCrReason(cr.reason || "");
                      setCrTechImpact(cr.technicalImpact || "");
                      setCrCost(String(cr.costImpactAmount || 0));
                      setCrDays(String(cr.timelineImpactDays || 0));
                      setCrHours(String(cr.estimatedHours || 0));
                      setCrOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 font-semibold"
                  >
                    Estimate &amp; Send to Client
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cr.id}
                    onClick={() => updateCrStatus(cr.id, "APPROVED")}
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    Mark Approved
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cr.id}
                    onClick={() => updateCrStatus(cr.id, "DECLINED")}
                    className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // ── 4. MEETINGS & DECISIONS ─────────────────────────────────────────────────
  if (section === "meetings") {
    const discussions: any[] = project.discussions || [];

    const handleLogMeeting = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusyId("save-meet");
      try {
        const res = await fetch(apiUrl(`/api/projects/${project.id}/discussions`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            summary: meetSummary.trim(),
            discussionText: meetNotes.trim(),
            decisionsText: meetDecisions.trim() || undefined,
            actionItemsText: meetActions.trim() || undefined,
            visibility: meetVisibility,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to log meeting");
        showToast("Meeting minutes recorded.", "success");
        setMeetSummary("");
        setMeetNotes("");
        setMeetDecisions("");
        setMeetActions("");
        setMeetOpen(false);
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to log meeting", "error");
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Meeting Minutes &amp; Agreed Decisions ({discussions.length})</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Document calls and WhatsApp agreements so clients can acknowledge them on the portal.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setMeetOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Meeting Minutes</span>
            </button>
          )}
        </div>

        {meetOpen && (
          <form
            onSubmit={handleLogMeeting}
            className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={meetSummary}
                onChange={(e) => setMeetSummary(e.target.value)}
                placeholder="Meeting headline (e.g. Sprint 3 Review & UAT Plan)"
                className="sm:col-span-2 h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
              <select
                value={meetVisibility}
                onChange={(e) => setMeetVisibility(e.target.value as any)}
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              >
                <option value="CLIENT_VISIBLE">Share on Client Portal</option>
                <option value="INTERNAL">Internal Team Only</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={meetNotes}
              onChange={(e) => setMeetNotes(e.target.value)}
              placeholder="Key points discussed..."
              className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={2}
                value={meetDecisions}
                onChange={(e) => setMeetDecisions(e.target.value)}
                placeholder="Agreed decisions (one per line)"
                className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
              <textarea
                rows={2}
                value={meetActions}
                onChange={(e) => setMeetActions(e.target.value)}
                placeholder="Client & team action items"
                className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMeetOpen(false)}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "save-meet"}
                className="h-8 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
              >
                Save Minutes
              </button>
            </div>
          </form>
        )}

        {discussions.length === 0 ? (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No meeting minutes recorded yet.
          </div>
        ) : (
          discussions.map((d) => (
            <div
              key={d.id}
              className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">{d.summary}</span>
                  <span className="text-[10px] font-mono text-zinc-500">{fmtDate(d.date)}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {d.visibility === "CLIENT_VISIBLE" ? "Portal Shared" : "Internal"}
                  </span>
                </div>
                {d.acknowledgedByName && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" /> Acknowledged by {d.acknowledgedByName}
                  </span>
                )}
              </div>
              <p className="text-zinc-700 dark:text-zinc-300 whitespace-pre-line">{d.discussionText}</p>
              {d.decisionsText && (
                <div className="p-3 rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
                  <strong className="text-emerald-700 dark:text-emerald-400">Agreed Decisions:</strong>{" "}
                  <span className="whitespace-pre-line">{d.decisionsText}</span>
                </div>
              )}
              {d.actionItemsText && (
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <strong>Action Items:</strong> <span className="whitespace-pre-line">{d.actionItemsText}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // ── 5. PAYMENT MILESTONES ───────────────────────────────────────────────────
  if (section === "milestones") {
    const milestones: any[] = project.paymentMilestones || [];

    const handleAddMilestone = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusyId("add-ms");
      try {
        const res = await fetch(apiUrl(`/api/projects/${project.id}/milestones`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: msTitle.trim(),
            amount: Number(msAmount),
            dueDate: msDueDate,
            notes: msNotes.trim() || undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to add milestone");
        showToast("Payment milestone added.", "success");
        setMsTitle("");
        setMsAmount("");
        setMsDueDate("");
        setMsNotes("");
        setMsOpen(false);
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to add milestone", "error");
      } finally {
        setBusyId(null);
      }
    };

    const handleGenerateInvoice = async (milestoneId: string) => {
      setBusyId(milestoneId);
      try {
        const res = await fetch(apiUrl(`/api/projects/${project.id}/milestones/${milestoneId}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "GENERATE_INVOICE", taxRate: 18 }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to generate invoice");
        showToast(`Invoice ${json.data?.invoice?.invoiceNumber || ""} created & synced to Finance.`, "success");
        await onRefresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Invoice generation failed", "error");
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Payment Milestones &amp; Invoicing ({milestones.length})</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Schedule payment milestones and convert any milestone into a GST tax invoice in one click.
            </p>
          </div>
          {canFinance && (
            <button
              type="button"
              onClick={() => setMsOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Milestone</span>
            </button>
          )}
        </div>

        {msOpen && (
          <form
            onSubmit={handleAddMilestone}
            className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                placeholder="Milestone title"
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
              <input
                type="number"
                required
                min={1}
                value={msAmount}
                onChange={(e) => setMsAmount(e.target.value)}
                placeholder="Base amount (₹ ex-GST)"
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono"
              />
              <input
                type="date"
                required
                value={msDueDate}
                onChange={(e) => setMsDueDate(e.target.value)}
                className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 dark:[color-scheme:dark]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMsOpen(false)}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "add-ms"}
                className="h-8 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
              >
                Save Milestone
              </button>
            </div>
          </form>
        )}

        {milestones.length === 0 ? (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No payment milestones added yet.
          </div>
        ) : (
          <div className="space-y-3">
            {milestones.map((m) => (
              <div
                key={m.id}
                className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">{m.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {m.status}
                    </span>
                  </div>
                  <div className="font-mono text-zinc-500">
                    {fmtInr(m.amount)} • Due {fmtDate(m.dueDate)}
                    {m.invoiceNumber ? ` • Linked: ${m.invoiceNumber}` : ""}
                  </div>
                </div>

                {canFinance && !m.invoiceNumber && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleGenerateInvoice(m.id)}
                    className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>{busyId === m.id ? "Creating..." : "Generate GST Invoice"}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── 6. PORTAL ACCESS & SIGN-OFF AUDIT LOG ───────────────────────────────────
  const tokens: any[] = project.portalTokens || [];
  const approvals: any[] = project.approvals || [];

  const handleGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("gen-token");
    try {
      const res = await fetch(apiUrl(`/api/clients/${project.clientId}/portal-token`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          label: tokenLabel.trim() || "Client Portal Link",
          expiresInDays: Math.max(1, Math.min(365, Number(tokenDays) || 60)),
          revokeExisting: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to generate link");
      showToast("Fresh Client Portal link generated (previous links revoked).", "success");
      await onRefresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to generate link", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    setBusyId(tokenId);
    try {
      const res = await fetch(
        apiUrl(`/api/clients/${project.clientId}/portal-token?tokenId=${encodeURIComponent(tokenId)}`),
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to revoke link");
      showToast("Portal link revoked immediately.", "success");
      await onRefresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Revocation failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const copyFullPortalUrl = async (tok: string) => {
    const fullUrl = `${window.location.origin}${BASE_PATH}/portal/${tok}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast("Full Client Portal URL copied to clipboard.", "success");
    } catch {
      showToast(fullUrl, "info");
    }
  };

  return (
    <div className="space-y-6">
      {/* Portal Link Manager */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Client Portal Access Links &amp; View Tracking</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Share a secure, revocable portal link with your client and verify when they last accessed it.
            </p>
          </div>
          <a
            href={apiUrl(`/api/projects/${project.id}/governance-pdf`)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Download Governance Dossier PDF</span>
          </a>
        </div>

        {canFinance && (
          <form onSubmit={handleGenerateToken} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              value={tokenLabel}
              onChange={(e) => setTokenLabel(e.target.value)}
              placeholder="Link label (e.g. Client CEO Access)"
              className="sm:col-span-2 h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
            />
            <input
              type="number"
              min={1}
              max={365}
              value={tokenDays}
              onChange={(e) => setTokenDays(e.target.value)}
              placeholder="Valid days"
              className="h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono"
            />
            <button
              type="submit"
              disabled={busyId === "gen-token"}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyId === "gen-token" ? "animate-spin" : ""}`} />
              <span>Rotate / Issue Link</span>
            </button>
          </form>
        )}

        <div className="space-y-2.5 text-xs">
          {tokens.length === 0 ? (
            <div className="p-6 text-center text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
              No portal links issued for this project yet.
            </div>
          ) : (
            tokens.map((t) => {
              const expired = new Date(t.expiresAt) < new Date();
              const active = t.isActive && !expired;
              return (
                <div
                  key={t.id}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                          active
                            ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500"
                        }`}
                      >
                        {active ? "ACTIVE" : expired ? "EXPIRED" : "REVOKED"}
                      </span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {t.label || "Client Portal Link"}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 flex flex-wrap items-center gap-2">
                      <span>Expires {fmtDate(t.expiresAt)}</span>
                      <span>•</span>
                      <span>
                        Views: <strong className="text-zinc-800 dark:text-zinc-200">{t.accessCount || 0}</strong>
                      </span>
                      {t.lastAccessedAt && (
                        <>
                          <span>•</span>
                          <span>Last viewed {new Date(t.lastAccessedAt).toLocaleString("en-IN")}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {active && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyFullPortalUrl(t.token)}
                        className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 font-medium inline-flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy URL</span>
                      </button>
                      <a
                        href={`${BASE_PATH}/portal/${t.token}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 font-medium inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </a>
                      {canFinance && (
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => handleRevokeToken(t.id)}
                          className="h-8 px-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 font-medium inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Immutable Digital Sign-Off Ledger */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Client Digital Sign-Off Audit Ledger ({approvals.length})
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Every client scope approval, stage sign-off, CR decision, and meeting acknowledgment recorded permanently.
          </p>
        </div>

        {approvals.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
            No client sign-offs recorded on this project yet.
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            {approvals.map((a) => (
              <div
                key={a.id}
                className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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
                  <div className="text-[11px] text-zinc-500">
                    {a.signerName} ({a.signerEmail}) • {new Date(a.createdAt).toLocaleString("en-IN")}
                  </div>
                  {a.notes && <div className="text-[11px] text-zinc-600 dark:text-zinc-300">Note: {a.notes}</div>}
                </div>
                <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                  Ref: {a.contentSha256?.slice(0, 12).toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
