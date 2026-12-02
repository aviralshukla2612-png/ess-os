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
  Download,
  CreditCard,
  Ban,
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
  taxRate?: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  paidAt?: string | null;
  paymentMethod?: string | null;
  transactionReference?: string | null;
  notes?: string | null;
  issueDate: string;
  dueDate: string;
  status: string;
}

interface ProjectOption {
  id: string;
  name: string;
  clientName?: string;
}

const VALID_STATUSES = ["ALL", "UNPAID", "PARTIALLY_PAID", "OVERDUE", "PAID", "CANCELLED"];

export default function FinancePage() {
  const { showToast } = useToast();
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [paymentTarget, setPaymentTarget] = useState<InvoiceRow | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    paidAmount: "",
    paymentMethod: "BANK_TRANSFER",
    transactionReference: "",
    notes: "",
  });
  const [cancelTarget, setCancelTarget] = useState<InvoiceRow | null>(null);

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

  // Sync URL ?status= query param on mount (e.g. clicking KPI cards on Overview)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlStatus = new URLSearchParams(window.location.search).get("status")?.toUpperCase();
    if (urlStatus && VALID_STATUSES.includes(urlStatus)) {
      setStatusFilter(urlStatus);
    }
  }, []);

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
            d.data.map((p: { id: string; name: string; clientName?: string; client?: { companyName?: string } }) => ({
              id: p.id,
              name: p.name,
              clientName: p.clientName || p.client?.companyName,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const baseNum = Math.max(0, Number(formData.amount) || 0);
  const taxRateNum = Math.max(0, Number(formData.taxRate) || 0);
  const previewTax = Math.round(((baseNum * taxRateNum) / 100) * 100) / 100;
  const previewGrandTotal = Math.round((baseNum + previewTax) * 100) / 100;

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

  const openPaymentSheet = (inv: InvoiceRow) => {
    setPaymentTarget(inv);
    setPaymentForm({
      paidAmount: String(inv.grandTotal),
      paymentMethod: inv.paymentMethod || "BANK_TRANSFER",
      transactionReference: inv.transactionReference || "",
      notes: inv.notes || "",
    });
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget || updatingId) return;
    const paidNum = Number(paymentForm.paidAmount);
    if (!Number.isFinite(paidNum) || paidNum < 0) {
      showToast("Enter a valid received amount.", "error");
      return;
    }

    setUpdatingId(paymentTarget.id);
    try {
      const res = await fetch(apiUrl(`/api/finance/${paymentTarget.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paidAmount: paidNum,
          paymentMethod: paymentForm.paymentMethod || null,
          transactionReference: paymentForm.transactionReference.trim() || null,
          notes: paymentForm.notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to record payment");
      }
      const nextStatus = json.data?.status || "PAID";
      showToast(
        nextStatus === "PAID"
          ? `Invoice ${paymentTarget.invoiceNumber} marked fully paid.`
          : `Payment updated for ${paymentTarget.invoiceNumber} (${nextStatus.replace("_", " ")}).`,
        "success"
      );
      setPaymentTarget(null);
      fetchFinanceData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update payment", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCancelInvoice = async (inv: InvoiceRow) => {
    setUpdatingId(inv.id);
    try {
      const res = await fetch(apiUrl(`/api/finance/${inv.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to cancel invoice");
      }
      showToast(`Invoice ${inv.invoiceNumber} cancelled and balances updated.`, "info");
      setCancelTarget(null);
      setPaymentTarget(null);
      fetchFinanceData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to cancel invoice", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Finance & Invoices"
        description="Project payment milestones, GST invoice register, receipts, and collection tracking."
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

      {/* Create Invoice Sheet */}
      <BottomSheet
        isOpen={isInvoiceOpen}
        onClose={() => setIsInvoiceOpen(false)}
        title="Create Milestone Invoice"
        subtitle="Generate a GST invoice linked to a client project."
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

          {baseNum > 0 && (
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1 tabular-nums">
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Subtotal</span>
                <span>₹{baseNum.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>GST ({taxRateNum}%)</span>
                <span>₹{previewTax.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between font-semibold text-sm text-zinc-950 dark:text-zinc-50 pt-1.5 border-t border-zinc-200 dark:border-zinc-800">
                <span>Grand Total</span>
                <span>₹{previewGrandTotal.toLocaleString("en-IN")}</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Notes (Optional)
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Payment schedule, bank details, or GST notes..."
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

      {/* Record Payment / Manage Invoice Sheet */}
      <BottomSheet
        isOpen={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title={paymentTarget ? `Record Payment — ${paymentTarget.invoiceNumber}` : "Record Payment"}
        subtitle={
          paymentTarget
            ? `${paymentTarget.companyName} · ${paymentTarget.title}`
            : "Update received amount and payment reference."
        }
      >
        {paymentTarget && (
          <form onSubmit={handleSavePayment} className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 tabular-nums">
              <div>
                <div className="text-[11px] text-zinc-500">Invoice Total</div>
                <div className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 mt-0.5">
                  ₹{Number(paymentTarget.grandTotal || 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Received So Far</div>
                <div className="font-semibold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
                  ₹{Number(paymentTarget.paidAmount || 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Balance Due</div>
                <div className="font-semibold text-sm text-amber-600 dark:text-amber-400 mt-0.5">
                  ₹
                  {Math.max(
                    0,
                    Number(paymentTarget.grandTotal || 0) - Number(paymentTarget.paidAmount || 0)
                  ).toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-zinc-700 dark:text-zinc-300 font-medium">
                    Total Received (₹)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPaymentForm((f) => ({ ...f, paidAmount: String(paymentTarget.grandTotal) }))
                    }
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Full Amount
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={0}
                  max={paymentTarget.grandTotal}
                  step="0.01"
                  value={paymentForm.paidAmount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paidAmount: e.target.value })}
                  className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 tabular-nums outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-zinc-500">
                  Enter a lower amount to mark as Partially Paid.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                  Payment Method
                </label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                  className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
                >
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT / IMPS)</option>
                  <option value="UPI">UPI</option>
                  <option value="RTGS">RTGS</option>
                  <option value="RAZORPAY">Online Payment Link</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                UTR / Transaction Reference
              </label>
              <input
                type="text"
                value={paymentForm.transactionReference}
                onChange={(e) =>
                  setPaymentForm({ ...paymentForm, transactionReference: e.target.value })
                }
                placeholder="e.g. UTR412345678901 or UPI reference"
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 font-mono outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Receipt Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                placeholder="Verified in HDFC current account..."
                className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              {paymentTarget.status !== "CANCELLED" && paymentTarget.status !== "PAID" ? (
                <button
                  type="button"
                  onClick={() => setCancelTarget(paymentTarget)}
                  className="h-9 px-3 rounded-lg border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 font-medium text-xs inline-flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Cancel Invoice</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="submit"
                disabled={updatingId === paymentTarget.id}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium text-xs transition-colors"
              >
                {updatingId === paymentTarget.id ? "Saving..." : "Save Payment Record"}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>

      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) void handleCancelInvoice(cancelTarget);
        }}
        title="Cancel Invoice"
        message={
          cancelTarget
            ? `Cancel invoice ${cancelTarget.invoiceNumber} (₹${cancelTarget.grandTotal.toLocaleString(
                "en-IN"
              )})? This removes it from the client's outstanding receivable balance.`
            : ""
        }
        confirmText="Cancel Invoice"
        isDestructive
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
              <option value="PARTIALLY_PAID">Partially Paid</option>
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
                {financeMetrics.invoices.map((inv) => {
                  const balanceDue = Math.max(
                    0,
                    Number(inv.grandTotal || 0) - Number(inv.paidAmount || 0)
                  );
                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-950 dark:text-zinc-50 text-[13px]">
                          {inv.title}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500 mt-0.5 flex flex-wrap items-center gap-2">
                          <span>{inv.invoiceNumber}</span>
                          {inv.transactionReference && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              Ref: {inv.transactionReference}
                            </span>
                          )}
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
                      <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-[13px] text-zinc-950 dark:text-zinc-50">
                          ₹{Number(inv.grandTotal || 0).toLocaleString("en-IN")}
                        </div>
                        {inv.paidAmount > 0 && inv.status !== "PAID" && inv.status !== "CANCELLED" && (
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Paid ₹{Number(inv.paidAmount).toLocaleString("en-IN")} · Due ₹
                            {balanceDue.toLocaleString("en-IN")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                            inv.status === "PAID"
                              ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20"
                              : inv.status === "OVERDUE"
                              ? "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/80 dark:border-red-500/20"
                              : inv.status === "PARTIALLY_PAID"
                              ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20"
                              : inv.status === "CANCELLED"
                              ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                              : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              inv.status === "PAID"
                                ? "bg-emerald-500"
                                : inv.status === "OVERDUE"
                                ? "bg-red-500"
                                : inv.status === "PARTIALLY_PAID"
                                ? "bg-blue-500"
                                : inv.status === "CANCELLED"
                                ? "bg-zinc-400"
                                : "bg-amber-500"
                            }`}
                          />
                          {inv.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={apiUrl(`/api/finance/${inv.id}/pdf`)}
                            download={`${inv.invoiceNumber}.pdf`}
                            className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs inline-flex items-center gap-1 transition-colors"
                            title="Download GST Tax Invoice PDF"
                          >
                            <Download className="w-3 h-3 text-zinc-500" />
                            <span>PDF</span>
                          </a>

                          {inv.status !== "CANCELLED" && (
                            <button
                              type="button"
                              disabled={updatingId === inv.id}
                              onClick={() => openPaymentSheet(inv)}
                              className={`h-7 px-2.5 rounded-md font-medium text-xs transition-colors inline-flex items-center gap-1 ${
                                inv.status === "PAID"
                                  ? "border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
                              }`}
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>{inv.status === "PAID" ? "Receipt" : "Record Payment"}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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
