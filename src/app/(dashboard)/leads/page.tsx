"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Target,
  Plus,
  FileSpreadsheet,
  Search,
  LayoutGrid,
  Table2,
  BarChart3,
  PhoneCall,
  MessageCircle,
  Pencil,
  Trash,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LeadPipelineBoard, Lead } from "@/components/sales/LeadPipelineBoard";
import { EditLeadModal } from "@/components/sales/EditLeadModal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DataImportModal } from "@/components/ui/DataImportModal";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import {
  STAGE_LIST,
  STAGE_META,
  LEAD_SOURCES,
  SOURCE_LABELS,
  SalesRepOption,
  formatINR,
  getPriorityBadgeClass,
  buildWhatsAppUrl,
} from "@/lib/salesHelpers";
import {
  CreateLeadSheet,
  LostReasonModal,
  ConversionSuccessSheet,
  ConversionResultData,
} from "@/components/sales/SalesModals";

function LeadsWorkspaceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { showToast } = useToast();

  const isOwner = session?.user?.role === "OWNER";

  // URL-synced filters
  const initialView = searchParams.get("view") === "table" ? "table" : "kanban";
  const [viewMode, setViewMode] = useState<"kanban" | "table">(initialView);
  const [searchInput, setSearchInput] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || "");
  const [stageFilter, setStageFilter] = useState(searchParams.get("stage") || "ALL");
  const [priorityFilter, setPriorityFilter] = useState(searchParams.get("priority") || "ALL");
  const [sourceFilter, setSourceFilter] = useState(searchParams.get("source") || "ALL");
  const [assigneeFilter, setAssigneeFilter] = useState(searchParams.get("assigneeId") || "ALL");
  const [staleOnly, setStaleOnly] = useState(searchParams.get("staleOnly") === "true");
  const [sortSpec, setSortSpec] = useState(
    `${searchParams.get("sort") || "createdAt"}:${searchParams.get("order") || "desc"}`
  );
  const [page, setPage] = useState(Math.max(1, Number(searchParams.get("page")) || 1));

  // Data state
  const [leads, setLeads] = useState<Lead[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRepOption[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals & sheets
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [lostModalLead, setLostModalLead] = useState<Lead | null>(null);
  const [isSavingLost, setIsSavingLost] = useState(false);
  const [conversionResult, setConversionResult] = useState<ConversionResultData | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteLeadId, setDeleteLeadId] = useState<string | null>(null);
  const [convertTableLead, setConvertTableLead] = useState<Lead | null>(null);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedDuplicates: number;
    failedCount: number;
  } | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync filters into URL without triggering scroll jump
  useEffect(() => {
    const [sortField, sortOrder] = sortSpec.split(":");
    const params = new URLSearchParams();
    if (viewMode !== "kanban") params.set("view", viewMode);
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (stageFilter !== "ALL") params.set("stage", stageFilter);
    if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
    if (sourceFilter !== "ALL") params.set("source", sourceFilter);
    if (assigneeFilter !== "ALL") params.set("assigneeId", assigneeFilter);
    if (staleOnly) params.set("staleOnly", "true");
    if (sortField && sortField !== "createdAt") params.set("sort", sortField);
    if (sortOrder && sortOrder !== "desc") params.set("order", sortOrder);
    if (page > 1) params.set("page", String(page));

    const qs = params.toString();
    router.replace(qs ? `/leads?${qs}` : "/leads", { scroll: false });
  }, [
    viewMode,
    debouncedSearch,
    stageFilter,
    priorityFilter,
    sourceFilter,
    assigneeFilter,
    staleOnly,
    sortSpec,
    page,
    router,
  ]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sortField, sortOrder] = sortSpec.split(":");
      const limit = viewMode === "kanban" ? 100 : 25;
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sort: sortField || "createdAt",
        order: sortOrder || "desc",
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (stageFilter !== "ALL") params.set("stage", stageFilter);
      if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
      if (sourceFilter !== "ALL") params.set("source", sourceFilter);
      if (assigneeFilter !== "ALL") params.set("assigneeId", assigneeFilter);
      if (staleOnly) params.set("staleOnly", "true");

      const res = await fetch(apiUrl(`/api/leads?${params.toString()}`), {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to load leads");
        return;
      }
      setLeads(json.data || []);
      if (Array.isArray(json.salesReps)) setSalesReps(json.salesReps);
      if (json.pagination) setPagination(json.pagination);
    } catch {
      setError("Network error while loading leads");
    } finally {
      setLoading(false);
    }
  }, [
    viewMode,
    page,
    debouncedSearch,
    stageFilter,
    priorityFilter,
    sourceFilter,
    assigneeFilter,
    staleOnly,
    sortSpec,
  ]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const updateLeadStageApi = async (
    leadId: string,
    newStage: string,
    lostReason?: string
  ) => {
    setLeads((prev) =>
      prev.map((l) =>
        l.id === leadId
          ? {
              ...l,
              stage: newStage,
              lostReason: newStage === "LOST" ? lostReason || l.lostReason : null,
            }
          : l
      )
    );
    try {
      const payload: Record<string, unknown> = { stage: newStage };
      if (newStage === "LOST" && lostReason) payload.lostReason = lostReason;
      if (newStage !== "LOST") payload.lostReason = null;

      const res = await fetch(apiUrl(`/api/leads/${leadId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error || "Failed to update lead stage", "error");
        fetchLeads();
      } else {
        showToast(
          `Moved lead to ${STAGE_META[newStage]?.label || newStage}`,
          "success"
        );
      }
    } catch {
      showToast("Network error updating stage", "error");
      fetchLeads();
    }
  };

  const handleConfirmLostReason = async (reason: string) => {
    if (!lostModalLead) return;
    setIsSavingLost(true);
    try {
      await updateLeadStageApi(lostModalLead.id, "LOST", reason);
      setLostModalLead(null);
    } finally {
      setIsSavingLost(false);
    }
  };

  const deleteLeadApi = async (leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    try {
      const res = await fetch(apiUrl(`/api/leads/${leadId}`), { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error || "Failed to delete lead", "error");
        fetchLeads();
      } else {
        showToast("Lead permanently deleted", "success");
        fetchLeads();
      }
    } catch {
      showToast("Network error while deleting", "error");
      fetchLeads();
    }
  };

  const convertLeadToClientApi = async (leadId: string) => {
    try {
      const res = await fetch(apiUrl(`/api/leads/${leadId}/convert`), {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setConversionResult({
          alreadyConverted: json.alreadyConverted,
          client: json.data.client,
          project: json.data.project,
          portalToken: json.data.portalToken,
        });
        showToast(
          json.alreadyConverted
            ? "Lead is already converted"
            : `Converted "${json.data.client?.companyName || "Client"}" successfully`,
          "success"
        );
        fetchLeads();
      } else {
        showToast(json.error || "Failed to convert lead", "error");
      }
    } catch {
      showToast("Network error converting lead", "error");
    }
  };

  const handleImportData = async (rows: Record<string, unknown>[]) => {
    const res = await fetch(apiUrl("/api/leads/import"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leads: rows }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || "Bulk import failed");
    }
    const summary = json.data as {
      importedCount: number;
      skippedDuplicates: number;
      failedCount: number;
    };
    setImportSummary(summary);
    showToast(
      `Imported ${summary.importedCount} leads (${summary.skippedDuplicates} duplicates skipped, ${summary.failedCount} invalid)`,
      summary.importedCount > 0 ? "success" : "info"
    );
    setPage(1);
    fetchLeads();
  };

  const hasActiveFilters =
    !!debouncedSearch ||
    stageFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    sourceFilter !== "ALL" ||
    assigneeFilter !== "ALL" ||
    staleOnly;

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStageFilter("ALL");
    setPriorityFilter("ALL");
    setSourceFilter("ALL");
    setAssigneeFilter("ALL");
    setStaleOnly(false);
    setSortSpec("createdAt:desc");
    setPage(1);
  };

  const pageTotalValue = leads.reduce((sum, l) => sum + Number(l.leadValue || 0), 0);
  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endIdx = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Sales Pipeline & Leads"
        description="Search, filter, advance deals across stages, import CSV lists, and convert won prospects."
        badge="LEAD PIPELINE"
        icon={<Target className="w-6 h-6 text-zinc-900 dark:text-zinc-100" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/sales"
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
            >
              <BarChart3 className="w-3.5 h-3.5 text-zinc-500" />
              <span>Sales Overview</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-xs transition-colors inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Lead</span>
            </button>
          </div>
        }
      />

      {/* Import Result Banner */}
      {importSummary && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Import complete: <strong>{importSummary.importedCount}</strong> added,{" "}
              <strong>{importSummary.skippedDuplicates}</strong> duplicates skipped,{" "}
              <strong>{importSummary.failedCount}</strong> invalid rows.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setImportSummary(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & View Switcher Toolbar */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search company, contact, LEAD code, phone, email..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>

          {/* Selectors */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by stage"
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Stages</option>
              {STAGE_LIST.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Priorities</option>
              <option value="HOT">HOT</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>

            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s] || s}
                </option>
              ))}
            </select>

            {salesReps.length > 0 && (
              <select
                aria-label="Filter by salesperson"
                value={assigneeFilter}
                onChange={(e) => {
                  setAssigneeFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-blue-600"
              >
                <option value="ALL">All Reps</option>
                {salesReps.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                setStaleOnly((v) => !v);
                setPage(1);
              }}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
                staleOnly
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                  : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Stale &gt;5d</span>
            </button>

            <select
              aria-label="Sort leads"
              value={sortSpec}
              onChange={(e) => {
                setSortSpec(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-blue-600"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="leadValue:desc">Highest Value</option>
              <option value="nextFollowupAt:asc">Next Follow-up</option>
              <option value="updatedAt:desc">Recently Updated</option>
            </select>

            {/* View Switcher */}
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => {
                  setViewMode("kanban");
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "kanban"
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kanban</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("table");
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "table"
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>
              Showing <strong className="text-zinc-800 dark:text-zinc-200">{startIdx}–{endIdx}</strong> of{" "}
              <strong className="text-zinc-800 dark:text-zinc-200">{pagination.total}</strong> leads
            </span>
            <span>·</span>
            <span>
              Visible Value:{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {formatINR(pageTotalValue)}
              </strong>
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && !loading && (
        <div className="p-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-rose-800 dark:text-rose-200 font-medium">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchLeads}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </div>
        ) : leads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {hasActiveFilters ? "No leads match these filters" : "No leads in your pipeline yet"}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {hasActiveFilters
                ? "Try adjusting your stage, priority, or search terms."
                : "Create your first prospect or import an existing spreadsheet."}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                New Lead
              </button>
            </div>
          </div>
        ) : viewMode === "kanban" ? (
          <div className="p-4 sm:p-5">
            <LeadPipelineBoard
              leads={leads}
              salesReps={salesReps}
              updateLeadStageApi={updateLeadStageApi}
              onRequestMarkLost={(lead) => setLostModalLead(lead)}
              convertLeadToClientApi={convertLeadToClientApi}
              deleteLeadApi={isOwner ? deleteLeadApi : undefined}
              onLeadUpdated={(updatedLead) => {
                setLeads((prev) =>
                  prev.map((l) => (l.id === updatedLead.id ? updatedLead : l))
                );
                fetchLeads();
              }}
            />
          </div>
        ) : (
          /* Dense Data Table View */
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 dark:bg-zinc-900/60 text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Lead &amp; Company</th>
                  <th className="px-4 py-3 font-semibold">Stage</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold text-right">Deal Value</th>
                  <th className="px-4 py-3 font-semibold">Owner &amp; Follow-up</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {leads.map((lead) => {
                  const isActive = lead.stage !== "WON" && lead.stage !== "LOST";
                  const isStale = isActive && (lead.daysIdle || 0) >= 5;
                  const waUrl = buildWhatsAppUrl(
                    lead.whatsapp || lead.phone,
                    `Hi ${lead.contactPerson.split(" ")[0]}, following up from Emperor Smart Solutions regarding ${lead.clientName}.`
                  );
                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <td className="px-4 py-3 max-w-[280px]">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/leads/${lead.id}`}
                            className="font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                          >
                            {lead.clientName}
                          </Link>
                          <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                            {lead.leadNumber}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="truncate">{lead.contactPerson}</span>
                          {lead.source && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px]">
                              {SOURCE_LABELS[lead.source] || lead.source}
                            </span>
                          )}
                          {isStale && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold">
                              {lead.daysIdle}d idle
                            </span>
                          )}
                          {lead.hasOverdueFollowup && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold">
                              Overdue
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <select
                          aria-label={`Change stage for ${lead.clientName}`}
                          value={lead.stage}
                          onChange={(e) => {
                            const next = e.target.value;
                            if (next === "LOST") {
                              setLostModalLead(lead);
                            } else {
                              updateLeadStageApi(lead.id, next);
                            }
                          }}
                          className={`text-[11px] font-semibold rounded-md px-2 py-1 border outline-none cursor-pointer ${
                            STAGE_META[lead.stage]?.badgeClass || STAGE_META.NEW.badgeClass
                          }`}
                        >
                          {STAGE_LIST.map((s) => (
                            <option
                              key={s.id}
                              value={s.id}
                              className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                            >
                              {s.label}
                            </option>
                          ))}
                        </select>
                        {lead.stage === "LOST" && lead.lostReason && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 truncate max-w-[140px]">
                            {lead.lostReason}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${getPriorityBadgeClass(
                            lead.leadPriority
                          )}`}
                        >
                          {lead.leadPriority}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatINR(lead.leadValue)}
                        </div>
                        {(lead.quotesCount || 0) > 0 && (
                          <div className="inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 mt-0.5">
                            <FileText className="w-2.5 h-2.5" />
                            <span>{lead.quotesCount} quotes</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[140px]">
                          {lead.assignedSales}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {lead.nextFollowupDate
                            ? new Date(lead.nextFollowupDate).toLocaleDateString("en-IN", {
                                month: "short",
                                day: "numeric",
                              })
                            : "No follow-up"}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {lead.stage === "WON" &&
                            (lead.convertedClientId ? (
                              <Link
                                href={`/clients/${lead.convertedClientId}`}
                                className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold"
                              >
                                Client
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConvertTableLead(lead)}
                                className="px-2 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold"
                              >
                                Convert
                              </button>
                            ))}
                          {lead.phone && (
                            <a
                              href={`tel:${lead.phone}`}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-emerald-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              title={`Call ${lead.phone}`}
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-md text-zinc-500 hover:text-emerald-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingLead(lead)}
                            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            title="Edit lead"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            href={`/leads/${lead.id}`}
                            className="p-1.5 rounded-md text-zinc-500 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            title="Open Lead 360"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => setDeleteLeadId(lead.id)}
                              className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Delete lead"
                            >
                              <Trash className="w-3.5 h-3.5" />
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

        {/* Server Pagination Footer */}
        {pagination.totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between text-xs">
            <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 font-semibold disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 font-semibold disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals & Sheets */}
      <CreateLeadSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        salesReps={salesReps}
        onCreated={(created) => {
          showToast(`Lead "${created.clientName}" created`, "success");
          fetchLeads();
        }}
      />

      <LostReasonModal
        isOpen={!!lostModalLead}
        leadName={lostModalLead?.clientName || ""}
        isSubmitting={isSavingLost}
        onClose={() => setLostModalLead(null)}
        onConfirm={handleConfirmLostReason}
      />

      <ConversionSuccessSheet
        result={conversionResult}
        onClose={() => setConversionResult(null)}
      />

      <DataImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportData}
        title="Import Sales Leads (CSV / XLSX)"
      />

      <EditLeadModal
        isOpen={!!editingLead}
        lead={editingLead}
        salesReps={salesReps}
        onClose={() => setEditingLead(null)}
        onSuccess={(updated) => {
          showToast(`Lead "${updated.clientName}" updated`, "success");
          setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
          fetchLeads();
        }}
      />

      <ConfirmModal
        isOpen={!!deleteLeadId}
        onClose={() => setDeleteLeadId(null)}
        onConfirm={() => {
          if (deleteLeadId) deleteLeadApi(deleteLeadId);
        }}
        title="Delete Lead"
        message="Permanently delete this lead and all associated follow-ups? This cannot be undone."
        confirmText="Delete Lead"
        isDestructive={true}
      />

      <ConfirmModal
        isOpen={!!convertTableLead}
        onClose={() => setConvertTableLead(null)}
        onConfirm={() => {
          if (convertTableLead) convertLeadToClientApi(convertTableLead.id);
        }}
        title="Convert Lead to Client"
        message={
          convertTableLead
            ? `Create a Client account, Project workspace, link quotes, and generate a 90-day Client Portal link for "${convertTableLead.clientName}"?`
            : ""
        }
        confirmText="Convert Now"
      />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pb-16">
          <div className="h-20 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
          <div className="h-96 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
        </div>
      }
    >
      <LeadsWorkspaceInner />
    </Suspense>
  );
}
