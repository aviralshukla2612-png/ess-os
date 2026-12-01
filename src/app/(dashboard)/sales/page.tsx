"use client";

import React, { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LeadPipelineBoard } from "@/components/sales/LeadPipelineBoard";
import { TrendingUp, PhoneCall, Plus, Target, Flame, CheckCircle2, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DataImportModal } from "@/components/ui/DataImportModal";
import { Lead } from "@/components/sales/LeadPipelineBoard";

export default function SalesDashboardPage() {
  const { showToast } = useToast();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
  const [clientName, setClientName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [leadValue, setLeadValue] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [projectScope, setProjectScope] = useState("");
  const [remarks, setRemarks] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isImportOpen, setIsImportOpen] = useState(false);

  React.useEffect(() => {
    fetchLeads();
  }, []);

  const fetchLeads = async () => {
    try {
      const res = await fetch("/crmtesting/api/leads");
      const json = await res.json();
      if (json.success) {
        setLeads(json.data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const updateLeadStageApi = async (leadId: string, newStage: string) => {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage: newStage } : l)));
    try {
      const res = await fetch(`/crmtesting/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: newStage }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast("Failed to update lead stage", "error");
        fetchLeads();
      } else {
        showToast(`Moved lead to ${newStage}`, "success");
      }
    } catch (e) {
      showToast("Network error", "error");
      fetchLeads();
    }
  };

  const deleteLeadApi = async (leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    try {
      const res = await fetch(`/crmtesting/api/leads/${leadId}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) {
        showToast("Failed to delete lead", "error");
        fetchLeads();
      } else {
        showToast("Lead permanently deleted", "success");
      }
    } catch (e) {
      showToast("Network error while deleting", "error");
      fetchLeads();
    }
  };

  const convertLeadToClientApi = async (leadId: string) => {
    try {
      const res = await fetch(`/crmtesting/api/leads/${leadId}/convert`, { method: "POST" });
      const json = await res.json();
      if (json.success) {
        showToast(`Converted to Client "${json.data.client.companyName}"`, "success");
        fetchLeads();
      } else {
        showToast(json.error || "Failed to convert lead", "error");
      }
    } catch (e) {
      showToast("Network error converting lead", "error");
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const res = await fetch("/crmtesting/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: clientName.trim() || "New Prospect",
          contactPerson: contactPerson.trim() || "Lead Contact",
          phone: phone.trim() || "+91 00000 00000",
          email: email.trim() || "contact@prospect.com",
          projectScope: projectScope.trim() || "General inquiry",
          leadValue: Number(leadValue) || 0,
          expectedRevenue: Number(leadValue) || 0,
          gstNo: gstNo.trim() || undefined,
          remarks: remarks.trim() || undefined,
          stage: "NEW",
          leadPriority: "HIGH",
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`✓ Lead "${clientName.trim() || "New Lead"}" added to Pipeline`, "success");
        setIsAddLeadOpen(false);
        setClientName("");
        setContactPerson("");
        setEmail("");
        setPhone("");
        setLeadValue("");
        setGstNo("");
        setProjectScope("");
        setRemarks("");
        fetchLeads();
      } else {
        const errorMsg = json.error || (json.details ? "Invalid lead details" : "Failed to add lead");
        showToast(errorMsg, "error");
      }
    } catch (e) {
      showToast("Network error creating lead", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImportData = async (data: any[]) => {
    let successCount = 0;
    
    for (const row of data) {
      try {
        const client = row["Company"] || row["clientName"] || row["Client"] || row["Company Name"];
        const contact = row["Contact Person"] || row["contactPerson"] || row["Contact"] || row["Name"];
        const rowEmail = row["Email"] || row["email"];
        const rowPhone = row["Phone"] || row["phone"] || row["Mobile"];
        const value = row["Value"] || row["Deal Value"] || row["leadValue"];
        const scope = row["Scope"] || row["projectScope"] || row["Project Details"];
        
        if (!client) continue;

        const res = await fetch("/crmtesting/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientName: client,
            contactPerson: contact || "Unknown",
            phone: rowPhone || "+91 00000 00000",
            email: rowEmail || "contact@prospect.com",
            projectScope: scope || "Imported inquiry",
            leadValue: Number(value) || 0,
            expectedRevenue: Number(value) || 0,
            stage: "NEW",
            leadPriority: "HIGH",
          }),
        });
        
        if (res.ok) successCount++;
      } catch (e) {
        console.error("Import error on row:", row);
      }
    }
    
    showToast(`✓ Imported ${successCount} leads successfully`, "success");
    fetchLeads();
  };

  // Dynamic calculations (null-safe)
  const activeLeads = leads.filter((l) => l.stage !== "WON" && l.stage !== "LOST");
  const pipelineValue = activeLeads.reduce((sum, l) => sum + Number(l.leadValue || 0), 0);

  const hotLeads = activeLeads.filter((l) => l.leadPriority === "HOT" || l.leadPriority === "HIGH");
  const hotLeadsCount = hotLeads.length;
  const hotLeadsNames = hotLeads
    .map((l) => (l.clientName || "Prospect").split(" ")[0])
    .slice(0, 2)
    .join(" & ");

  const wonLeads = leads.filter((l) => l.stage === "WON");
  const wonValue = wonLeads.reduce((sum, l) => sum + Number(l.leadValue || 0), 0);
  const totalBoardValue = leads.reduce((sum, l) => sum + Number(l.leadValue || 0), 0);

  return (
    <div className="space-y-8 pb-16">
      {/* Page Header */}
      <PageHeader
        title="Sales Dashboard"
        description="Pipeline overview, follow-up schedules, and monthly conversions for the sales team."
        badge="HEAD OF SALES"
        icon={<Target className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        actions={
          <div className="flex items-center gap-3">
            <Link
              href="/sales/followups"
              className="px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-2"
            >
              <PhoneCall className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Follow-ups Today ({activeLeads.length})</span>
            </Link>
            <button
              onClick={() => setIsImportOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Import CSV/XLS</span>
            </button>
            <button
              onClick={() => setIsAddLeadOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>New Lead</span>
            </button>
          </div>
        }
      />

      {/* New Lead Bottom Sheet */}
      <BottomSheet
        isOpen={isAddLeadOpen}
        onClose={() => setIsAddLeadOpen(false)}
        title="Add New Prospect Lead"
        subtitle="Saved to your assigned active sales pipeline."
      >
        <form onSubmit={handleCreateLead} className="space-y-4 text-xs">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Company / Prospect Name</label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Acme Tech Corp"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Contact Person</label>
              <input
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Rajesh Shah"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rajesh@acme.com"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">GST Number (Optional)</label>
              <input
                type="text"
                value={gstNo}
                onChange={(e) => setGstNo(e.target.value)}
                placeholder="27AADCB2230M1Z2"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all"
              />
            </div>
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Project Details / Scope</label>
            <textarea
              value={projectScope}
              onChange={(e) => setProjectScope(e.target.value)}
              placeholder="e.g. E-Commerce website development..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all resize-none h-16"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Remark / Notes (Optional)</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Initial discussion notes, follow-up preferences..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all resize-none h-16"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">Estimated Deal Value (₹)</label>
            <input
              type="number"
              required
              value={leadValue}
              onChange={(e) => setLeadValue(e.target.value)}
              placeholder="350000"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-all mt-2 flex items-center justify-center gap-2"
          >
            {isSubmitting ? "Creating Prospect Lead..." : "Create Prospect Lead"}
          </button>
        </form>
      </BottomSheet>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden bg-white dark:bg-[#111113] rounded-lg p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2 group transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Active Pipeline</span>
            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 font-mono">₹{pipelineValue.toLocaleString("en-IN")}</div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{activeLeads.length} Active CRM Deals</div>
        </div>

        <div className="relative overflow-hidden bg-white dark:bg-[#111113] rounded-lg p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2 group transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Follow-ups Today</span>
            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <PhoneCall className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-cyan-600 dark:text-cyan-400 font-mono">{activeLeads.length} Calls</div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Scheduled in Call Log</div>
        </div>

        <div className="relative overflow-hidden bg-white dark:bg-[#111113] rounded-lg p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2 group transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Hot Leads</span>
            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-rose-600 dark:text-rose-400 font-mono">{hotLeadsCount} High Value</div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-medium">{hotLeadsNames || "Prospects Active"}</div>
        </div>

        <div className="relative overflow-hidden bg-white dark:bg-[#111113] rounded-lg p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2 group transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Won This Month</span>
            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 font-mono">₹{wonValue.toLocaleString("en-IN")}</div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{wonLeads.length} Converted Clients</div>
        </div>
      </div>

      {/* Pipeline Kanban Board */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              SALES PIPELINE BOARD
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Drag & drop leads across stages or click to inspect details.</p>
          </div>
          <span className="text-xs font-mono font-bold px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
            Total Board Value: ₹{totalBoardValue.toLocaleString("en-IN")}
          </span>
        </div>

        <LeadPipelineBoard
          leads={leads}
          updateLeadStageApi={updateLeadStageApi}
          convertLeadToClientApi={convertLeadToClientApi}
          deleteLeadApi={deleteLeadApi}
          onLeadUpdated={(updatedLead) => {
            setLeads((prev) => prev.map((l) => (l.id === updatedLead.id ? updatedLead : l)));
            fetchLeads();
          }}
        />
      </div>

      <DataImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportData}
        title="Import Sales Leads"
      />
    </div>
  );
}
