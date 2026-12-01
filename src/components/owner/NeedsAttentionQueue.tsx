"use client";

import React, { useState, useEffect } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { apiUrl } from "@/lib/config";

export function NeedsAttentionQueue() {
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchExceptions = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(apiUrl("/api/exceptions"));
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setExceptions(json.data);
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };

    fetchExceptions();
    const interval = setInterval(fetchExceptions, 30_000);
    return () => clearInterval(interval);
  }, []);

  const getSeverityBadge = (severity?: string) => {
    const s = (severity || "").toUpperCase();
    if (s === "HIGH" || s === "CRITICAL") {
      return "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/80 dark:border-red-500/20";
    }
    if (s === "MEDIUM") {
      return "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20";
    }
    return "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700";
  };

  return (
    <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Needs Attention
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Operational exceptions requiring review or approval.
          </p>
        </div>
        <span
          className={`text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md border ${
            exceptions.length > 0
              ? "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/80 dark:border-red-500/20"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
          }`}
        >
          {exceptions.length} {exceptions.length === 1 ? "item" : "items"}
        </span>
      </div>

      {loading ? (
        <div className="p-6 space-y-2.5">
          <div className="h-12 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          <div className="h-12 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
        </div>
      ) : exceptions.length === 0 ? (
        <div className="p-8 text-center space-y-1.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">All clear</div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            No pending early punch-out requests, overdue invoices, or blocked escalations.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
          {exceptions.map((item) => (
            <div
              key={item.id}
              className="px-4 py-3.5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${getSeverityBadge(
                      item.severity
                    )}`}
                  >
                    {item.severity}
                  </span>
                  <h3 className="font-medium text-[13px] text-zinc-950 dark:text-zinc-50 truncate">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {item.description}
                </p>
                <div className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5 tabular-nums">
                  <span>{item.project}</span>
                  <span>·</span>
                  <span>{item.time}</span>
                </div>
              </div>

              <Link
                href={item.actionHref || "/owner"}
                className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <span>{item.actionText || "Review"}</span>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
