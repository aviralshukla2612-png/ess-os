"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Pencil, Building, User, Phone, Mail, IndianRupee, Layers, AlertCircle, FileText, Check, MessageSquare } from "lucide-react";
import { Lead } from "./LeadPipelineBoard";

interface EditLeadModalProps {
  isOpen: boolean;
  lead: Lead | null;
  onClose: () => void;
  onSuccess: (updatedLead: Lead) => void;
}

const STAGES = [
  { id: "NEW", label: "New Prospects" },
  { id: "CONTACTED", label: "Contacted" },
  { id: "REQUIREMENTS", label: "Requirements" },
  { id: "PROPOSAL", label: "Proposal Sent" },
  { id: "NEGOTIATION", label: "Negotiation" },
  { id: "WON", label: "Won / Closing" },
  { id: "LOST", label: "Lost" },
];

const PRIORITIES = [
  { id: "HOT", label: "HOT", color: "rose" },
  { id: "HIGH", label: "HIGH", color: "amber" },
  { id: "MEDIUM", label: "MEDIUM", color: "blue" },
  { id: "LOW", label: "LOW", color: "slate" },
];

export function EditLeadModal({ isOpen, lead, onClose, onSuccess }: EditLeadModalProps) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Form states
  const [clientName, setClientName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [stage, setStage] = useState("NEW");
  const [leadPriority, setLeadPriority] = useState("HIGH");
  const [leadValue, setLeadValue] = useState("");
  const [expectedRevenue, setExpectedRevenue] = useState("");
  const [projectScope, setProjectScope] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (lead) {
      setClientName(lead.clientName || "");
      setContactPerson(lead.contactPerson || "");
      setEmail(lead.email || "");
      setPhone(lead.phone || "");
      setStage(lead.stage || "NEW");
      setLeadPriority(lead.leadPriority || "HIGH");
      setLeadValue(lead.leadValue !== undefined ? lead.leadValue.toString() : "");
      setExpectedRevenue(
        lead.expectedRevenue !== undefined
          ? lead.expectedRevenue.toString()
          : (lead.leadValue !== undefined ? lead.leadValue.toString() : "")
      );
      setProjectScope(lead.projectScope || "");
      setGstNo(lead.gstNo || "");
      setRemarks(lead.remarks || "");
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
      const payload = {
        clientName: clientName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        stage,
        leadPriority,
        leadValue: Number(leadValue) || 0,
        expectedRevenue: Number(expectedRevenue) || Number(leadValue) || 0,
        projectScope: projectScope.trim(),
        gstNo: gstNo.trim(),
        remarks: remarks.trim(),
      };

      const res = await fetch(`/crmtesting/api/leads/${lead.id}`, {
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

      // Success
      const updated: Lead = {
        ...lead,
        ...payload,
        id: lead.id,
        leadNumber: lead.leadNumber,
      };

      onSuccess(updated);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Network error updating lead");
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/70 transition-opacity animate-fade-in z-[101]"
      />

      {/* Modal Box */}
      <div className="relative w-full max-w-2xl bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 z-[102] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
              <Pencil className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  Edit Lead Details
                </h3>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {lead.leadNumber}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Sales reps & admins can modify any lead specifications, pricing, and pipeline stage.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-center gap-2 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Row 1: Company Name & Contact Person */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-blue-500" />
                Company / Prospect Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Acme Technologies"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-medium"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-blue-500" />
                Contact Person *
              </label>
              <input
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Rakesh Shrivastav"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-medium"
              />
            </div>
          </div>

          {/* Row 2: Phone & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-500" />
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-mono"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-sky-500" />
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rakesh@example.com"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all"
              />
            </div>
          </div>

          {/* Row 3: Pipeline Stage & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-500" />
                Pipeline Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-semibold"
              >
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.id})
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
                  const isSelected = leadPriority === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setLeadPriority(p.id)}
                      className={`py-2.5 rounded-xl font-mono text-[11px] font-bold uppercase transition-all border ${
                        isSelected
                          ? p.id === "HOT"
                            ? "bg-rose-500 text-white border-rose-500 shadow-sm"
                            : p.id === "HIGH"
                            ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                            : p.id === "MEDIUM"
                            ? "bg-blue-500 text-white border-blue-500 shadow-sm"
                            : "bg-zinc-600 text-white border-zinc-600 shadow-sm"
                          : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: Deal Value & Expected Revenue */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-500" />
                Estimated Deal Value (₹) *
              </label>
              <input
                type="number"
                required
                value={leadValue}
                onChange={(e) => setLeadValue(e.target.value)}
                placeholder="250000"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-mono font-bold"
              />
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-500" />
                Expected Revenue (₹)
              </label>
              <input
                type="number"
                value={expectedRevenue}
                onChange={(e) => setExpectedRevenue(e.target.value)}
                placeholder="250000"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-mono font-bold"
              />
            </div>
          </div>

          {/* Row 5: GST Number */}
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              GST / Tax Number (Optional)
            </label>
            <input
              type="text"
              value={gstNo}
              onChange={(e) => setGstNo(e.target.value)}
              placeholder="e.g. 27AADCB2230M1Z2"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-mono"
            />
          </div>

          {/* Row 6: Project Scope & Details */}
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              Project Details / Service Scope
            </label>
            <textarea
              value={projectScope}
              onChange={(e) => setProjectScope(e.target.value)}
              placeholder="e.g. Complete ERP overhaul, custom ecommerce store, mobile apps..."
              rows={2}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all resize-none"
            />
          </div>

          {/* Row 7: Remark / Notes */}
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
              Remark / Notes (Optional)
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Client requested customized demo, followup on pricing next week..."
              rows={2}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-zinc-100 dark:border-zinc-800 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl font-bold text-xs text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 shadow-sm transition-all flex items-center gap-2"
            >
              {loading ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
