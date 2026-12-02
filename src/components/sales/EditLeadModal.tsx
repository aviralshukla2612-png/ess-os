"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Pencil,
  Building,
  User,
  Phone,
  Mail,
  IndianRupee,
  Layers,
  AlertCircle,
  FileText,
  Check,
  MessageSquare,
  Globe,
  UserCheck,
} from "lucide-react";
import { Lead } from "./LeadPipelineBoard";
import { apiUrl } from "@/lib/config";
import {
  LEAD_SOURCES,
  SOURCE_LABELS,
  LOST_REASONS,
  STAGE_LIST,
  SalesRepOption,
} from "@/lib/salesHelpers";

interface EditLeadModalProps {
  isOpen: boolean;
  lead: Lead | null;
  salesReps?: SalesRepOption[];
  onClose: () => void;
  onSuccess: (updatedLead: Lead) => void;
}

const PRIORITIES = ["HOT", "HIGH", "MEDIUM", "LOW"] as const;

export function EditLeadModal({
  isOpen,
  lead,
  salesReps = [],
  onClose,
  onSuccess,
}: EditLeadModalProps) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [clientName, setClientName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [source, setSource] = useState("WEBSITE");
  const [stage, setStage] = useState("NEW");
  const [leadPriority, setLeadPriority] = useState("HIGH");
  const [leadValue, setLeadValue] = useState("");
  const [expectedRevenue, setExpectedRevenue] = useState("");
  const [projectScope, setProjectScope] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [assignedSalespersonId, setAssignedSalespersonId] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (lead) {
      setClientName(lead.clientName || "");
      setContactPerson(lead.contactPerson || "");
      setEmail(lead.email || "");
      setPhone(lead.phone || "");
      setWhatsapp(lead.whatsapp || "");
      setSource(lead.source || "WEBSITE");
      setStage(lead.stage || "NEW");
      setLeadPriority(lead.leadPriority || "HIGH");
      setLeadValue(lead.leadValue !== undefined ? lead.leadValue.toString() : "");
      setExpectedRevenue(
        lead.expectedRevenue !== undefined
          ? lead.expectedRevenue.toString()
          : lead.leadValue !== undefined
          ? lead.leadValue.toString()
          : ""
      );
      setProjectScope(lead.projectScope || "");
      setGstNo(lead.gstNo || "");
      setRemarks(lead.remarks || "");
      setLostReason(lead.lostReason || "");
      setAssignedSalespersonId(lead.assignedSalespersonId || "");
      setErrorMsg("");
    }
  }, [lead, isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen || !mounted || !lead) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      const payload: Record<string, unknown> = {
        clientName: clientName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        source,
        stage,
        leadPriority,
        leadValue: Number(leadValue) || 0,
        expectedRevenue: Number(expectedRevenue) || Number(leadValue) || 0,
        projectScope: projectScope.trim(),
        gstNo: gstNo.trim() || null,
        remarks: remarks.trim() || null,
        lostReason: stage === "LOST" ? lostReason.trim() || "Unspecified" : null,
      };

      if (salesReps.length > 0 && assignedSalespersonId) {
        payload.assignedSalespersonId = assignedSalespersonId;
      }

      const res = await fetch(apiUrl(`/api/leads/${lead.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        setErrorMsg(json.error || "Failed to update lead details");
        setLoading(false);
        return;
      }

      const assignedName =
        salesReps.find((r) => r.id === assignedSalespersonId)?.name || lead.assignedSales;

      const updated: Lead = {
        ...lead,
        clientName: clientName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim(),
        source,
        stage,
        leadPriority,
        leadValue: Number(leadValue) || 0,
        expectedRevenue: Number(expectedRevenue) || Number(leadValue) || 0,
        projectScope: projectScope.trim(),
        gstNo: gstNo.trim() || undefined,
        remarks: remarks.trim() || "",
        lostReason: stage === "LOST" ? lostReason.trim() || "Unspecified" : null,
        assignedSalespersonId: assignedSalespersonId || lead.assignedSalespersonId,
        assignedSales: assignedName,
      };

      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Network error updating lead");
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/60 transition-opacity z-[101]"
      />

      <div className="relative w-full max-w-2xl bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 z-[102] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              <Pencil className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Edit Lead Details
                </h3>
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {lead.leadNumber}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Update prospect contact info, source, deal value, and pipeline stage.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-zinc-400" />
                Company / Prospect Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-medium"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-zinc-400" />
                Contact Person *
              </label>
              <input
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-zinc-400" />
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-zinc-400" />
                WhatsApp Number
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Optional (defaults to phone)"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-zinc-400" />
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-zinc-400" />
                Lead Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-medium"
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABELS[s] || s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-zinc-400" />
                Pipeline Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-semibold"
              >
                {STAGE_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.weightPct}%)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Lead Priority
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PRIORITIES.map((p) => {
                  const isSelected = leadPriority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setLeadPriority(p)}
                      className={`py-2 rounded-lg text-[11px] font-semibold uppercase transition-colors border ${
                        isSelected
                          ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                          : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {stage === "LOST" && (
            <div className="p-3.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-2">
              <label className="text-rose-800 dark:text-rose-300 font-semibold block">
                Lost Reason
              </label>
              <select
                value={
                  (LOST_REASONS as readonly string[]).includes(lostReason)
                    ? lostReason
                    : LOST_REASONS[0]
                }
                onChange={(e) => setLostReason(e.target.value)}
                className="w-full bg-white dark:bg-zinc-950 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none"
              >
                {LOST_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-zinc-400" />
                Estimated Deal Value (₹) *
              </label>
              <input
                type="number"
                required
                min={0}
                value={leadValue}
                onChange={(e) => setLeadValue(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 tabular-nums font-semibold"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-zinc-400" />
                Expected Revenue (₹)
              </label>
              <input
                type="number"
                min={0}
                value={expectedRevenue}
                onChange={(e) => setExpectedRevenue(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 tabular-nums font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-zinc-400" />
                GST / Tax Number
              </label>
              <input
                type="text"
                value={gstNo}
                onChange={(e) => setGstNo(e.target.value)}
                placeholder="27AADCB2230M1Z2"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-mono"
              />
            </div>

            {salesReps.length > 0 && (
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-zinc-400" />
                  Assigned Salesperson
                </label>
                <select
                  value={assignedSalespersonId}
                  onChange={(e) => setAssignedSalespersonId(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 font-medium"
                >
                  <option value="">Keep current owner</option>
                  {salesReps.map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.name} {rep.designation ? `(${rep.designation})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Project Details / Service Scope
            </label>
            <textarea
              value={projectScope}
              onChange={(e) => setProjectScope(e.target.value)}
              rows={2}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
            />
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Remarks / Notes
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-xs text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-lg font-semibold text-xs text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{loading ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
