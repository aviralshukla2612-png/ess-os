"use client";

import React, { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  Plus,
  Download,
  Send,
  Trash2,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Edit2,
  Receipt,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl } from "@/lib/config";

interface QuoteLineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
}

interface QuoteRecord {
  id: string;
  quoteNumber: string;
  leadId: string | null;
  leadNumber: string | null;
  clientId: string | null;
  clientName: string;
  title: string;
  items: Array<{ description: string; qty: number; rate: number }>;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  status: string;
  validUntil: string | null;
  notes: string;
  createdBy: string;
  createdAt: string;
}

interface ClientOption {
  id: string;
  companyName: string;
}

interface LeadOption {
  id: string;
  leadNumber?: string;
  companyName?: string;
  clientName?: string;
}

interface ProjectOption {
  id: string;
  name: string;
  clientId?: string;
  clientName?: string;
}

export default function QuotesPage() {
  const { showToast } = useToast();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<QuoteRecord | null>(null);
  const [linkedRef, setLinkedRef] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [quoteTitle, setQuoteTitle] = useState("");
  const [taxRate, setTaxRate] = useState(18);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [items, setItems] = useState<QuoteLineItem[]>([
    { id: "1", description: "UI/UX Design & Design System", qty: 1, rate: 75000 },
    { id: "2", description: "Frontend & Backend Development", qty: 1, rate: 150000 },
  ]);

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [leads, setLeads] = useState<LeadOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  const [quotesList, setQuotesList] = useState<QuoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deleteTarget, setDeleteTarget] = useState<QuoteRecord | null>(null);

  // Convert Accepted Quote to Invoice Sheet
  const [invoiceFromQuote, setInvoiceFromQuote] = useState<QuoteRecord | null>(null);
  const [invoiceProjectId, setInvoiceProjectId] = useState("");
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [creatingInvoice, setCreatingInvoice] = useState(false);

  const fetchQuotes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ status: statusFilter, limit: "50" });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(apiUrl(`/api/quotes?${params.toString()}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load quotes");
      }
      setQuotesList(Array.isArray(json.data) ? json.data : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load proposals");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchQuotes();
  }, [fetchQuotes]);

  useEffect(() => {
    Promise.allSettled([
      fetch(apiUrl("/api/clients?limit=100")).then((r) => (r.ok ? r.json() : null)),
      fetch(apiUrl("/api/leads?limit=100")).then((r) => (r.ok ? r.json() : null)),
      fetch(apiUrl("/api/projects?limit=100")).then((r) => (r.ok ? r.json() : null)),
    ]).then(([cRes, lRes, pRes]) => {
      if (cRes.status === "fulfilled" && cRes.value?.success && Array.isArray(cRes.value.data)) {
        setClients(
          cRes.value.data.map((c: { id: string; companyName: string }) => ({
            id: c.id,
            companyName: c.companyName,
          }))
        );
      }
      if (lRes.status === "fulfilled" && lRes.value?.success && Array.isArray(lRes.value.data)) {
        setLeads(
          lRes.value.data.map(
            (l: { id: string; leadNumber?: string; companyName?: string; clientName?: string }) => ({
              id: l.id,
              leadNumber: l.leadNumber,
              companyName: l.companyName || l.clientName || "Lead",
            })
          )
        );
      }
      if (pRes.status === "fulfilled" && pRes.value?.success && Array.isArray(pRes.value.data)) {
        setProjects(
          pRes.value.data.map(
            (p: { id: string; name: string; clientId?: string; clientName?: string }) => ({
              id: p.id,
              name: p.name,
              clientId: p.clientId,
              clientName: p.clientName,
            })
          )
        );
      }
    });
  }, []);

  const subtotal = items.reduce((sum, item) => sum + item.qty * item.rate, 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const grandTotal = subtotal + taxAmount;

  const openCreateSheet = () => {
    setEditingQuote(null);
    setLinkedRef("");
    setSelectedClientId(null);
    setSelectedLeadId(null);
    setClientName("");
    setQuoteTitle("");
    setTaxRate(18);
    setNotes("");
    setItems([
      { id: "1", description: "UI/UX Design & Design System", qty: 1, rate: 75000 },
      { id: "2", description: "Frontend & Backend Development", qty: 1, rate: 150000 },
    ]);
    setIsEditorOpen(true);
  };

  const openEditSheet = (q: QuoteRecord) => {
    setEditingQuote(q);
    setLinkedRef(q.clientId ? `client:${q.clientId}` : q.leadId ? `lead:${q.leadId}` : "");
    setSelectedClientId(q.clientId);
    setSelectedLeadId(q.leadId);
    setClientName(q.clientName);
    setQuoteTitle(q.title);
    setTaxRate(q.taxRate ?? 18);
    setNotes(q.notes || "");
    setItems(
      q.items.length > 0
        ? q.items.map((item, idx) => ({
            id: `${Date.now()}-${idx}`,
            description: item.description,
            qty: item.qty,
            rate: item.rate,
          }))
        : [{ id: "1", description: "Deliverable Item", qty: 1, rate: 0 }]
    );
    setIsEditorOpen(true);
  };

  const handleLinkedRefChange = (val: string) => {
    setLinkedRef(val);
    if (val.startsWith("client:")) {
      const cid = val.slice(7);
      const found = clients.find((c) => c.id === cid);
      setSelectedClientId(cid);
      setSelectedLeadId(null);
      if (found) setClientName(found.companyName);
    } else if (val.startsWith("lead:")) {
      const lid = val.slice(5);
      const found = leads.find((l) => l.id === lid);
      setSelectedLeadId(lid);
      setSelectedClientId(null);
      if (found?.companyName) setClientName(found.companyName);
    } else {
      setSelectedClientId(null);
      setSelectedLeadId(null);
    }
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { id: Date.now().toString(), description: "Deliverable Item", qty: 1, rate: 25000 },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const url = editingQuote ? apiUrl(`/api/quotes/${editingQuote.id}`) : apiUrl("/api/quotes");
      const method = editingQuote ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        clientName: clientName.trim(),
        title: quoteTitle.trim(),
        taxRate,
        notes: notes.trim() || undefined,
        items: items.map((i) => ({
          description: i.description.trim(),
          qty: Number(i.qty) || 1,
          rate: Number(i.rate) || 0,
        })),
      };
      if (!editingQuote) {
        if (selectedClientId) payload.clientId = selectedClientId;
        if (selectedLeadId) payload.leadId = selectedLeadId;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save proposal");
      }
      showToast(
        editingQuote
          ? `Proposal ${editingQuote.quoteNumber} updated.`
          : `Proposal ${json.data?.quoteNumber} saved (₹${Number(
              json.data?.grandTotal || grandTotal
            ).toLocaleString("en-IN")}).`,
        "success"
      );
      setIsEditorOpen(false);
      setEditingQuote(null);
      fetchQuotes();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save proposal", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (q: QuoteRecord, status: string) => {
    try {
      const res = await fetch(apiUrl(`/api/quotes/${q.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update quote status");
      }
      showToast(`Proposal ${q.quoteNumber} marked as ${status}.`, "success");
      fetchQuotes();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update proposal", "error");
    }
  };

  const handleDeleteQuote = async (q: QuoteRecord) => {
    try {
      const res = await fetch(apiUrl(`/api/quotes/${q.id}`), { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete proposal");
      }
      showToast(`Proposal ${q.quoteNumber} deleted.`, "info");
      fetchQuotes();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to delete proposal", "error");
    }
  };

  const openConvertToInvoice = (q: QuoteRecord) => {
    setInvoiceFromQuote(q);
    const matchingProject = projects.find(
      (p) =>
        (q.clientId && p.clientId === q.clientId) ||
        (p.clientName && p.clientName.toLowerCase() === q.clientName.toLowerCase())
    );
    setInvoiceProjectId(matchingProject?.id || projects[0]?.id || "");
    const due = new Date(Date.now() + 15 * 86_400_000).toISOString().split("T")[0];
    setInvoiceDueDate(due);
  };

  const handleCreateInvoiceFromQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceFromQuote || !invoiceProjectId || creatingInvoice) return;
    setCreatingInvoice(true);
    try {
      const res = await fetch(apiUrl("/api/finance"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: invoiceProjectId,
          title: `${invoiceFromQuote.title} (${invoiceFromQuote.quoteNumber})`,
          amount: invoiceFromQuote.subtotal,
          taxRate: invoiceFromQuote.taxRate,
          dueDate: invoiceDueDate,
          notes: `Generated from accepted proposal ${invoiceFromQuote.quoteNumber}.`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create invoice");
      }
      showToast(
        `Invoice ${json.data?.invoiceNumber} created from ${invoiceFromQuote.quoteNumber}.`,
        "success"
      );
      setInvoiceFromQuote(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not create invoice", "error");
    } finally {
      setCreatingInvoice(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Proposals & Quotes"
        description="Itemized commercial proposals, GST breakdowns, PDF exports, and sign-off status."
        actions={
          <button
            type="button"
            onClick={openCreateSheet}
            className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs transition-colors inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Proposal</span>
          </button>
        }
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDeleteQuote(deleteTarget);
        }}
        title="Delete Proposal"
        message={
          deleteTarget
            ? `Permanently delete proposal ${deleteTarget.quoteNumber} for ${deleteTarget.clientName}?`
            : ""
        }
        confirmText="Delete"
        isDestructive
      />

      {/* Proposals List */}
      <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Commercial Proposals
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {quotesList.length} saved {quotesList.length === 1 ? "proposal" : "proposals"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client or title..."
                className="h-8 pl-8 pr-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-blue-600 w-52"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SENT">Sent</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2].map((n) => (
              <div key={n} className="h-20 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={fetchQuotes}
              className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : quotesList.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">No proposals yet</p>
            <p className="text-xs text-zinc-500">
              Create an itemized quote with GST breakdown and downloadable PDF.
            </p>
            <button
              type="button"
              onClick={openCreateSheet}
              className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Proposal</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
            {quotesList.map((q) => (
              <div
                key={q.id}
                className="p-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {q.quoteNumber}
                    </span>
                    <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">
                      {q.clientName}
                    </h3>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                        q.status === "ACCEPTED"
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20"
                          : q.status === "REJECTED"
                          ? "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/80 dark:border-red-500/20"
                          : "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20"
                      }`}
                    >
                      {q.status}
                    </span>
                    {q.leadNumber && (
                      <span className="text-[11px] font-mono text-zinc-500">
                        Lead {q.leadNumber}
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
                    {q.title}
                  </div>
                  <div className="text-xs text-zinc-500 tabular-nums">
                    Subtotal ₹{q.subtotal.toLocaleString("en-IN")} · GST ({q.taxRate}%) ₹
                    {q.taxAmount.toLocaleString("en-IN")} · Valid until{" "}
                    {q.validUntil ? new Date(q.validUntil).toLocaleDateString("en-IN") : "30 days"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="font-semibold text-base tabular-nums text-zinc-950 dark:text-zinc-50 mr-1">
                    ₹{q.grandTotal.toLocaleString("en-IN")}
                  </div>

                  <a
                    href={apiUrl(`/api/quotes/${q.id}/pdf`)}
                    download={`${q.quoteNumber}.pdf`}
                    className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-500" />
                    <span>PDF</span>
                  </a>

                  {q.status !== "ACCEPTED" && (
                    <button
                      type="button"
                      onClick={() => openEditSheet(q)}
                      className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium text-xs inline-flex items-center gap-1"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Edit</span>
                    </button>
                  )}

                  {q.status === "DRAFT" && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(q, "SENT")}
                      className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 font-medium text-xs transition-opacity inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Mark Sent</span>
                    </button>
                  )}

                  {q.status === "SENT" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(q, "ACCEPTED")}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition-colors inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accepted</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(q, "REJECTED")}
                        className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 font-medium text-xs inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Declined</span>
                      </button>
                    </>
                  )}

                  {q.status === "ACCEPTED" && projects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openConvertToInvoice(q)}
                      className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors inline-flex items-center gap-1.5"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Create Invoice</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(q)}
                    aria-label={`Delete ${q.quoteNumber}`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Proposal Sheet */}
      <BottomSheet
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        title={editingQuote ? `Edit Proposal — ${editingQuote.quoteNumber}` : "New Commercial Proposal"}
        subtitle="Itemized pricing with automatic GST calculation."
      >
        <form onSubmit={handleSaveQuote} className="space-y-4 text-xs">
          {!editingQuote && (clients.length > 0 || leads.length > 0) && (
            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Link Existing Client or Lead (Optional)
              </label>
              <select
                value={linkedRef}
                onChange={(e) => handleLinkedRefChange(e.target.value)}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              >
                <option value="">Manual prospect entry...</option>
                {clients.length > 0 && (
                  <optgroup label="Active Clients">
                    {clients.map((c) => (
                      <option key={`c-${c.id}`} value={`client:${c.id}`}>
                        Client: {c.companyName}
                      </option>
                    ))}
                  </optgroup>
                )}
                {leads.length > 0 && (
                  <optgroup label="Sales Leads">
                    {leads.map((l) => (
                      <option key={`l-${l.id}`} value={`lead:${l.id}`}>
                        Lead: {l.companyName} {l.leadNumber ? `(${l.leadNumber})` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Client Company Name
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Apex Global Tech"
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Proposal Title
              </label>
              <input
                type="text"
                required
                value={quoteTitle}
                onChange={(e) => setQuoteTitle(e.target.value)}
                placeholder="e.g. Custom Web Platform Development"
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">GST (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 tabular-nums outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between font-medium text-zinc-700 dark:text-zinc-300">
              <span>Line Items</span>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                + Add Item
              </button>
            </div>

            {items.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={item.description}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((i) => (i.id === item.id ? { ...i, description: val } : i))
                      );
                    }}
                    className="flex-1 h-8 px-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-900 dark:text-zinc-100 outline-none"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label="Remove item"
                      className="p-1.5 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-zinc-500">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setItems((prev) =>
                          prev.map((i) => (i.id === item.id ? { ...i, qty: val } : i))
                        );
                      }}
                      className="w-full h-8 px-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-500">Rate (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={item.rate}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setItems((prev) =>
                          prev.map((i) => (i.id === item.id ? { ...i, rate: val } : i))
                        );
                      }}
                      className="w-full h-8 px-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Milestone terms, validity conditions..."
              className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
            />
          </div>

          <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
              <span>GST ({taxRate}%)</span>
              <span>₹{taxAmount.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between font-semibold text-sm text-zinc-950 dark:text-zinc-50 pt-1.5 border-t border-zinc-200 dark:border-zinc-800">
              <span>Grand Total</span>
              <span>₹{grandTotal.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 font-medium text-xs transition-colors"
          >
            {submitting
              ? "Saving Proposal..."
              : editingQuote
              ? "Update Proposal"
              : "Save Proposal"}
          </button>
        </form>
      </BottomSheet>

      {/* Convert Accepted Quote -> Invoice Sheet */}
      <BottomSheet
        isOpen={Boolean(invoiceFromQuote)}
        onClose={() => setInvoiceFromQuote(null)}
        title={
          invoiceFromQuote
            ? `Create Invoice from ${invoiceFromQuote.quoteNumber}`
            : "Create Invoice"
        }
        subtitle="Link this accepted proposal to a delivery project to issue an invoice."
      >
        {invoiceFromQuote && (
          <form onSubmit={handleCreateInvoiceFromQuote} className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1 tabular-nums">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                {invoiceFromQuote.title}
              </div>
              <div className="text-zinc-500">
                Base ₹{invoiceFromQuote.subtotal.toLocaleString("en-IN")} + GST (
                {invoiceFromQuote.taxRate}%) ={" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  ₹{invoiceFromQuote.grandTotal.toLocaleString("en-IN")}
                </strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Target Project
              </label>
              <select
                required
                value={invoiceProjectId}
                onChange={(e) => setInvoiceProjectId(e.target.value)}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              >
                <option value="" disabled>
                  Select project...
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.clientName ? `— ${p.clientName}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Invoice Due Date
              </label>
              <input
                type="date"
                required
                value={invoiceDueDate}
                onChange={(e) => setInvoiceDueDate(e.target.value)}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 [color-scheme:light] dark:[color-scheme:dark]"
              />
            </div>

            <button
              type="submit"
              disabled={creatingInvoice || !invoiceProjectId}
              className="w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium text-xs transition-colors"
            >
              {creatingInvoice ? "Generating Invoice..." : "Generate GST Invoice"}
            </button>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
