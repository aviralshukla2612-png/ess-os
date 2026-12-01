"use client";

import React, { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  Plus,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Search,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl } from "@/lib/config";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  title: string;
  companyName: string;
  projectName: string;
  amount: number;
  taxAmount: number;
  grandTotal: number;
  issueDate: string;
  dueDate: string;
  status: string;
}

interface ProjectOption {
  id: string;
  name: string;
  clientName?: string;
}

export default function FinancePage() {
  const { showToast } = useToast();
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmInvoice, setConfirmInvoice] = useState<InvoiceRow | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [formData, setFormData] = useState({
    projectId: "",
    title: "",
    amount: "",
    taxRate: "18",
    dueDate: "",
    notes: "",
  });

  const [financeMetrics, setFinanceMetrics] = useState<{
    totalContractedRevenue: number;
    totalCollectedRevenue: number;
    totalPendingCollection: number;
    overdueBilling: number;
    invoices: InvoiceRow[];
    totalCount: number;
  }>({
    totalContractedRevenue: 0,
    totalCollectedRevenue: 0,
    totalPendingCollection: 0,
    overdueBilling: 0,
    invoices: [],
    totalCount: 0,
  });

  const fetchFinanceData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: "25",
        status: statusFilter,
      });
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(apiUrl(`/api/finance?${params.toString()}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load finance data");
      }

      const d = json.data;
      setFinanceMetrics({
        totalContractedRevenue: d.metrics?.totalBilling || 0,
        totalCollectedRevenue: d.metrics?.paidBilling || 0,
        totalPendingCollection:
          (d.metrics?.pendingBilling || 0) + (d.metrics?.overdueBilling || 0),
        overdueBilling: d.metrics?.overdueBilling || 0,
        invoices: Array.isArray(d.invoices) ? d.invoices : [],
        totalCount: d.pagination?.total ?? (d.invoices?.length || 0),
      });
      setTotalPages(d.pagination?.totalPages || 1);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load financial data");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    fetchFinanceData();
  }, [fetchFinanceData]);

  useEffect(() => {
    fetch(apiUrl("/api/projects?limit=100"))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) {
          setProjects(
            d.data.map((p: any) => ({
              id: p.id,
              name: p.name,
              clientName: p.clientName || p.client?.companyName,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.projectId) {
      showToast("Please select a project.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/finance"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: formData.projectId,
          title: formData.title.trim(),
          amount: Number(formData.amount),
          taxRate: Number(formData.taxRate || 0),
          dueDate: formData.dueDate,
          notes: formData.notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to generate invoice");
      }

      showToast(
        `Invoice ${json.data?.invoiceNumber || ""} created (₹${Number(
          json.data?.grandTotal || formData.amount
        ).toLocaleString("en-IN")}).`,
        "success"
      );
      setIsInvoiceOpen(false);
      setFormData({ projectId: "", title: "", amount: "", taxRate: "18", dueDate: "", notes: "" });
      fetchFinanceData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to create invoice", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (inv: InvoiceRow) => {
    setUpdatingId(inv.id);
    try {
      const res = await fetch(apiUrl(`/api/finance/${inv.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PAID" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update invoice status");
      }
      showToast(`Invoice ${inv.invoiceNumber} marked as paid.`, "success");
      fetchFinanceData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to mark invoice paid", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Finance & Invoices"
        description="Project payment milestones, invoice register, and collection tracking."
        actions={
          <button
            type="button"
            onClick={() => setIsInvoiceOpen(true)}
            className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs transition-colors inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Invoice</span>
          </button>
        }
      />

      <BottomSheet
        isOpen={isInvoiceOpen}
        onClose={() => setIsInvoiceOpen(false)}
        title="Create Milestone Invoice"
        subtitle="Generate an invoice linked to a client project."
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">Project</label>
            <select
              required
              value={formData.projectId}
              onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="" disabled>
                {projects.length === 0 ? "No active projects found" : "Select project..."}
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
              Milestone Title
            </label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Design Sign-off & Handover"
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Base Amount (₹)
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                placeholder="100000"
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 tabular-nums outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">GST (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                step="0.5"
                value={formData.taxRate}
                onChange={(e) => setFormData({ ...formData, taxRate: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 tabular-nums outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">Due Date</label>
              <input
                type="date"
                required
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 [color-scheme:light] dark:[color-scheme:dark]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Notes (Optional)
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Payment schedule or GST notes..."
              rows={2}
              className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || projects.length === 0}
            className="w-full h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 font-medium text-xs transition-colors"
          >
            {submitting ? "Creating Invoice..." : "Create Invoice"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmModal
        isOpen={Boolean(confirmInvoice)}
        onClose={() => setConfirmInvoice(null)}
        onConfirm={() => {
          if (confirmInvoice) void handleMarkPaid(confirmInvoice);
        }}
        title="Confirm Payment Receipt"
        message={
          confirmInvoice
            ? `Mark invoice ${confirmInvoice.invoiceNumber} (₹${confirmInvoice.grandTotal.toLocaleString("en-IN")}) as paid and update client outstanding balance?`
            : ""
        }
        confirmText="Mark as Paid"
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
          className={`text-left bg-white dark:bg-[#111113] rounded-lg p-4 border transition-colors space-y-2 ${
            statusFilter === "ALL"
              ? "border-zinc-400 dark:border-zinc-600"
              : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Total Billed Revenue
            </span>
            <TrendingUp className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
            ₹{financeMetrics.totalContractedRevenue.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">All active invoices</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("PAID");
            setPage(1);
          }}
          className={`text-left bg-white dark:bg-[#111113] rounded-lg p-4 border transition-colors space-y-2 ${
            statusFilter === "PAID"
              ? "border-emerald-500/70"
              : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Total Collected
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
            ₹{financeMetrics.totalCollectedRevenue.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Cleared payments</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("OVERDUE");
            setPage(1);
          }}
          className={`text-left bg-white dark:bg-[#111113] rounded-lg p-4 border transition-colors space-y-2 ${
            statusFilter === "OVERDUE"
              ? "border-red-500/70"
              : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Pending &amp; Overdue
            </span>
            <AlertCircle className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-2xl font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-400">
            ₹{financeMetrics.totalPendingCollection.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            Overdue: ₹{financeMetrics.overdueBilling.toLocaleString("en-IN")}
          </div>
        </button>
      </div>

      {/* Invoice Register */}
      <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Invoice Register
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {financeMetrics.totalCount} {financeMetrics.totalCount === 1 ? "invoice" : "invoices"} matching filter
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invoice, client, project..."
                className="h-8 pl-8 pr-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-blue-600 w-56"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="PAID">Paid</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={fetchFinanceData}
              className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : financeMetrics.invoices.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">No invoices found</p>
            <p className="text-xs text-zinc-500">
              Create your first milestone invoice to start tracking collections.
            </p>
            <button
              type="button"
              onClick={() => setIsInvoiceOpen(true)}
              className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Invoice</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Invoice</th>
                  <th className="px-4 py-2.5 font-medium">Client &amp; Project</th>
                  <th className="px-4 py-2.5 font-medium">Due Date</th>
                  <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {financeMetrics.invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-950 dark:text-zinc-50 text-[13px]">
                        {inv.title}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
                        {inv.invoiceNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-zinc-800 dark:text-zinc-200 font-medium">
                        {inv.companyName}
                      </div>
                      <div className="text-[11px] text-zinc-500">{inv.projectName}</div>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                      {new Date(inv.dueDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[13px] tabular-nums text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
                      ₹{Number(inv.grandTotal || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                          inv.status === "PAID"
                            ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20"
                            : inv.status === "OVERDUE"
                            ? "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/80 dark:border-red-500/20"
                            : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            inv.status === "PAID"
                              ? "bg-emerald-500"
                              : inv.status === "OVERDUE"
                              ? "bg-red-500"
                              : "bg-amber-500"
                          }`}
                        />
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {inv.status !== "PAID" && inv.status !== "CANCELLED" ? (
                        <button
                          type="button"
                          disabled={updatingId === inv.id}
                          onClick={() => setConfirmInvoice(inv)}
                          className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium text-xs transition-colors"
                        >
                          {updatingId === inv.id ? "Saving..." : "Mark Paid"}
                        </button>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
            <span className="text-zinc-500 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
