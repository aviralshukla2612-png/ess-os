"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  PhoneCall,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  Phone,
  MessageCircle,
  RefreshCw,
  AlertCircle,
  BarChart3,
  Kanban,
  Check,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import {
  STAGE_META,
  formatINR,
  buildWhatsAppUrl,
} from "@/lib/salesHelpers";
import {
  CompleteFollowupModal,
  FollowupModalTarget,
} from "@/components/sales/SalesModals";

interface FollowupItem {
  id: string;
  leadId: string;
  leadNumber: string;
  clientName: string;
  contactPerson: string;
  phone: string;
  whatsapp: string | null;
  projectScope: string;
  leadValue: number;
  leadStage: string;
  leadPriority: string;
  communicationType: string;
  notes: string;
  result: string;
  nextAction: string;
  scheduledAt: string;
  status: "OVERDUE" | "TODAY" | "UPCOMING" | "COMPLETED";
  salespersonName: string;
}

interface FollowupSummary {
  overdue: number;
  today: number;
  upcoming: number;
  completed: number;
}

const FILTER_TABS = ["ALL", "OVERDUE", "TODAY", "UPCOMING", "COMPLETED"] as const;

function FollowupsQueueInner() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();

  const initialStatus = searchParams.get("status") || "ALL";
  const [statusFilter, setStatusFilter] = useState(
    (FILTER_TABS as readonly string[]).includes(initialStatus) ? initialStatus : "ALL"
  );
  const [followups, setFollowups] = useState<FollowupItem[]>([]);
  const [summary, setSummary] = useState<FollowupSummary>({
    overdue: 0,
    today: 0,
    upcoming: 0,
    completed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completeTarget, setCompleteTarget] = useState<FollowupModalTarget | null>(null);

  const changeFilter = (next: string) => {
    setStatusFilter(next);
    router.replace(
      next === "ALL" ? "/sales/followups" : `/sales/followups?status=${next}`,
      { scroll: false }
    );
  };

  const fetchFollowups = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(
        apiUrl(`/api/sales/followups?status=${encodeURIComponent(statusFilter)}&limit=100`),
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load follow-ups");
      }
      setFollowups(Array.isArray(json.data) ? json.data : []);
      if (json.summary) setSummary(json.summary);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load follow-up queue");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchFollowups();
  }, [fetchFollowups]);

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Follow-ups Queue"
        description={`Scheduled calls, WhatsApp touchpoints, and demos for ${session?.user?.name || "your pipeline"}.`}
        badge="FOLLOW-UP SLA"
        icon={<PhoneCall className="w-6 h-6 text-zinc-900 dark:text-zinc-100" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/sales"
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 transition-colors inline-flex items-center gap-1.5"
            >
              <BarChart3 className="w-3.5 h-3.5 text-zinc-500" />
              <span>Sales Overview</span>
            </Link>
            <Link
              href="/leads"
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-xs transition-colors inline-flex items-center gap-1.5"
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Lead Pipeline</span>
            </Link>
          </div>
        }
      />

      {/* 4 Clickable Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => changeFilter("OVERDUE")}
          className={`text-left rounded-xl p-4 border transition-colors ${
            statusFilter === "OVERDUE"
              ? "bg-rose-50/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800"
              : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Overdue
          </div>
          <div
            className={`text-2xl font-semibold tabular-nums mt-1 ${
              summary.overdue > 0 ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-zinc-100"
            }`}
          >
            {summary.overdue}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">Needs immediate call</div>
        </button>

        <button
          type="button"
          onClick={() => changeFilter("TODAY")}
          className={`text-left rounded-xl p-4 border transition-colors ${
            statusFilter === "TODAY"
              ? "bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800"
              : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Due Today
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-1 text-zinc-900 dark:text-zinc-100">
            {summary.today}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">Scheduled today (IST)</div>
        </button>

        <button
          type="button"
          onClick={() => changeFilter("UPCOMING")}
          className={`text-left rounded-xl p-4 border transition-colors ${
            statusFilter === "UPCOMING"
              ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800"
              : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Upcoming
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-1 text-zinc-900 dark:text-zinc-100">
            {summary.upcoming}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">Pending future calls</div>
        </button>

        <button
          type="button"
          onClick={() => changeFilter("COMPLETED")}
          className={`text-left rounded-xl p-4 border transition-colors ${
            statusFilter === "COMPLETED"
              ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800"
              : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Completed
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {summary.completed}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">Logged with outcomes</div>
        </button>
      </div>

      {/* Main Queue Container */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Scheduled Interactions
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Log call outcomes and auto-schedule the next touchpoint in one step.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {FILTER_TABS.map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => changeFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  statusFilter === st
                    ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={fetchFollowups}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          ) : followups.length === 0 ? (
            <div className="p-10 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2.5">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                No follow-ups in this filter
              </p>
              <p className="text-xs text-zinc-500">
                Open any lead to schedule a call, WhatsApp check-in, or product demo.
              </p>
              <Link
                href="/leads"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
              >
                Open Lead Pipeline
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {followups.map((f) => {
                const stageMeta = STAGE_META[f.leadStage] || STAGE_META.NEW;
                const waUrl = buildWhatsAppUrl(
                  f.whatsapp || f.phone,
                  `Hi ${f.contactPerson.split(" ")[0]}, following up from Emperor Smart Solutions regarding ${f.clientName}.`
                );

                return (
                  <div
                    key={f.id}
                    className="p-4 sm:p-5 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Link
                          href={`/leads/${f.leadId}`}
                          className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1"
                        >
                          <span>{f.clientName}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
                        </Link>
                        <span className="text-xs text-zinc-500">({f.contactPerson})</span>
                        <span className="font-mono text-[10px] text-zinc-400">{f.leadNumber}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${stageMeta.badgeClass}`}
                        >
                          {stageMeta.shortLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatINR(f.leadValue)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2.5 py-0.5 rounded border ${
                            f.status === "COMPLETED"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                              : f.status === "OVERDUE"
                              ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                              : f.status === "TODAY"
                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                              : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                          }`}
                        >
                          {f.status}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-3">
                      <span>
                        Channel:{" "}
                        <strong className="text-zinc-900 dark:text-zinc-100">
                          {f.communicationType}
                        </strong>
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        <strong className="text-zinc-900 dark:text-zinc-100">
                          {new Date(f.scheduledAt).toLocaleString("en-IN", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </strong>
                      </span>
                      <span>·</span>
                      <span>Owner: {f.salespersonName}</span>
                    </div>

                    <div className="p-3 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                      <p>{f.notes || "Scheduled follow-up"}</p>
                      {f.result && (
                        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Outcome: {f.result}
                          {f.nextAction ? ` — ${f.nextAction}` : ""}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {f.phone && (
                        <a
                          href={`tel:${f.phone}`}
                          className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Call</span>
                        </a>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#111113] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-800 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>WhatsApp</span>
                        </a>
                      )}

                      {f.status !== "COMPLETED" ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCompleteTarget({
                              id: f.id,
                              leadId: f.leadId,
                              clientName: f.clientName,
                              contactPerson: f.contactPerson,
                              communicationType: f.communicationType,
                            })
                          }
                          className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Log Outcome &amp; Next Step</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 px-2">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CompleteFollowupModal
        target={completeTarget}
        onClose={() => setCompleteTarget(null)}
        onCompleted={() => {
          showToast("Follow-up outcome saved.", "success");
          fetchFollowups();
        }}
      />
    </div>
  );
}

export default function SalesFollowupsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pb-16">
          <div className="h-24 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
          <div className="h-80 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 animate-pulse" />
        </div>
      }
    >
      <FollowupsQueueInner />
    </Suspense>
  );
}
