"use client";

import React, { useState, useEffect } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { CheckCircle, Clock, Power, ShieldAlert, XCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";

export default function AttendanceRequestsPage() {
  const { showToast } = useToast();
  const [pendingPunchOuts, setPendingPunchOuts] = useState<any[]>([]);
  const [resolvedPunchOuts, setResolvedPunchOuts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    fetchPendingPunchOuts();
  }, []);

  const fetchPendingPunchOuts = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(apiUrl("/api/attendance/pending-punch-outs"));
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setPendingPunchOuts(json.data.filter((req: any) => req.punchOutRequestStatus === "PENDING"));
        setResolvedPunchOuts(json.data.filter((req: any) => req.punchOutRequestStatus !== "PENDING"));
      }
    } catch (e) {
      console.error(e);
      showToast("Failed to fetch pending requests", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproveReject = async (
    attendanceId: string,
    action: "APPROVE" | "REJECT",
    reason?: string
  ) => {
    setProcessingIds((prev) => new Set(prev).add(attendanceId));
    try {
      const res = await fetch(apiUrl("/api/attendance/admin/approve-punch-out"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId,
          action,
          ...(action === "REJECT" && reason?.trim() ? { rejectionReason: reason.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(
          action === "APPROVE"
            ? "Early punch-out approved and shift closed."
            : "Early punch-out declined and shift resumed.",
          "success"
        );
        setRejectTarget(null);
        setRejectionReason("");
        fetchPendingPunchOuts();
      } else {
        showToast(json.error || "Action failed", "error");
      }
    } catch {
      showToast("Error processing request", "error");
    } finally {
      setProcessingIds((prev) => {
        const next = new Set(prev);
        next.delete(attendanceId);
        return next;
      });
    }
  };

  return (
    <div className="space-y-6 pb-16 w-full">
      <PageHeader
        title="Early Punch-Out Requests"
        description="Review and approve early departure requests from team members."
        badge="ADMIN"
        icon={<Power className="w-7 h-7 text-orange-600 dark:text-orange-400" />}
      />

      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Pending Approvals
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Employee work clocks stay paused until approved or declined.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-3.5 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
            {pendingPunchOuts.length} PENDING
          </span>
        </div>

        {isLoading ? (
          <div className="text-center py-10 text-zinc-500 text-sm font-semibold">Loading requests...</div>
        ) : pendingPunchOuts.length === 0 ? (
          <div className="text-center py-12 flex flex-col items-center justify-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
              <ShieldAlert className="w-8 h-8 text-zinc-400 dark:text-zinc-500" />
            </div>
            <div className="text-zinc-500 dark:text-zinc-400 font-semibold text-sm">
              No pending early punch-out requests right now.
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingPunchOuts.map((p) => (
              <div
                key={p.id}
                className="p-5 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
                      CLOCK PAUSED
                    </span>
                    <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {p.employee?.user?.name || "Employee"}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-sans">
                    <strong>Reason:</strong> {p.punchOutReason || "Not provided"}
                  </p>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono flex items-center gap-3 pt-0.5">
                    <span>
                      Punched In:{" "}
                      {p.punchIn
                        ? new Date(p.punchIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : "--"}
                    </span>
                    <span>•</span>
                    <span>
                      Requested:{" "}
                      {p.punchOutRequestedAt
                        ? new Date(p.punchOutRequestedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "--"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {processingIds.has(p.id) ? (
                    <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 px-3 py-2 bg-zinc-100 dark:bg-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-700">
                      <CheckCircle className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> Processing...
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApproveReject(p.id, "APPROVE")}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(p);
                          setRejectionReason("");
                        }}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Resolved Requests Section */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Resolved Requests
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Past early punch-out requests you have addressed.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-3.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
            {resolvedPunchOuts.length} RESOLVED
          </span>
        </div>

        {resolvedPunchOuts.length === 0 ? (
          <div className="text-center py-12 flex flex-col items-center justify-center space-y-3">
            <div className="text-zinc-500 dark:text-zinc-400 font-semibold text-sm">
              No resolved requests yet.
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {resolvedPunchOuts.map((p) => (
              <div
                key={p.id}
                className="p-5 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono ${
                        p.punchOutRequestStatus === "APPROVED"
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20"
                          : p.punchOutRequestStatus === "EXPIRED"
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700"
                          : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20"
                      }`}
                    >
                      {p.punchOutRequestStatus}
                    </span>
                    <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {p.employee?.user?.name || "Employee"}
                    </h3>
                  </div>
                  {p.punchOutReason && (
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-sans">
                      <strong>Employee Note:</strong> {p.punchOutReason}
                    </p>
                  )}
                  {p.punchOutRejectionReason && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed font-sans">
                      <strong>Decline Note:</strong> {p.punchOutRejectionReason}
                    </p>
                  )}
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono flex items-center gap-2 pt-0.5">
                    <span>
                      Requested:{" "}
                      {p.punchOutRequestedAt
                        ? new Date(p.punchOutRequestedAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "--"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Decline Reason Sheet */}
      <BottomSheet
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Decline Early Punch-Out Request"
        subtitle={`Provide an optional note for ${rejectTarget?.employee?.user?.name || "the employee"}. Their shift clock will resume immediately.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rejectTarget) {
              void handleApproveReject(rejectTarget.id, "REJECT", rejectionReason);
            }
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Reason for declining (Optional)
            </label>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Client deployment review is scheduled at 5:30 PM"
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!rejectTarget || processingIds.has(rejectTarget.id)}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold"
            >
              Decline &amp; Resume Employee Clock
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
