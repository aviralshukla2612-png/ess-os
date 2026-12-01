"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  PhoneCall,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  Phone,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";

interface FollowupItem {
  id: string;
  leadId: string;
  leadNumber: string;
  clientName: string;
  contactPerson: string;
  phone: string;
  communicationType: string;
  notes: string;
  scheduledAt: string;
  status: "OVERDUE" | "UPCOMING" | "COMPLETED";
  salespersonName: string;
}

export default function SalesFollowupsPage() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [followups, setFollowups] = useState<FollowupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [completingId, setCompletingId] = useState<string | null>(null);

  const fetchFollowups = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(
        apiUrl(`/api/sales/followups?status=${encodeURIComponent(statusFilter)}&limit=100`)
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load follow-ups");
      }
      setFollowups(Array.isArray(json.data) ? json.data : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load follow-up queue");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchFollowups();
  }, [fetchFollowups]);

  const handleMarkCompleted = async (item: FollowupItem) => {
    setCompletingId(item.id);
    try {
      const res = await fetch(apiUrl("/api/sales/followups"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: "COMPLETED" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update follow-up");
      }
      showToast("Follow-up marked COMPLETED.", "success");
      fetchFollowups();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to complete follow-up", "error");
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        title="Sales Follow-ups Scheduler"
        description={`Scheduled calls, WhatsApp check-ins, and meetings for ${session?.user?.name || "the sales team"}.`}
        badge={`${followups.length} SCHEDULED TASKS`}
        icon={<PhoneCall className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
      />

      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              Follow-up Queue
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Live scheduled follow-ups from your CRM leads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {["ALL", "OVERDUE", "UPCOMING", "COMPLETED"].map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                  statusFilter === st
                    ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-36 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={fetchFollowups}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : followups.length === 0 ? (
          <div className="p-10 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              No follow-ups in this view
            </p>
            <p className="text-xs text-zinc-500">
              Open any lead in the Sales Pipeline and schedule a follow-up call or meeting.
            </p>
            <Link
              href="/leads"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold"
            >
              <span>Go to Lead Pipeline</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {followups.map((f) => (
              <div
                key={f.id}
                className="p-6 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40 transition-all space-y-4 group"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <Link
                    href={`/leads/${f.leadId}`}
                    className="flex items-center gap-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
                  >
                    <h3 className="font-semibold text-base text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <span>{f.clientName}</span>
                      <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 font-sans">
                        ({f.contactPerson})
                      </span>
                    </h3>
                    <ArrowUpRight className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  </Link>

                  <span
                    className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                      f.status === "COMPLETED"
                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20"
                        : f.status === "OVERDUE"
                        ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20"
                        : "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20"
                    }`}
                  >
                    {f.status}
                  </span>
                </div>

                <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-3 font-mono">
                  <span>
                    Channel: <strong className="text-zinc-800 dark:text-zinc-200">{f.communicationType}</strong>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    Scheduled:{" "}
                    <strong className="text-blue-600 dark:text-blue-400">
                      {new Date(f.scheduledAt).toLocaleString("en-IN")}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>Owner: {f.salespersonName}</span>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {f.notes}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {f.phone && (
                    <>
                      <a
                        href={`tel:${f.phone}`}
                        className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center gap-2"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Contact</span>
                      </a>
                      <a
                        href={`https://wa.me/${f.phone.replace(/[^0-9]/g, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-2"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-zinc-400" />
                        <span>WhatsApp</span>
                      </a>
                    </>
                  )}

                  {f.status !== "COMPLETED" && (
                    <button
                      type="button"
                      disabled={completingId === f.id}
                      onClick={() => handleMarkCompleted(f)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{completingId === f.id ? "Updating..." : "Mark Completed"}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
