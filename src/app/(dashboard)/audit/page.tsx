"use client";

import React, { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ShieldAlert,
  Clock,
  Search,
  RefreshCw,
  IndianRupee,
  Target,
  User,
  FolderKanban,
  FileCheck,
} from "lucide-react";
import { apiUrl } from "@/lib/config";

interface AuditEventRow {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  actor: string;
  actorEmail: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

function getEntityIcon(entityType: string) {
  switch (entityType) {
    case "INVOICE":
    case "QUOTE":
      return <IndianRupee className="w-4 h-4 text-emerald-500" />;
    case "LEAD":
      return <Target className="w-4 h-4 text-rose-500" />;
    case "PROJECT":
    case "PROJECT_DOCUMENT":
    case "TASK":
      return <FolderKanban className="w-4 h-4 text-blue-500" />;
    case "KYC":
      return <FileCheck className="w-4 h-4 text-amber-500" />;
    default:
      return <User className="w-4 h-4 text-sky-500" />;
  }
}

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entityType, setEntityType] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchAuditEvents = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: "30",
        entityType,
      });
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(apiUrl(`/api/audit?${params.toString()}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load audit log");
      }
      setEvents(Array.isArray(json.data) ? json.data : []);
      setTotal(json.pagination?.total ?? 0);
      setTotalPages(json.pagination?.totalPages ?? 1);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load audit events");
    } finally {
      setLoading(false);
    }
  }, [page, entityType, search]);

  useEffect(() => {
    fetchAuditEvents();
  }, [fetchAuditEvents]);

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        title="Audit & Activity Stream"
        description="Immutable event chronology tracking business, security, KYC, project, financial, and team changes."
        badge="IMMUTABLE HISTORY"
        icon={<ShieldAlert className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
      />

      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              System Activity Feed
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {total} recorded system events.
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
                placeholder="Search actor, event, metadata..."
                className="pl-8 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold outline-none focus:border-blue-500"
            >
              <option value="ALL">All Entities</option>
              <option value="USER">Users &amp; Auth</option>
              <option value="EMPLOYEE">Employees</option>
              <option value="ATTENDANCE">Attendance</option>
              <option value="LEAVE_REQUEST">Leave Requests</option>
              <option value="KYC">KYC</option>
              <option value="LEAD">Leads</option>
              <option value="CLIENT">Clients</option>
              <option value="CLIENT_WEBSITE">Client Websites</option>
              <option value="PROJECT">Projects</option>
              <option value="PROJECT_DOCUMENT">Scope &amp; Docs</option>
              <option value="CHANGE_REQUEST">Change Requests</option>
              <option value="CLIENT_APPROVAL">Client Sign-Offs</option>
              <option value="PORTAL_TOKEN">Portal Tokens</option>
              <option value="INVOICE">Invoices</option>
              <option value="QUOTE">Quotes</option>
              <option value="SYSTEM_SETTING">Settings</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={fetchAuditEvents}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 text-center text-xs text-zinc-500">
            No audit events recorded matching your filters yet.
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((evt) => (
              <div
                key={evt.id}
                className="p-5 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40 transition-all space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      {getEntityIcon(evt.entityType)}
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/20">
                      {evt.eventType}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {evt.entityType}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    {new Date(evt.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                  Actor: <strong className="text-zinc-900 dark:text-zinc-100">{evt.actor}</strong>
                  {evt.actorRole ? ` (${evt.actorRole})` : ""} • Target ID:{" "}
                  <strong className="text-blue-600 dark:text-blue-400 font-mono">
                    {evt.entityId.slice(0, 12)}
                  </strong>
                </div>

                {evt.details && (
                  <div className="p-3 rounded-xl bg-white/60 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 font-mono leading-relaxed break-all">
                    {evt.details}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs">
            <span className="text-zinc-500 font-mono">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 font-semibold"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 font-semibold"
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
