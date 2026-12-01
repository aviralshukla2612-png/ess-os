"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl } from "@/lib/config";
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  Mail,
  Calendar,
  CheckCircle2,
  FileText,
  Pencil,
} from "lucide-react";
import { EditLeadModal } from "@/components/sales/EditLeadModal";

function parseActivityDetails(raw: string | null | undefined): {
  text: string;
  author?: string;
} {
  if (!raw) return { text: "" };
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return {
        text: parsed.text || parsed.notes || raw,
        author: parsed.author,
      };
    }
  } catch {
    // plain text fallback
  }
  return { text: raw };
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const leadId = params?.id || "";
  const { showToast } = useToast();

  const [lead, setLead] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "timeline" | "calls" | "notes">("overview");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [isFollowupSheetOpen, setIsFollowupSheetOpen] = useState(false);
  const [followupDate, setFollowupDate] = useState("");
  const [communicationType, setCommunicationType] = useState("CALL");
  const [followupNote, setFollowupNote] = useState("");
  const [savingFollowup, setSavingFollowup] = useState(false);

  const [isConvertConfirmOpen, setIsConvertConfirmOpen] = useState(false);
  const [converting, setConverting] = useState(false);

  const fetchLead = useCallback(async () => {
    if (!leadId) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/leads/${leadId}`));
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        const l = json.data;
        const mappedTimeline = (l.activities || []).map((a: any) => {
          const det = parseActivityDetails(a.detailsJson);
          return {
            id: a.id,
            type: a.action,
            text: det.text || a.action || "Activity",
            timestamp: a.createdAt ? new Date(a.createdAt).toLocaleString("en-IN") : "",
          };
        });

        const mappedFollowups = (l.followups || []).map((f: any) => ({
          id: f.id,
          date: f.scheduledAt ? new Date(f.scheduledAt).toLocaleString("en-IN") : "Pending",
          notes: f.notes || "Follow-up",
          completed: f.status === "COMPLETED",
          callerName: f.communicationType || "CALL",
          outcome: f.result || f.status,
          createdAt: f.createdAt ? new Date(f.createdAt).toLocaleString("en-IN") : "",
        }));

        const mappedNotes = (l.activities || [])
          .filter((a: any) =>
            ["NOTE_ADDED", "NOTE", "LEAD_NOTE"].includes(String(a.action || "").toUpperCase())
          )
          .map((a: any) => {
            const det = parseActivityDetails(a.detailsJson);
            return {
              id: a.id,
              content: det.text,
              authorName: det.author || "Sales Team",
              createdAt: a.createdAt ? new Date(a.createdAt).toLocaleString("en-IN") : "",
            };
          });

        const nextFollowup = (l.followups || []).find((f: any) => f.status !== "COMPLETED");

        setLead({
          ...l,
          id: l.id,
          leadNumber: l.leadNumber || "LEAD",
          leadPriority: l.priority || "MEDIUM",
          stage: l.status || "NEW",
          clientName: l.companyName || l.contactPerson || "Unnamed Prospect",
          contactPerson: l.contactPerson || "N/A",
          email: l.email || "",
          phone: l.mobile || "",
          leadValue: Number(l.estimatedBudget || l.expectedValue || 0),
          expectedRevenue: Number(l.expectedValue || l.estimatedBudget || 0),
          projectScope: l.interestedService || l.description || "General Inquiry",
          remarks: l.remarks || "",
          gstNo: l.gstNo || "",
          assignedSales: l.assignedSales || l.assignedSalesperson?.name || "Unassigned",
          nextFollowupDate: nextFollowup
            ? new Date(nextFollowup.scheduledAt).toLocaleString("en-IN")
            : "Not Scheduled",
          timeline: mappedTimeline,
          calls: mappedFollowups,
          notes: mappedNotes,
        });
      } else {
        setLead(null);
      }
    } catch {
      setLead(null);
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    fetchLead();
  }, [fetchLead]);

  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim() || !lead || savingNote) return;
    setSavingNote(true);
    try {
      const res = await fetch(apiUrl(`/api/leads/${lead.id}/notes`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: newNoteText.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save note");
      }
      showToast("Note persisted to lead activity log.", "success");
      setNewNoteText("");
      setIsNoteSheetOpen(false);
      fetchLead();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save note", "error");
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddFollowupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followupNote.trim() || !lead || savingFollowup) return;
    setSavingFollowup(true);
    try {
      const res = await fetch(apiUrl(`/api/leads/${lead.id}/followups`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledAt: followupDate ? new Date(followupDate).toISOString() : undefined,
          communicationType,
          notes: followupNote.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to schedule follow-up");
      }
      showToast("Follow-up scheduled and saved.", "success");
      setFollowupNote("");
      setFollowupDate("");
      setIsFollowupSheetOpen(false);
      fetchLead();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to schedule follow-up", "error");
    } finally {
      setSavingFollowup(false);
    }
  };

  const handleConvertLead = async () => {
    if (!lead || converting) return;
    setConverting(true);
    try {
      const res = await fetch(apiUrl(`/api/leads/${lead.id}/convert`), { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast(
          `Converted to Client "${json.data?.client?.companyName || lead.clientName}".`,
          "success"
        );
        fetchLead();
      } else {
        showToast(json.error || "Failed to convert lead", "error");
      }
    } catch {
      showToast("Network error converting lead", "error");
    } finally {
      setConverting(false);
    }
  };

  const updateLeadStage = async (id: string, newStage: string) => {
    setLead((prev: any) => (prev ? { ...prev, stage: newStage } : prev));
    try {
      const res = await fetch(apiUrl(`/api/leads/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: newStage }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        showToast(json.error || "Failed to update lead stage", "error");
        fetchLead();
      } else {
        showToast(`Lead moved to ${newStage}.`, "success");
      }
    } catch {
      showToast("Network error updating stage", "error");
      fetchLead();
    }
  };

  if (loading) return <div className="p-12 text-center text-zinc-400">Loading Lead...</div>;
  if (!lead) return <div className="p-12 text-center text-rose-400">Lead Not Found</div>;

  return (
    <div className="space-y-6 pb-16">
      <ConfirmModal
        isOpen={isConvertConfirmOpen}
        onClose={() => setIsConvertConfirmOpen(false)}
        onConfirm={() => {
          void handleConvertLead();
        }}
        title="Convert Lead to Client & Project"
        message={`Create a Client Account, initial Project, and secure Client Portal token for "${lead.clientName}"?`}
        confirmText={converting ? "Converting..." : "Convert Lead"}
      />

      <div className="flex items-center justify-between">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sales CRM &amp; Leads</span>
        </Link>
        <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
          {lead.leadNumber}
        </span>
      </div>

      {/* Hero Card */}
      <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-mono">
                {lead.leadPriority} PRIORITY
              </span>
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-mono uppercase">
                {lead.stage} STAGE
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              {lead.clientName}
            </h1>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-3">
              <span><strong>{lead.contactPerson}</strong></span>
              <span>•</span>
              <span>{lead.email || "No email"}</span>
              <span>•</span>
              <span>{lead.phone || "No phone"}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 touch-target border border-zinc-200 dark:border-zinc-700"
            >
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Edit Lead</span>
            </button>
            {lead.stage !== "WON" && !lead.convertedClientId ? (
              <button
                type="button"
                disabled={converting}
                onClick={() => setIsConvertConfirmOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 touch-target"
              >
                <span>{converting ? "Converting..." : "Convert to Client & Project"}</span>
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Converted</span>
              </span>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {lead.phone && (
            <>
              <a
                href={`tel:${lead.phone}`}
                className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 touch-target"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Call</span>
              </a>
              <a
                href={`https://wa.me/${String(lead.phone).replace(/[^0-9]/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 touch-target"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp</span>
              </a>
            </>
          )}
          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 touch-target"
            >
              <Mail className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Email</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setIsFollowupSheetOpen(true)}
            className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold flex items-center gap-1.5 touch-target"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-600" />
            <span>+ Schedule Follow-up</span>
          </button>

          <button
            type="button"
            onClick={() => setIsNoteSheetOpen(true)}
            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 touch-target"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>+ Add Note</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-1 overflow-x-auto">
        {[
          { id: "overview", label: "Overview & Scope" },
          { id: "timeline", label: `Activity Timeline (${lead.timeline?.length ?? 0})` },
          { id: "calls", label: `Follow-ups (${lead.calls?.length ?? 0})` },
          { id: "notes", label: `Internal Notes (${lead.notes?.length ?? 0})` },
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${
              activeTab === tab.id
                ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Project Scope &amp; Proposal Summary
            </h3>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-medium p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700">
              {lead.projectScope}
            </p>

            {lead.remarks && (
              <div className="space-y-1.5 pt-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Lead Remarks
                </h4>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-medium p-4 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/30 whitespace-pre-wrap">
                  {lead.remarks}
                </p>
              </div>
            )}

            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Pipeline Stage Transition
              </h4>
              <div className="flex flex-wrap gap-2">
                {["NEW", "CONTACTED", "REQUIREMENTS", "PROPOSAL", "NEGOTIATION", "WON", "LOST"].map(
                  (stg) => (
                    <button
                      type="button"
                      key={stg}
                      onClick={() => updateLeadStage(lead.id, stg)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all ${
                        lead.stage === stg
                          ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                      }`}
                    >
                      {stg}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-3 text-xs h-fit">
            <h3 className="font-bold text-zinc-900 dark:text-zinc-100">Financial Metrics</h3>
            <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400">Estimated Deal Value:</span>
              <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                ₹{Number(lead.leadValue || 0).toLocaleString("en-IN")}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800 text-emerald-600 dark:text-emerald-400">
              <span>Expected Value:</span>
              <strong className="font-mono">
                ₹{Number(lead.expectedRevenue || 0).toLocaleString("en-IN")}
              </strong>
            </div>
            {lead.gstNo && (
              <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                <span>GST Number:</span>
                <strong className="font-mono text-zinc-800 dark:text-zinc-200">{lead.gstNo}</strong>
              </div>
            )}
            <div className="flex justify-between py-1 text-zinc-700 dark:text-zinc-300">
              <span>Assigned Salesperson:</span>
              <strong>{lead.assignedSales}</strong>
            </div>
            <div className="flex justify-between py-1 text-amber-700 dark:text-amber-400 font-bold">
              <span>Next Follow-up:</span>
              <span>{lead.nextFollowupDate}</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Timeline */}
      {activeTab === "timeline" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Audit &amp; Activity Timeline
          </h3>
          {lead.timeline.length === 0 ? (
            <div className="p-8 text-center text-zinc-400 text-xs">No activity recorded yet.</div>
          ) : (
            <div className="space-y-3 text-xs">
              {lead.timeline.map((act: any) => (
                <div
                  key={act.id}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 flex items-start gap-3"
                >
                  <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-bold text-zinc-900 dark:text-zinc-100">{act.text}</div>
                    <div className="text-[10px] font-mono text-zinc-400">{act.timestamp}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Follow-ups */}
      {activeTab === "calls" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Follow-ups &amp; Call Log
            </h3>
            <button
              type="button"
              onClick={() => setIsFollowupSheetOpen(true)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              + Schedule Follow-up
            </button>
          </div>
          {lead.calls.length === 0 ? (
            <div className="p-8 text-center text-zinc-400 text-xs">
              No calls or follow-ups scheduled yet.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {lead.calls.map((call: any) => (
                <div
                  key={call.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1"
                >
                  <div className="flex items-center justify-between font-bold text-zinc-900 dark:text-zinc-100">
                    <span>Type: {call.callerName}</span>
                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      {call.outcome}
                    </span>
                  </div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{call.notes}</p>
                  <div className="text-[10px] font-mono text-zinc-400">
                    Scheduled: {call.date}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Notes */}
      {activeTab === "notes" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Internal Deal Notes
            </h3>
            <button
              type="button"
              onClick={() => setIsNoteSheetOpen(true)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              + Add Note
            </button>
          </div>
          {lead.notes.length === 0 ? (
            <div className="p-8 text-center text-zinc-400 text-xs">No internal notes yet.</div>
          ) : (
            <div className="space-y-3 text-xs">
              {lead.notes.map((n: any) => (
                <div
                  key={n.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1"
                >
                  <div className="font-bold text-zinc-900 dark:text-zinc-100">{n.authorName}</div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {n.content}
                  </p>
                  <div className="text-[10px] font-mono text-zinc-400">{n.createdAt}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Note Bottom Sheet */}
      <BottomSheet
        isOpen={isNoteSheetOpen}
        onClose={() => setIsNoteSheetOpen(false)}
        title="Add Deal Note"
        subtitle="Persisted directly to the lead activity log."
      >
        <form onSubmit={handleAddNoteSubmit} className="space-y-4 text-xs">
          <textarea
            required
            rows={4}
            value={newNoteText}
            onChange={(e) => setNewNoteText(e.target.value)}
            placeholder="Type notes regarding deal terms or client feedback..."
            className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-xs touch-target"
          >
            {savingNote ? "Saving Note..." : "Save Deal Note"}
          </button>
        </form>
      </BottomSheet>

      {/* Schedule Follow-up Bottom Sheet */}
      <BottomSheet
        isOpen={isFollowupSheetOpen}
        onClose={() => setIsFollowupSheetOpen(false)}
        title="Schedule Follow-up Call / Meeting"
        subtitle="Persists to the Sales Follow-ups Queue."
      >
        <form onSubmit={handleAddFollowupSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Follow-up Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={followupDate}
                onChange={(e) => setFollowupDate(e.target.value)}
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 outline-none"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Channel
              </label>
              <select
                value={communicationType}
                onChange={(e) => setCommunicationType(e.target.value)}
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 outline-none"
              >
                <option value="CALL">Phone Call</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="MEETING">Meeting</option>
                <option value="DEMO">Product Demo</option>
                <option value="EMAIL">Email</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
              Call Purpose / Agenda
            </label>
            <textarea
              required
              rows={3}
              value={followupNote}
              onChange={(e) => setFollowupNote(e.target.value)}
              placeholder="e.g. Discuss proposal commercial milestones..."
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingFollowup}
            className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-xs touch-target mt-2"
          >
            {savingFollowup ? "Scheduling..." : "Schedule & Save Follow-up"}
          </button>
        </form>
      </BottomSheet>

      <EditLeadModal
        isOpen={isEditOpen}
        lead={lead}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          showToast(`Lead "${updated.clientName}" updated.`, "success");
          fetchLead();
        }}
      />
    </div>
  );
}
