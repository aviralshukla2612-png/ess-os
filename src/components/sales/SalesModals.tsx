"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  CalendarClock,
  ArrowRight,
  UserPlus,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { apiUrl, BASE_PATH } from "@/lib/config";
import {
  LEAD_SOURCES,
  SOURCE_LABELS,
  LOST_REASONS,
  FOLLOWUP_OUTCOMES,
  COMM_TYPES,
  SalesRepOption,
  getDefaultNextFollowupLocal,
} from "@/lib/salesHelpers";

/* -------------------------------------------------------------------------- */
/* 1. Lost Reason Modal                                                       */
/* -------------------------------------------------------------------------- */
export function LostReasonModal({
  isOpen,
  leadName,
  onClose,
  onConfirm,
  isSubmitting = false,
}: {
  isOpen: boolean;
  leadName: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  isSubmitting?: boolean;
}) {
  const [selectedReason, setSelectedReason] = useState<string>(LOST_REASONS[0]);
  const [customNote, setCustomNote] = useState("");

  useEffect(() => {
    if (isOpen) {
      setSelectedReason(LOST_REASONS[0]);
      setCustomNote("");
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = customNote.trim()
      ? `${selectedReason} — ${customNote.trim()}`
      : selectedReason;
    await onConfirm(finalReason);
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Mark Deal as Lost"
      subtitle={`Record why "${leadName}" did not close to improve future win rates.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
            Primary Loss Reason *
          </label>
          <div className="grid grid-cols-2 gap-2">
            {LOST_REASONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(reason)}
                  className={`px-3 py-2.5 rounded-lg border text-left font-medium transition-colors ${
                    active
                      ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                      : "bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
            Additional Context (Optional)
          </label>
          <textarea
            rows={2}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="e.g. Budget capped at ₹1.5L, asked to reconnect in Q3..."
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50"
          >
            {isSubmitting ? "Saving..." : "Confirm Deal Lost"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Conversion Success Sheet                                                */
/* -------------------------------------------------------------------------- */
export interface ConversionResultData {
  alreadyConverted?: boolean;
  client: { id: string; clientNumber?: string; companyName: string } | null;
  project: { id: string; projectNumber?: string; name: string } | null;
  portalToken: string | null;
}

export function ConversionSuccessSheet({
  result,
  onClose,
}: {
  result: ConversionResultData | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!result) return null;

  const portalUrl =
    result.portalToken && typeof window !== "undefined"
      ? `${window.location.origin}${BASE_PATH}/portal/${result.portalToken}`
      : result.portalToken
      ? `${BASE_PATH}/portal/${result.portalToken}`
      : null;

  const handleCopy = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <BottomSheet
      isOpen={!!result}
      onClose={onClose}
      title={result.alreadyConverted ? "Lead Already Converted" : "Deal Converted Successfully"}
      subtitle="Client record, initial project workspace, linked quotes, and client portal are ready."
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-3 p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">
              {result.client?.companyName || "Client Account Created"}
            </p>
            <div className="flex flex-wrap gap-2 text-[11px] text-emerald-800 dark:text-emerald-300">
              {result.client?.clientNumber && (
                <span className="font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800">
                  {result.client.clientNumber}
                </span>
              )}
              {result.project?.projectNumber && (
                <span className="font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800">
                  {result.project.projectNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        {result.project && (
          <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Created Project
            </span>
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {result.project.name}
            </p>
          </div>
        )}

        {portalUrl && (
          <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                90-Day Client Portal Link
              </span>
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
              >
                <span>Open</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={portalUrl}
                className="flex-1 font-mono text-[11px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2.5 py-2 text-zinc-700 dark:text-zinc-300"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          {result.project && (
            <Link
              href={`/projects/${result.project.id}`}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              View Project
            </Link>
          )}
          {result.client && (
            <Link
              href={`/clients/${result.client.id}`}
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold inline-flex items-center gap-1.5"
            >
              <span>Open Client 360°</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Complete Follow-up Outcome + Next Step Modal                            */
/* -------------------------------------------------------------------------- */
export interface FollowupModalTarget {
  id: string;
  leadId: string;
  clientName: string;
  contactPerson?: string;
  communicationType?: string;
}

export function CompleteFollowupModal({
  target,
  onClose,
  onCompleted,
}: {
  target: FollowupModalTarget | null;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const [outcome, setOutcome] = useState<string>(FOLLOWUP_OUTCOMES[0]);
  const [nextAction, setNextAction] = useState("");
  const [scheduleNext, setScheduleNext] = useState(true);
  const [nextDate, setNextDate] = useState(() => getDefaultNextFollowupLocal(1));
  const [nextChannel, setNextChannel] = useState<string>("CALL");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (target) {
      setOutcome(FOLLOWUP_OUTCOMES[0]);
      setNextAction("");
      setScheduleNext(true);
      setNextDate(getDefaultNextFollowupLocal(1));
      setNextChannel("CALL");
      setError("");
    }
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setError("");
    try {
      const payload: Record<string, unknown> = {
        id: target.id,
        status: "COMPLETED",
        result: outcome,
        nextAction: nextAction.trim() || undefined,
      };
      if (scheduleNext && nextDate) {
        payload.nextFollowupAt = new Date(nextDate).toISOString();
        payload.nextCommunicationType = nextChannel;
        payload.nextNotes = nextAction.trim() || `Follow-up after: ${outcome}`;
      }
      const res = await fetch(apiUrl("/api/sales/followups"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to complete follow-up");
        return;
      }
      onCompleted();
      onClose();
    } catch {
      setError("Network error while saving follow-up outcome");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BottomSheet
      isOpen={!!target}
      onClose={onClose}
      title="Log Follow-up Outcome"
      subtitle={`${target.clientName}${target.contactPerson ? ` · ${target.contactPerson}` : ""}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
            Call / Interaction Outcome *
          </label>
          <div className="grid grid-cols-2 gap-2">
            {FOLLOWUP_OUTCOMES.map((opt) => {
              const active = outcome === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setOutcome(opt);
                    if (opt === "Not Interested") setScheduleNext(false);
                  }}
                  className={`px-3 py-2 rounded-lg border text-left font-medium transition-colors ${
                    active
                      ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                      : "bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
            Discussion Summary / Next Step
          </label>
          <textarea
            rows={2}
            value={nextAction}
            onChange={(e) => setNextAction(e.target.value)}
            placeholder="e.g. Client asked for revised 2-phase timeline and GST quote..."
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
          />
        </div>

        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={scheduleNext}
              onChange={(e) => setScheduleNext(e.target.checked)}
              className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-blue-600"
            />
            <span className="font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Schedule Next Follow-up Automatically
            </span>
          </label>

          {scheduleNext && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Next Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required={scheduleNext}
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Channel
                </label>
                <select
                  value={nextChannel}
                  onChange={(e) => setNextChannel(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
                >
                  {COMM_TYPES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold disabled:opacity-50"
          >
            {isSaving ? "Saving..." : scheduleNext ? "Complete & Schedule Next" : "Mark Completed"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Create Lead Sheet (with Live Duplicate Check & Manager Assignment)      */
/* -------------------------------------------------------------------------- */
export function CreateLeadSheet({
  isOpen,
  onClose,
  onCreated,
  salesReps = [],
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (created: any) => void;
  salesReps?: SalesRepOption[];
}) {
  const [clientName, setClientName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState<string>("WEBSITE");
  const [leadPriority, setLeadPriority] = useState<string>("HIGH");
  const [leadValue, setLeadValue] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [projectScope, setProjectScope] = useState("");
  const [remarks, setRemarks] = useState("");
  const [nextFollowupAt, setNextFollowupAt] = useState("");
  const [assignedSalespersonId, setAssignedSalespersonId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [duplicateLead, setDuplicateLead] = useState<{
    id: string;
    leadNumber: string;
    clientName: string;
    stage: string;
  } | null>(null);

  const resetForm = () => {
    setClientName("");
    setContactPerson("");
    setPhone("");
    setWhatsapp("");
    setEmail("");
    setSource("WEBSITE");
    setLeadPriority("HIGH");
    setLeadValue("");
    setGstNo("");
    setProjectScope("");
    setRemarks("");
    setNextFollowupAt("");
    setAssignedSalespersonId("");
    setErrorMsg("");
    setDuplicateLead(null);
  };

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg("");
      setDuplicateLead(null);
    }
  }, [isOpen]);

  const submitLead = async (allowDuplicate: boolean) => {
    if (isSubmitting) return;
    setErrorMsg("");

    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setErrorMsg("Enter a valid phone number with 10 to 15 digits.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/leads"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: clientName.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim() || undefined,
          email: email.trim() || "",
          source,
          projectScope: projectScope.trim() || "General inquiry",
          leadValue: Number(leadValue) || 0,
          expectedRevenue: Number(leadValue) || 0,
          gstNo: gstNo.trim() || undefined,
          remarks: remarks.trim() || undefined,
          nextFollowupAt: nextFollowupAt ? new Date(nextFollowupAt).toISOString() : undefined,
          assignedSalespersonId: assignedSalespersonId || undefined,
          stage: "NEW",
          leadPriority,
          allowDuplicate,
        }),
      });
      const json = await res.json();

      if (res.status === 409 && json.code === "DUPLICATE_LEAD" && json.duplicate) {
        setDuplicateLead(json.duplicate);
        setErrorMsg(json.error || "A matching lead already exists.");
        return;
      }

      if (!res.ok || !json.success) {
        setErrorMsg(json.error || "Failed to create lead.");
        return;
      }

      resetForm();
      onCreated(json.data);
      onClose();
    } catch {
      setErrorMsg("Network error creating lead.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="New Prospect Lead"
      subtitle="Add a qualified prospect with source attribution and duplicate checks."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitLead(false);
        }}
        className="space-y-4 text-xs"
      >
        {duplicateLead ? (
          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Duplicate Prospect Detected
                </p>
                <p className="text-amber-800 dark:text-amber-300">
                  <span className="font-mono font-semibold">{duplicateLead.leadNumber}</span> —{" "}
                  {duplicateLead.clientName} ({duplicateLead.stage}) already uses this phone or email.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <Link
                href={`/leads/${duplicateLead.id}`}
                onClick={onClose}
                className="px-3 py-1.5 rounded-md bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-100/60"
              >
                View Existing Lead
              </Link>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitLead(true)}
                className="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold"
              >
                Create Anyway
              </button>
            </div>
          </div>
        ) : errorMsg ? (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Company / Prospect Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Acme Tech Corp"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Contact Person *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="e.g. Rajesh Shah"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setDuplicateLead(null);
              }}
              placeholder="+91 98765 43210"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              WhatsApp (Optional)
            </label>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Same as phone if blank"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setDuplicateLead(null);
              }}
              placeholder="rajesh@acme.com"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Lead Source
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            >
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s] || s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Estimated Deal Value (₹) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={leadValue}
              onChange={(e) => setLeadValue(e.target.value)}
              placeholder="350000"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 tabular-nums font-semibold"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Priority
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(["HOT", "HIGH", "MEDIUM", "LOW"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setLeadPriority(p)}
                  className={`py-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                    leadPriority === p
                      ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                      : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              GST Number (Optional)
            </label>
            <input
              type="text"
              value={gstNo}
              onChange={(e) => setGstNo(e.target.value)}
              placeholder="27AADCB2230M1Z2"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Next Follow-up (Optional)
            </label>
            <input
              type="datetime-local"
              value={nextFollowupAt}
              onChange={(e) => setNextFollowupAt(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {salesReps.length > 0 && (
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-zinc-400" />
              Assign Sales Rep
            </label>
            <select
              value={assignedSalespersonId}
              onChange={(e) => setAssignedSalespersonId(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            >
              <option value="">Assign to myself</option>
              {salesReps.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name} {rep.designation ? `(${rep.designation})` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
            Project Scope / Requirement *
          </label>
          <textarea
            required
            rows={2}
            value={projectScope}
            onChange={(e) => setProjectScope(e.target.value)}
            placeholder="e.g. Custom B2B SaaS portal + mobile app"
            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
          />
        </div>

        <div>
          <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
            Initial Notes (Optional)
          </label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Discovery call notes, decision timeline, budget context..."
            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-semibold text-xs transition-colors"
        >
          {isSubmitting ? "Creating Lead..." : "Create Prospect Lead"}
        </button>
      </form>
    </BottomSheet>
  );
}
