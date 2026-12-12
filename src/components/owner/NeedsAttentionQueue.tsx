"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ArrowRight, CheckCircle2, Check, X as XIcon, RefreshCw, User } from "lucide-react";
import Link from "next/link";
import { apiUrl } from "@/lib/config";
import { useToast } from "@/components/ui/Toast";
import { getISTDateParts, getISTDateString } from "@/lib/attendance/dateUtils";

type ExceptionCategory = "ALL" | "APPROVALS" | "WEBSITES" | "FINANCE" | "PROJECTS";

export function NeedsAttentionQueue({
  onSelectEmployee,
  onActionComplete,
}: {
  onSelectEmployee?: (employeeId: string) => void;
  onActionComplete?: () => void;
}) {
  const { showToast } = useToast();
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<ExceptionCategory>("ALL");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [declineItemId, setDeclineItemId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");

  const fetchExceptions = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    fetchExceptions();
    const interval = setInterval(fetchExceptions, 30_000);
    return () => clearInterval(interval);
  }, [fetchExceptions]);

  const handlePunchOutDecision = async (
    item: any,
    action: "APPROVE" | "REJECT",
    reason?: string
  ) => {
    if (!item.entityId) return;
    setProcessingId(item.id);
    try {
      const res = await fetch(apiUrl("/api/attendance/admin/approve-punch-out"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId: item.entityId,
          action,
          ...(action === "REJECT" && reason?.trim() ? { rejectionReason: reason.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed");
      }
      showToast(
        action === "APPROVE"
          ? "Early punch-out approved."
          : "Early punch-out declined and shift resumed.",
        "success"
      );
      setDeclineItemId(null);
      setDeclineReason("");
      await fetchExceptions();
      onActionComplete?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed to process request", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleLeaveDecision = async (
    item: any,
    status: "APPROVED" | "REJECTED",
    reason?: string
  ) => {
    if (!item.entityId) return;
    setProcessingId(item.id);
    try {
      const res = await fetch(apiUrl(`/api/attendance/leave/${encodeURIComponent(item.entityId)}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(status === "REJECTED" && reason?.trim() ? { rejectionReason: reason.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed");
      }
      showToast(
        status === "APPROVED" ? "Leave request approved." : "Leave request declined.",
        "success"
      );
      setDeclineItemId(null);
      setDeclineReason("");
      await fetchExceptions();
      onActionComplete?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed to process leave", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleRenewWebsite = async (item: any) => {
    if (!item.entityId) return;
    setProcessingId(item.id);
    try {
      const todayKey = getISTDateString();
      const baseParts = getISTDateParts(item.metadata?.serverDate || new Date()) || getISTDateParts()!;
      let nextYear = baseParts.year;
      const month = String(baseParts.month).padStart(2, "0");
      const day = String(baseParts.day).padStart(2, "0");
      do {
        nextYear += 1;
      } while (`${nextYear}-${month}-${day}` <= todayKey);
      const nextDateStr = `${nextYear}-${month}-${day}`;

      const res = await fetch(apiUrl(`/api/client-websites/${encodeURIComponent(item.entityId)}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serverDate: nextDateStr }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to renew server");
      }
      showToast(
        `Server renewed for ${item.metadata?.clientName || "client"} until ${nextDateStr}.`,
        "success"
      );
      await fetchExceptions();
      onActionComplete?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed to renew server", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const categories: Array<{ id: ExceptionCategory; label: string }> = [
    { id: "ALL", label: "All" },
    { id: "APPROVALS", label: "Approvals" },
    { id: "WEBSITES", label: "Websites" },
    { id: "FINANCE", label: "Finance" },
    { id: "PROJECTS", label: "Projects" },
  ];

  const countByCategory = (cat: ExceptionCategory) =>
    cat === "ALL" ? exceptions.length : exceptions.filter((e) => e.category === cat).length;

  const filteredExceptions =
    category === "ALL" ? exceptions : exceptions.filter((e) => e.category === category);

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
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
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

        {exceptions.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {categories.map((cat) => {
              const count = countByCategory(cat.id);
              if (cat.id !== "ALL" && count === 0) return null;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                      : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/80 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span className="opacity-75 font-mono">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="p-6 space-y-2.5">
          <div className="h-12 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          <div className="h-12 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
        </div>
      ) : filteredExceptions.length === 0 ? (
        <div className="p-8 text-center space-y-1.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">All clear</div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            No pending early punch-out requests, overdue invoices, or blocked escalations.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[520px] overflow-y-auto">
          {filteredExceptions.map((item) => {
            const busy = processingId === item.id;
            const isDeclining = declineItemId === item.id;

            return (
              <div
                key={item.id}
                className="px-4 py-3.5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {item.employeeId && onSelectEmployee && (
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(item.employeeId)}
                        className="h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium text-xs inline-flex items-center gap-1 transition-colors"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    )}

                    {item.actionType === "PUNCH_OUT_APPROVAL" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePunchOutDecision(item, "APPROVE")}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-xs inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeclineItemId(isDeclining ? null : item.id);
                            setDeclineReason("");
                          }}
                          className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-medium text-xs inline-flex items-center gap-1"
                        >
                          <XIcon className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {item.actionType === "LEAVE_APPROVAL" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleLeaveDecision(item, "APPROVED")}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-xs inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeclineItemId(isDeclining ? null : item.id);
                            setDeclineReason("");
                          }}
                          className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-medium text-xs inline-flex items-center gap-1"
                        >
                          <XIcon className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {item.actionType === "WEBSITE_RENEW" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRenewWebsite(item)}
                        className="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium text-xs inline-flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
                        <span>Renew +1y</span>
                      </button>
                    )}

                    <Link
                      href={item.actionHref || "/owner"}
                      className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                    >
                      <span>{item.actionText || "Review"}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
                    </Link>
                  </div>
                </div>

                {isDeclining && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="Optional decline note..."
                      className="flex-1 h-8 px-2.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        item.actionType === "PUNCH_OUT_APPROVAL"
                          ? handlePunchOutDecision(item, "REJECT", declineReason)
                          : handleLeaveDecision(item, "REJECTED", declineReason)
                      }
                      className="h-8 px-3 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium"
                    >
                      Confirm Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeclineItemId(null)}
                      className="h-8 px-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
