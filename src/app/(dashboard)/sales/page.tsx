"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  TrendingUp,
  PhoneCall,
  Plus,
  Target,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  MessageCircle,
  AlertCircle,
  RefreshCw,
  Award,
  Kanban,
  Check,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import {
  STAGE_META,
  SOURCE_LABELS,
  SalesRepOption,
  formatINR,
  formatCompactINR,
  buildWhatsAppUrl,
  getPriorityBadgeClass,
} from "@/lib/salesHelpers";
import {
  CompleteFollowupModal,
  CreateLeadSheet,
  FollowupModalTarget,
} from "@/components/sales/SalesModals";

interface SalesOverviewData {
  scope: "COMPANY" | "PERSONAL";
  kpis: {
    pipelineValue: number;
    weightedForecast: number;
    activeDealsCount: number;
    hotDealsCount: number;
    overdueFollowupsCount: number;
    todayFollowupsCount: number;
    wonThisMonthValue: number;
    wonThisMonthCount: number;
    winRate: number;
    avgDealCycleDays: number;
    staleDealsCount: number;
  };
  funnel: Array<{
    stage: string;
    count: number;
    value: number;
    weightedValue: number;
  }>;
  sourceBreakdown: Array<{
    source: string;
    total: number;
    won: number;
    winRate: number;
    pipelineValue: number;
    wonValue: number;
  }>;
  lostReasonsBreakdown: Array<{
    reason: string;
    count: number;
    value: number;
  }>;
  priorityQueue: Array<{
    id: string;
    leadId: string;
    leadNumber: string;
    clientName: string;
    contactPerson: string;
    phone: string;
    whatsapp: string | null;
    leadStage: string;
    communicationType: string;
    notes: string;
    scheduledAt: string;
    status: "OVERDUE" | "TODAY" | "UPCOMING";
    salespersonName: string;
  }>;
  staleLeads: Array<{
    id: string;
    leadNumber: string;
    clientName: string;
    contactPerson: string;
    stage: string;
    priority: string;
    leadValue: number;
    daysIdle: number;
    assignedSales: string;
  }>;
  teamLeaderboard: Array<{
    id: string;
    name: string;
    designation: string;
    activeDeals: number;
    pipelineValue: number;
    weightedForecast: number;
    wonThisMonthCount: number;
    wonThisMonthValue: number;
    totalWon: number;
    totalLost: number;
    winRate: number;
    overdueFollowups: number;
  }> | null;
  assignableReps: SalesRepOption[];
}

export default function SalesCommandCenterPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<SalesOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<FollowupModalTarget | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/sales/overview"), { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Unable to load sales overview.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading sales command center.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const kpis = data?.kpis;
  const maxFunnelValue = Math.max(
    1,
    ...(data?.funnel || []).map((f) => Math.max(f.value, f.count > 0 ? 1 : 0))
  );
  const dueFollowupsTotal =
    (kpis?.overdueFollowupsCount || 0) + (kpis?.todayFollowupsCount || 0);

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Sales Command Center"
        description={
          data?.scope === "PERSONAL"
            ? "Your personal pipeline forecast, priority follow-ups, stale deals, and monthly conversions."
            : "Company-wide revenue pipeline, weighted forecast, follow-up SLA queue, and team performance."
        }
        badge={data?.scope === "PERSONAL" ? "MY PIPELINE" : "SALES OVERVIEW"}
        icon={<Target className="w-6 h-6 text-zinc-900 dark:text-zinc-100" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/sales/followups"
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-2"
            >
              <PhoneCall className="w-3.5 h-3.5 text-zinc-500" />
              <span>Follow-ups</span>
              {dueFollowupsTotal > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold tabular-nums">
                  {dueFollowupsTotal}
                </span>
              )}
            </Link>
            <Link
              href="/leads"
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-2"
            >
              <Kanban className="w-3.5 h-3.5 text-zinc-500" />
              <span>Lead Pipeline</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsAddLeadOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-xs transition-colors inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Lead</span>
            </button>
          </div>
        }
      />

      {/* Error State */}
      {error && !loading && (
        <div className="p-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-rose-800 dark:text-rose-200 font-medium">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchOverview}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 hover:bg-rose-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse p-5"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-80 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
            <div className="lg:col-span-5 h-80 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
          </div>
        </div>
      )}

      {/* Populated Command Center */}
      {data && kpis && (
        <>
          {/* 5 Actionable Clickable KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Link
              href="/leads"
              className="group bg-white dark:bg-[#111113] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Active Pipeline
                </span>
                <TrendingUp className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {formatCompactINR(kpis.pipelineValue)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Weighted: <span className="font-semibold text-zinc-700 dark:text-zinc-300">{formatCompactINR(kpis.weightedForecast)}</span> · {kpis.activeDealsCount} deals
              </div>
            </Link>

            <Link
              href={
                kpis.overdueFollowupsCount > 0
                  ? "/sales/followups?status=OVERDUE"
                  : "/sales/followups?status=TODAY"
              }
              className="group bg-white dark:bg-[#111113] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Follow-ups Due
                </span>
                <PhoneCall className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
              </div>
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  kpis.overdueFollowupsCount > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-zinc-900 dark:text-zinc-100"
                }`}
              >
                {dueFollowupsTotal}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span className={kpis.overdueFollowupsCount > 0 ? "text-rose-600 dark:text-rose-400 font-semibold" : ""}>
                  {kpis.overdueFollowupsCount} overdue
                </span>{" "}
                · {kpis.todayFollowupsCount} today
              </div>
            </Link>

            <Link
              href="/leads?stage=WON"
              className="group bg-white dark:bg-[#111113] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Won This Month
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCompactINR(kpis.wonThisMonthValue)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {kpis.wonThisMonthCount} {kpis.wonThisMonthCount === 1 ? "deal" : "deals"} closed (IST)
              </div>
            </Link>

            <Link
              href="/leads"
              className="group bg-white dark:bg-[#111113] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Win Rate
                </span>
                <Award className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {kpis.winRate}%
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Avg close cycle: {kpis.avgDealCycleDays}d
              </div>
            </Link>

            <Link
              href="/leads?staleOnly=true"
              className="group bg-white dark:bg-[#111113] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Stale Deals (&gt;5d)
                </span>
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  kpis.staleDealsCount > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-zinc-900 dark:text-zinc-100"
                }`}
              >
                {kpis.staleDealsCount}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                No update or scheduled call
              </div>
            </Link>
          </div>

          {/* Main Split Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column (7 cols): Priority Queue + Pipeline Funnel */}
            <div className="lg:col-span-7 space-y-6">
              {/* Priority Follow-ups Queue */}
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Priority Follow-up Queue
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Overdue and upcoming calls requiring action.
                    </p>
                  </div>
                  <Link
                    href="/sales/followups"
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>View All</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {data.priorityQueue.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      All caught up on scheduled follow-ups
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Open any lead in your pipeline to schedule the next touchpoint.
                    </p>
                    <Link
                      href="/leads"
                      className="inline-flex items-center gap-1.5 mt-2 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
                    >
                      Open Lead Pipeline
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {data.priorityQueue.map((item) => {
                      const waUrl = buildWhatsAppUrl(
                        item.whatsapp || item.phone,
                        `Hi ${item.contactPerson.split(" ")[0]}, following up from Emperor Smart Solutions regarding ${item.clientName}.`
                      );
                      return (
                        <div
                          key={item.id}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                  item.status === "OVERDUE"
                                    ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                                    : item.status === "TODAY"
                                    ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                                    : "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700"
                                }`}
                              >
                                {item.status}
                              </span>
                              <Link
                                href={`/leads/${item.leadId}`}
                                className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                              >
                                {item.clientName}
                              </Link>
                              <span className="font-mono text-[10px] text-zinc-400">
                                {item.leadNumber}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {item.contactPerson} · {item.communicationType} ·{" "}
                              {new Date(item.scheduledAt).toLocaleString("en-IN", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                              {item.notes ? ` — ${item.notes}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.phone && (
                              <a
                                href={`tel:${item.phone}`}
                                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                title={`Call ${item.phone}`}
                              >
                                <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              </a>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                                title="Message on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCompleteTarget({
                                  id: item.id,
                                  leadId: item.leadId,
                                  clientName: item.clientName,
                                  contactPerson: item.contactPerson,
                                  communicationType: item.communicationType,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Log Outcome</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pipeline Funnel & Weighted Forecast */}
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Pipeline Funnel &amp; Weighted Forecast
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Click any stage to filter your pipeline.
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">
                    Weighted: {formatINR(kpis.weightedForecast)}
                  </span>
                </div>

                <div className="space-y-3">
                  {data.funnel.map((row) => {
                    const meta = STAGE_META[row.stage] || STAGE_META.NEW;
                    const widthPct =
                      row.value > 0
                        ? Math.max(4, Math.round((row.value / maxFunnelValue) * 100))
                        : row.count > 0
                        ? 4
                        : 0;
                    return (
                      <Link
                        key={row.stage}
                        href={`/leads?stage=${row.stage}`}
                        className="block group"
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                            <span className="font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                              {meta.label}
                            </span>
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              ({row.count}) · {meta.weightPct}%
                            </span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatINR(row.value)}
                            </span>
                            {row.stage !== "WON" && row.stage !== "LOST" && (
                              <span className="text-[11px] text-zinc-400 hidden sm:inline">
                                wtd {formatCompactINR(row.weightedValue)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${meta.barClass}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column (5 cols): Stale Deals + Sources ROI + Lost Reasons */}
            <div className="lg:col-span-5 space-y-6">
              {/* Stale Deals Needing Attention */}
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Stale Deals Needing Follow-up
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Open deals idle for 5+ days without a future touchpoint.
                    </p>
                  </div>
                  <Link
                    href="/leads?staleOnly=true"
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Filter
                  </Link>
                </div>

                {data.staleLeads.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No stale deals right now. Every active prospect has recent activity or a scheduled follow-up.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {data.staleLeads.map((lead) => {
                      const stageMeta = STAGE_META[lead.stage] || STAGE_META.NEW;
                      return (
                        <Link
                          key={lead.id}
                          href={`/leads/${lead.id}`}
                          className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {lead.clientName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${getPriorityBadgeClass(
                                  lead.priority
                                )}`}
                              >
                                {lead.priority}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                              <span>{stageMeta.shortLabel}</span>
                              <span>·</span>
                              <span className="tabular-nums font-medium">
                                {formatCompactINR(lead.leadValue)}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0">
                            {lead.daysIdle}d idle
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lead Sources ROI */}
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Lead Sources Performance
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Acquisition channels ranked by lead volume and close rate.
                  </p>
                </div>

                {data.sourceBreakdown.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500">
                    No lead source records yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-zinc-50 dark:bg-zinc-900/60 text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Source</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Leads</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Won</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Pipeline</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {data.sourceBreakdown.map((src) => (
                          <tr
                            key={src.source}
                            className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                              <Link
                                href={`/leads?source=${src.source}`}
                                className="hover:text-blue-600 dark:hover:text-blue-400"
                              >
                                {SOURCE_LABELS[src.source] || src.source}
                              </Link>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-zinc-600 dark:text-zinc-300">
                              {src.total}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                              {src.won} ({src.winRate}%)
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatCompactINR(src.pipelineValue + src.wonValue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Lost Reasons Breakdown */}
              <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Closed-Lost Reasons
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Why deals exited the pipeline.
                  </p>
                </div>

                {data.lostReasonsBreakdown.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    No closed-lost deals recorded.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.lostReasonsBreakdown.slice(0, 5).map((item) => (
                      <div
                        key={item.reason}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-zinc-100 dark:border-zinc-800/70 last:border-0"
                      >
                        <span className="text-zinc-700 dark:text-zinc-300 truncate font-medium">
                          {item.reason}
                        </span>
                        <span className="text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {item.count} · {formatCompactINR(item.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Manager-Only Team Sales Leaderboard (null for SALES reps — Private Per Rep) */}
          {data.teamLeaderboard && data.teamLeaderboard.length > 0 && (
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-zinc-500" />
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Team Sales Leaderboard
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Visible only to Owner &amp; authorized Leads managers. Click a rep to inspect their pipeline.
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/60 text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Salesperson</th>
                      <th className="px-4 py-3 font-semibold text-right">Active Deals</th>
                      <th className="px-4 py-3 font-semibold text-right">Active Pipeline</th>
                      <th className="px-4 py-3 font-semibold text-right">Weighted Forecast</th>
                      <th className="px-4 py-3 font-semibold text-right">Won This Month</th>
                      <th className="px-4 py-3 font-semibold text-right">Win Rate</th>
                      <th className="px-5 py-3 font-semibold text-right">Overdue Calls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {data.teamLeaderboard.map((rep) => (
                      <tr
                        key={rep.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="px-5 py-3">
                          {rep.id !== "unassigned" ? (
                            <Link
                              href={`/leads?assigneeId=${rep.id}`}
                              className="font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              {rep.name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-zinc-500">{rep.name}</span>
                          )}
                          <div className="text-[11px] text-zinc-400">{rep.designation}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                          {rep.activeDeals}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                          {formatINR(rep.pipelineValue)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-600 dark:text-zinc-400">
                          {formatINR(rep.weightedForecast)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatINR(rep.wonThisMonthValue)}{" "}
                          <span className="text-[11px] font-normal text-zinc-400">
                            ({rep.wonThisMonthCount})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                          {rep.winRate}%
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums">
                          {rep.overdueFollowups > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold">
                              {rep.overdueFollowups}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <CreateLeadSheet
        isOpen={isAddLeadOpen}
        onClose={() => setIsAddLeadOpen(false)}
        salesReps={data?.assignableReps || []}
        onCreated={(created) => {
          showToast(`Lead "${created.clientName}" added to pipeline`, "success");
          fetchOverview();
        }}
      />

      <CompleteFollowupModal
        target={completeTarget}
        onClose={() => setCompleteTarget(null)}
        onCompleted={() => {
          showToast("Follow-up logged successfully", "success");
          fetchOverview();
        }}
      />
    </div>
  );
}
