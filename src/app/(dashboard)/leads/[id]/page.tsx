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
  MessageCircle,
  Mail,
  Calendar,
  CheckCircle2,
  FileText,
  Pencil,
  Download,
  Send,
  Plus,
  Trash2,
  ArrowUpRight,
  ChevronDown,
  Check,
  UserCheck,
} from "lucide-react";
import { EditLeadModal } from "@/components/sales/EditLeadModal";
import {
  STAGE_LIST,
  STAGE_META,
  SOURCE_LABELS,
  COMM_TYPES,
  SalesRepOption,
  formatINR,
  getPriorityBadgeClass,
  buildWhatsAppUrl,
  getWhatsAppTemplates,
  getDefaultNextFollowupLocal,
} from "@/lib/salesHelpers";
import {
  LostReasonModal,
  ConversionSuccessSheet,
  ConversionResultData,
  CompleteFollowupModal,
  FollowupModalTarget,
} from "@/components/sales/SalesModals";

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

interface QuoteLineDraft {
  id: string;
  description: string;
  qty: number;
  rate: number;
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const leadId = params?.id || "";
  const { showToast } = useToast();

  const [lead, setLead] = useState<any>(null);
  const [salesReps, setSalesReps] = useState<SalesRepOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "quotes" | "calls" | "timeline" | "notes"
  >("overview");

  // Modals & sheets
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [isFollowupSheetOpen, setIsFollowupSheetOpen] = useState(false);
  const [followupDate, setFollowupDate] = useState(() => getDefaultNextFollowupLocal(1));
  const [communicationType, setCommunicationType] = useState("CALL");
  const [followupNote, setFollowupNote] = useState("");
  const [savingFollowup, setSavingFollowup] = useState(false);

  const [completeTarget, setCompleteTarget] = useState<FollowupModalTarget | null>(null);
  const [isLostModalOpen, setIsLostModalOpen] = useState(false);
  const [savingLost, setSavingLost] = useState(false);

  const [isConvertConfirmOpen, setIsConvertConfirmOpen] = useState(false);
  const [converting, setConverting] = useState(false);
  const [conversionResult, setConversionResult] = useState<ConversionResultData | null>(null);

  const [waMenuOpen, setWaMenuOpen] = useState(false);
  const [reassigning, setReassigning] = useState(false);

  // Create Quote Sheet state
  const [isQuoteSheetOpen, setIsQuoteSheetOpen] = useState(false);
  const [quoteTitle, setQuoteTitle] = useState("");
  const [quoteTaxRate, setQuoteTaxRate] = useState(18);
  const [quoteNotes, setQuoteNotes] = useState("");
  const [quoteItems, setQuoteItems] = useState<QuoteLineDraft[]>([
    { id: "1", description: "Core Scope Delivery", qty: 1, rate: 100000 },
  ]);
  const [creatingQuote, setCreatingQuote] = useState(false);

  const fetchLead = useCallback(async () => {
    if (!leadId) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/leads/${leadId}`), { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        const l = json.data;
        const mappedTimeline = (l.activities || []).map((a: any) => {
          const det = parseActivityDetails(a.detailsJson);
          return {
            id: a.id,
            type: a.action,
            text: det.text || a.action || "Activity",
            author: det.author || "",
            timestamp: a.createdAt ? new Date(a.createdAt).toLocaleString("en-IN") : "",
          };
        });

        const mappedFollowups = (l.followups || []).map((f: any) => ({
          id: f.id,
          scheduledAtIso: f.scheduledAt,
          date: f.scheduledAt ? new Date(f.scheduledAt).toLocaleString("en-IN") : "Pending",
          notes: f.notes || "Follow-up",
          completed: f.status === "COMPLETED",
          rawStatus: f.status,
          communicationType: f.communicationType || "CALL",
          outcome: f.result || "",
          nextAction: f.nextAction || "",
          salespersonName: f.salesperson?.name || "Sales",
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

        setSalesReps(Array.isArray(l.salesReps) ? l.salesReps : []);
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
          whatsapp: l.whatsapp || "",
          source: l.source || "WEBSITE",
          leadValue: Number(l.estimatedBudget || l.expectedValue || 0),
          expectedRevenue: Number(l.expectedValue || l.estimatedBudget || 0),
          projectScope: l.interestedService || l.description || "General Inquiry",
          remarks: l.remarks || "",
          lostReason: l.lostReason || null,
          convertedClientId: l.convertedClientId || null,
          gstNo: l.gstNo || "",
          assignedSalespersonId: l.assignedSalespersonId || null,
          assignedSales: l.assignedSales || l.assignedSalesperson?.name || "Unassigned",
          nextFollowupDate: nextFollowup
            ? new Date(nextFollowup.scheduledAt).toLocaleString("en-IN")
            : "Not Scheduled",
          quotes: Array.isArray(l.quotes) ? l.quotes : [],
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

  const openCreateQuoteSheet = () => {
    if (!lead) return;
    setQuoteTitle(`${lead.clientName} — Commercial Proposal`);
    setQuoteTaxRate(18);
    setQuoteNotes("");
    setQuoteItems([
      {
        id: "1",
        description: lead.projectScope || "Implementation & Delivery",
        qty: 1,
        rate: Number(lead.leadValue) > 0 ? Number(lead.leadValue) : 100000,
      },
    ]);
    setIsQuoteSheetOpen(true);
  };

  const handleCreateQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || creatingQuote) return;
    setCreatingQuote(true);
    try {
      const res = await fetch(apiUrl("/api/quotes"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          clientId: lead.convertedClientId || undefined,
          clientName: lead.clientName,
          title: quoteTitle.trim(),
          taxRate: Number(quoteTaxRate) || 0,
          notes: quoteNotes.trim() || undefined,
          items: quoteItems.map((i) => ({
            description: i.description.trim() || "Deliverable",
            qty: Number(i.qty) || 1,
            rate: Number(i.rate) || 0,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create proposal");
      }
      showToast(`Proposal ${json.data?.quoteNumber || ""} created and linked to lead.`, "success");
      setIsQuoteSheetOpen(false);
      setActiveTab("quotes");
      fetchLead();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to create proposal", "error");
    } finally {
      setCreatingQuote(false);
    }
  };

  const handleUpdateQuoteStatus = async (quoteId: string, quoteNumber: string, status: string) => {
    try {
      const res = await fetch(apiUrl(`/api/quotes/${quoteId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update quote");
      }
      showToast(
        status === "SENT"
          ? `${quoteNumber} marked SENT (pipeline synced).`
          : `${quoteNumber} marked ${status} (expected value synced).`,
        "success"
      );
      fetchLead();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update quote", "error");
    }
  };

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
      showToast("Follow-up scheduled.", "success");
      setFollowupNote("");
      setFollowupDate(getDefaultNextFollowupLocal(1));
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
      if (res.ok && json.success && json.data) {
        setConversionResult({
          alreadyConverted: json.alreadyConverted,
          client: json.data.client,
          project: json.data.project,
          portalToken: json.data.portalToken,
        });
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

  const updateLeadStage = async (newStage: string, lostReason?: string) => {
    if (!lead) return;
    setLead((prev: any) =>
      prev
        ? {
            ...prev,
            stage: newStage,
            lostReason: newStage === "LOST" ? lostReason || prev.lostReason : null,
          }
        : prev
    );
    try {
      const payload: Record<string, unknown> = { stage: newStage };
      if (newStage === "LOST" && lostReason) payload.lostReason = lostReason;
      if (newStage !== "LOST") payload.lostReason = null;

      const res = await fetch(apiUrl(`/api/leads/${lead.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        showToast(json.error || "Failed to update lead stage", "error");
        fetchLead();
      } else {
        showToast(`Lead moved to ${STAGE_META[newStage]?.label || newStage}.`, "success");
        fetchLead();
      }
    } catch {
      showToast("Network error updating stage", "error");
      fetchLead();
    }
  };

  const handleReassign = async (newRepId: string) => {
    if (!lead || !newRepId || reassigning) return;
    setReassigning(true);
    try {
      const res = await fetch(apiUrl(`/api/leads/${lead.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedSalespersonId: newRepId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to reassign lead");
      }
      showToast(`Lead reassigned to ${json.data?.assignedSales || "new rep"}.`, "success");
      fetchLead();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to reassign lead", "error");
    } finally {
      setReassigning(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 pb-16">
        <div className="h-36 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
        <div className="h-72 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="p-12 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">Lead not found or inaccessible.</p>
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Lead Pipeline
        </Link>
      </div>
    );
  }

  const stageMeta = STAGE_META[lead.stage] || STAGE_META.NEW;
  const waTemplates = getWhatsAppTemplates({
    contactPerson: lead.contactPerson,
    clientName: lead.clientName,
    projectScope: lead.projectScope,
  });
  const waPhone = lead.whatsapp || lead.phone;

  const quoteSubtotal = quoteItems.reduce((sum, i) => sum + (Number(i.qty) || 0) * (Number(i.rate) || 0), 0);
  const quoteTax = (quoteSubtotal * (Number(quoteTaxRate) || 0)) / 100;
  const quoteGrandTotal = quoteSubtotal + quoteTax;

  return (
    <div className="space-y-6 pb-16">
      {/* Breadcrumb & Lead Code */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lead Pipeline</span>
        </Link>
        <div className="flex items-center gap-2">
          {lead.source && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              {SOURCE_LABELS[lead.source] || lead.source}
            </span>
          )}
          <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
            {lead.leadNumber}
          </span>
        </div>
      </div>

      {/* Hero Header Card */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${getPriorityBadgeClass(
                  lead.leadPriority
                )}`}
              >
                {lead.leadPriority} PRIORITY
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${stageMeta.badgeClass}`}
              >
                {stageMeta.label} ({stageMeta.weightPct}%)
              </span>
              {lead.stage === "LOST" && lead.lostReason && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                  Reason: {lead.lostReason}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
              {lead.clientName}
            </h1>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-2.5">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                {lead.contactPerson}
              </span>
              <span>·</span>
              <span>{lead.email || "No email"}</span>
              <span>·</span>
              <span className="font-mono">{lead.phone || "No phone"}</span>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5 text-zinc-500" />
              <span>Edit Lead</span>
            </button>

            <button
              type="button"
              onClick={openCreateQuoteSheet}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Create Quote</span>
            </button>

            {lead.convertedClientId ? (
              <Link
                href={`/clients/${lead.convertedClientId}`}
                className="px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Converted · Open Client</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            ) : lead.stage !== "LOST" ? (
              <button
                type="button"
                disabled={converting}
                onClick={() => setIsConvertConfirmOpen(true)}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 disabled:opacity-50 font-semibold text-xs transition-colors inline-flex items-center gap-1.5"
              >
                <span>{converting ? "Converting..." : "Convert to Client & Project"}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Quick Outreach Strip */}
        <div className="flex flex-wrap items-center gap-2">
          {lead.phone && (
            <a
              href={`tel:${lead.phone}`}
              className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Call</span>
            </a>
          )}

          {waPhone && buildWhatsAppUrl(waPhone) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setWaMenuOpen((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp</span>
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </button>

              {waMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setWaMenuOpen(false)}
                  />
                  <div className="absolute left-0 mt-1.5 w-60 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-md z-30 py-1">
                    <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                      Quick Templates
                    </div>
                    {waTemplates.map((tpl) => {
                      const href = buildWhatsAppUrl(waPhone, tpl.text);
                      if (!href) return null;
                      return (
                        <a
                          key={tpl.id}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setWaMenuOpen(false)}
                          className="block px-3 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 transition-colors"
                        >
                          <div className="font-semibold">{tpl.label}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {tpl.text}
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Email</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setIsFollowupSheetOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100/80 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Schedule Follow-up</span>
          </button>

          <button
            type="button"
            onClick={() => setIsNoteSheetOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-zinc-500" />
            <span>Add Note</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2 overflow-x-auto">
        {[
          { id: "overview", label: "Overview & Stage" },
          { id: "quotes", label: `Proposals & Quotes (${lead.quotes?.length ?? 0})` },
          { id: "calls", label: `Follow-ups (${lead.calls?.length ?? 0})` },
          { id: "timeline", label: `Activity (${lead.timeline?.length ?? 0})` },
          { id: "notes", label: `Notes (${lead.notes?.length ?? 0})` },
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-lg font-semibold text-xs whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                : "bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                Project Scope &amp; Requirement
              </h3>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                {lead.projectScope}
              </p>
            </div>

            {lead.remarks && (
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Lead Remarks
                </h4>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 whitespace-pre-wrap">
                  {lead.remarks}
                </p>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Pipeline Stage Progression
              </h4>
              <div className="flex flex-wrap gap-2">
                {STAGE_LIST.map((stg) => (
                  <button
                    type="button"
                    key={stg.id}
                    onClick={() => {
                      if (stg.id === lead.stage) return;
                      if (stg.id === "LOST") {
                        setIsLostModalOpen(true);
                      } else {
                        updateLeadStage(stg.id);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      lead.stage === stg.id
                        ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100"
                        : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
                    }`}
                  >
                    {stg.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs h-fit">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Deal Financials &amp; Ownership
            </h3>
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Estimated Value</span>
              <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">
                {formatINR(lead.leadValue)}
              </strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Expected Revenue</span>
              <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatINR(lead.expectedRevenue)}
              </strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Weighted Value ({stageMeta.weightPct}%)</span>
              <strong className="tabular-nums text-zinc-700 dark:text-zinc-300">
                {formatINR(Math.round((Number(lead.expectedRevenue || lead.leadValue || 0) * stageMeta.weightPct) / 100))}
              </strong>
            </div>
            {lead.gstNo && (
              <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                <span className="text-zinc-500">GST Number</span>
                <strong className="font-mono text-zinc-800 dark:text-zinc-200">{lead.gstNo}</strong>
              </div>
            )}
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Next Follow-up</span>
              <strong className="text-zinc-900 dark:text-zinc-100 text-right">
                {lead.nextFollowupDate}
              </strong>
            </div>

            {salesReps.length > 0 ? (
              <div className="pt-1 space-y-1.5">
                <label className="text-[11px] font-semibold text-zinc-500 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5" />
                  Assigned Salesperson
                </label>
                <select
                  disabled={reassigning}
                  value={lead.assignedSalespersonId || ""}
                  onChange={(e) => handleReassign(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
                >
                  <option value="">Unassigned</option>
                  {salesReps.map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex justify-between py-1.5">
                <span className="text-zinc-500">Assigned Rep</span>
                <strong className="text-zinc-900 dark:text-zinc-100">{lead.assignedSales}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Proposals & Quotes (Closed-Loop) */}
      {activeTab === "quotes" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Linked Proposals &amp; Quotes
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Marking a quote Sent auto-advances early leads to Proposal; Accepted syncs expected value.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateQuoteSheet}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Quote</span>
            </button>
          </div>

          {!lead.quotes || lead.quotes.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                No proposals linked to this lead yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Build an itemized GST proposal directly from this lead record.
              </p>
              <button
                type="button"
                onClick={openCreateQuoteSheet}
                className="mt-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Proposal
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {lead.quotes.map((q: any) => (
                <div
                  key={q.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                        {q.quoteNumber}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          q.status === "ACCEPTED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                            : q.status === "REJECTED"
                            ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                            : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
                        }`}
                      >
                        {q.status}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {q.title}
                    </div>
                    <div className="text-xs text-zinc-500 tabular-nums">
                      Subtotal {formatINR(q.subtotal)} · GST ({q.taxRate}%) {formatINR(q.taxAmount)} ·
                      Valid until{" "}
                      {q.validUntil ? new Date(q.validUntil).toLocaleDateString("en-IN") : "30 days"}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 mr-2">
                      {formatINR(q.grandTotal)}
                    </span>
                    <a
                      href={apiUrl(`/api/quotes/${q.id}/pdf`)}
                      download={`${q.quoteNumber}.pdf`}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </a>
                    {q.status === "DRAFT" && (
                      <button
                        type="button"
                        onClick={() => handleUpdateQuoteStatus(q.id, q.quoteNumber, "SENT")}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Mark Sent
                      </button>
                    )}
                    {q.status === "SENT" && (
                      <button
                        type="button"
                        onClick={() => handleUpdateQuoteStatus(q.id, q.quoteNumber, "ACCEPTED")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Accepted
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Follow-ups */}
      {activeTab === "calls" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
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
                  className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {call.communicationType}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          call.completed
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                            : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                        }`}
                      >
                        {call.completed ? call.outcome || "COMPLETED" : "PENDING"}
                      </span>
                      <span className="text-[11px] text-zinc-400">{call.date}</span>
                    </div>
                    <p className="text-zinc-700 dark:text-zinc-300">{call.notes}</p>
                    {call.nextAction && (
                      <p className="text-[11px] text-zinc-500">Next action: {call.nextAction}</p>
                    )}
                  </div>

                  {!call.completed && (
                    <button
                      type="button"
                      onClick={() =>
                        setCompleteTarget({
                          id: call.id,
                          leadId: lead.id,
                          clientName: lead.clientName,
                          contactPerson: lead.contactPerson,
                          communicationType: call.communicationType,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Log Outcome
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Timeline */}
      {activeTab === "timeline" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Audit &amp; Activity Timeline
          </h3>
          {lead.timeline.length === 0 ? (
            <div className="p-8 text-center text-zinc-400 text-xs">No activity recorded yet.</div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {lead.timeline.map((act: any) => (
                <div
                  key={act.id}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-start gap-3"
                >
                  <div className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{act.text}</div>
                    <div className="text-[11px] text-zinc-400">
                      {act.author ? `${act.author} · ` : ""}
                      {act.timestamp}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Notes */}
      {activeTab === "notes" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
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
                  className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1"
                >
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{n.authorName}</div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {n.content}
                  </p>
                  <div className="text-[11px] text-zinc-400">{n.createdAt}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Quote Sheet */}
      <BottomSheet
        isOpen={isQuoteSheetOpen}
        onClose={() => setIsQuoteSheetOpen(false)}
        title="Create Commercial Proposal"
        subtitle={`Linked directly to ${lead.leadNumber} (${lead.clientName}).`}
      >
        <form onSubmit={handleCreateQuoteSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Proposal Title *
            </label>
            <input
              type="text"
              required
              value={quoteTitle}
              onChange={(e) => setQuoteTitle(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                Deliverable Line Items
              </label>
              <button
                type="button"
                onClick={() =>
                  setQuoteItems((prev) => [
                    ...prev,
                    { id: String(Date.now()), description: "", qty: 1, rate: 25000 },
                  ])
                }
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
              >
                + Add Line
              </button>
            </div>

            {quoteItems.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  required
                  placeholder="Deliverable description"
                  value={item.description}
                  onChange={(e) =>
                    setQuoteItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, description: e.target.value } : row
                      )
                    )
                  }
                  className="col-span-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-zinc-900 dark:text-zinc-100 outline-none"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={item.qty}
                  onChange={(e) =>
                    setQuoteItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, qty: Number(e.target.value) || 1 } : row
                      )
                    )
                  }
                  className="col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-2 text-zinc-900 dark:text-zinc-100 outline-none tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={item.rate}
                  onChange={(e) =>
                    setQuoteItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, rate: Number(e.target.value) || 0 } : row
                      )
                    )
                  }
                  className="col-span-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-2 text-zinc-900 dark:text-zinc-100 outline-none tabular-nums"
                />
                <button
                  type="button"
                  disabled={quoteItems.length <= 1}
                  onClick={() =>
                    setQuoteItems((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="col-span-1 p-1.5 text-zinc-400 hover:text-rose-600 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                GST / Tax Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={quoteTaxRate}
                onChange={(e) => setQuoteTaxRate(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none tabular-nums"
              />
            </div>
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-right tabular-nums">
              <div className="text-[11px] text-zinc-500">Grand Total (incl. GST)</div>
              <div className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {formatINR(quoteGrandTotal)}
              </div>
              <div className="text-[10px] text-zinc-400">
                Sub {formatINR(quoteSubtotal)} + Tax {formatINR(quoteTax)}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Commercial Terms / Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={quoteNotes}
              onChange={(e) => setQuoteNotes(e.target.value)}
              placeholder="e.g. 40% advance, 30% beta sign-off, 30% go-live"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-zinc-900 dark:text-zinc-100 outline-none resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={creatingQuote}
            className="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold disabled:opacity-50"
          >
            {creatingQuote ? "Creating Proposal..." : "Save Proposal Draft"}
          </button>
        </form>
      </BottomSheet>

      {/* Add Note Sheet */}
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
            className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-semibold"
          >
            {savingNote ? "Saving Note..." : "Save Deal Note"}
          </button>
        </form>
      </BottomSheet>

      {/* Schedule Follow-up Sheet */}
      <BottomSheet
        isOpen={isFollowupSheetOpen}
        onClose={() => setIsFollowupSheetOpen(false)}
        title="Schedule Follow-up"
        subtitle="Adds to your Follow-ups Queue and sets the lead's next touchpoint."
      >
        <form onSubmit={handleAddFollowupSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Follow-up Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={followupDate}
                onChange={(e) => setFollowupDate(e.target.value)}
                className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Channel
              </label>
              <select
                value={communicationType}
                onChange={(e) => setCommunicationType(e.target.value)}
                className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              >
                {COMM_TYPES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
              Purpose / Agenda *
            </label>
            <textarea
              required
              rows={3}
              value={followupNote}
              onChange={(e) => setFollowupNote(e.target.value)}
              placeholder="e.g. Review commercial quote and confirm kickoff timeline..."
              className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={savingFollowup}
            className="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-semibold"
          >
            {savingFollowup ? "Scheduling..." : "Schedule & Save Follow-up"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmModal
        isOpen={isConvertConfirmOpen}
        onClose={() => setIsConvertConfirmOpen(false)}
        onConfirm={() => {
          void handleConvertLead();
        }}
        title="Convert Lead to Client & Project"
        message={`Create a Client account, initial Project workspace, link quotes, and generate a 90-day Client Portal link for "${lead.clientName}"?`}
        confirmText={converting ? "Converting..." : "Convert Now"}
      />

      <LostReasonModal
        isOpen={isLostModalOpen}
        leadName={lead.clientName}
        isSubmitting={savingLost}
        onClose={() => setIsLostModalOpen(false)}
        onConfirm={async (reason) => {
          setSavingLost(true);
          try {
            await updateLeadStage("LOST", reason);
            setIsLostModalOpen(false);
          } finally {
            setSavingLost(false);
          }
        }}
      />

      <ConversionSuccessSheet
        result={conversionResult}
        onClose={() => setConversionResult(null)}
      />

      <CompleteFollowupModal
        target={completeTarget}
        onClose={() => setCompleteTarget(null)}
        onCompleted={() => {
          showToast("Follow-up logged.", "success");
          fetchLead();
        }}
      />

      <EditLeadModal
        isOpen={isEditOpen}
        lead={lead}
        salesReps={salesReps}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          showToast(`Lead "${updated.clientName}" updated.`, "success");
          fetchLead();
        }}
      />
    </div>
  );
}
