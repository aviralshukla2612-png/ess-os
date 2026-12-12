"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { UserCheck, Calendar, Clock, Plus, RefreshCw, XCircle, CheckCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { CalendarDatePicker } from "@/components/ui/CalendarDatePicker";
import { useSession } from "next-auth/react";
import { apiUrl } from "@/lib/config";
import { formatDateIST } from "@/lib/attendance/dateUtils";

export default function EmployeeLeavePage() {
  const { data: session, status: sessionStatus } = useSession();
  const { showToast } = useToast();
  const employeeId = session?.user?.employeeId;

  const [leaves, setLeaves] = useState<any[]>([]);
  const [balances, setBalances] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Form State
  const [leaveType, setLeaveType] = useState("SICK");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [days, setDays] = useState("1");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const calculateDays = (start: string, end: string) => {
    if (start && end) {
      const s = new Date(start);
      const e = new Date(end);
      if (e >= s) {
        const diffTime = Math.abs(e.getTime() - s.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        setDays(diffDays.toString());
      } else {
        setDays("0");
      }
    }
  };

  useEffect(() => {
    if (sessionStatus === "loading") return;
    if (employeeId) {
      fetchLeaves();
    } else {
      setIsLoading(false);
    }
  }, [employeeId, sessionStatus]);

  const fetchLeaves = async () => {
    if (!employeeId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(apiUrl(`/api/attendance/leave?employeeId=${encodeURIComponent(employeeId)}`));
      const json = await res.json();
      if (json.success) {
        setLeaves(json.data.leaves || []);
        setBalances(json.data.balances || null);
      }
    } catch (e) {
      showToast("Failed to fetch leaves", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const handleCancelLeave = async (leaveId: string) => {
    setCancellingId(leaveId);
    try {
      const res = await fetch(apiUrl(`/api/attendance/leave/${leaveId}`), { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast("Leave request cancelled.", "success");
        fetchLeaves();
      } else {
        showToast(json.error || "Could not cancel request", "error");
      }
    } catch {
      showToast("Error cancelling leave request", "error");
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      showToast("No employee profile is linked to this account.", "error");
      return;
    }
    if (!startDate || !endDate || !reason.trim() || !days) {
      showToast("Please fill all required fields", "error");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      showToast("End date cannot be earlier than start date", "error");
      return;
    }
    const numDays = Number(days);
    if (!Number.isFinite(numDays) || numDays <= 0) {
      showToast("Number of leave days must be greater than 0", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/attendance/leave"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          leaveType,
          startDate,
          endDate,
          days: numDays,
          reason: reason.trim(),
        }),
      });
      const json = await res.json();

      if (json.success) {
        showToast("Leave request submitted successfully", "success");
        fetchLeaves();
        setReason("");
      } else {
        showToast(json.error || "Failed to submit leave request", "error");
      }
    } catch (e) {
      showToast("Error submitting leave request", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sessionStatus === "authenticated" && !employeeId) {
    return (
      <div className="space-y-8 pb-20 max-w-4xl mx-auto">
        <PageHeader
          title="Leave Applications"
          description="Apply for leave and view your leave balances."
          icon={<UserCheck className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        />
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-4">
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            No Employee Profile Linked
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            This account does not have an individual employee leave ledger. Administrators can review and manage all employee leave requests from the Leave Approvals portal.
          </p>
          <Link
            href="/leave-requests"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs"
          >
            Open Team Leave Approvals
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      <PageHeader
        title="Leave Applications"
        description="Apply for leave and view your leave balances."
        icon={<UserCheck className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
      />

      {/* Balances Section */}
      {balances && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <BalanceCard 
            title="Sick Leave" 
            used={balances.sickLeaveUsed} 
            total={balances.sickLeaveTotal} 
            colorClass="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20" 
          />
          <BalanceCard 
            title="Casual Leave" 
            used={balances.casualLeaveUsed} 
            total={balances.casualLeaveTotal} 
            colorClass="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20" 
          />
          <BalanceCard 
            title="Paid Leave" 
            used={balances.paidLeaveUsed ?? 0} 
            total={balances.paidLeaveTotal ?? 15} 
            colorClass="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20" 
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Form */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mb-6">
              <Plus className="w-5 h-5 text-blue-500" /> New Request
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Leave Type</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                >
                  <option value="SICK">Sick Leave</option>
                  <option value="CASUAL">Casual Leave</option>
                  <option value="PAID">Paid Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Start Date</label>
                  <div className="w-full">
                    <CalendarDatePicker
                      startDate={startDate}
                      isSingle={true}
                      onDateChange={(start) => {
                        setStartDate(start);
                        calculateDays(start, endDate);
                      }}
                      className="w-full"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">End Date</label>
                  <div className="w-full">
                    <CalendarDatePicker
                      startDate={endDate}
                      isSingle={true}
                      align="right"
                      onDateChange={(end) => {
                        setEndDate(end);
                        calculateDays(startDate, end);
                      }}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Number of Days</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  placeholder="e.g. 1 or 0.5"
                  className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Reason</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for leave..."
                  className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Submit Request"}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: History */}
        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6 min-h-full">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 tracking-tight flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-500" /> Past Requests
              </h2>
            </div>

            {isLoading ? (
              <div className="text-center py-10 text-zinc-500 text-sm font-semibold">Loading history...</div>
            ) : leaves.length === 0 ? (
              <div className="text-center py-12 flex flex-col items-center justify-center space-y-3">
                 <div className="text-zinc-500 dark:text-zinc-400 font-semibold text-sm">No leave requests found.</div>
              </div>
            ) : (
              <div className="space-y-4">
                {leaves.map((l) => (
                  <div key={l.id} className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono ${
                          l.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' :
                          l.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400' :
                          'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400'
                        }`}>
                          {l.status}
                        </span>
                        <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">{l.leaveType} LEAVE</h3>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {formatDateIST(l.startDate)} to {formatDateIST(l.endDate)} ({l.days} days)
                      </p>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">Reason: {l.reason}</p>
                      {l.rejectionReason && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                          Decline Note: {l.rejectionReason}
                        </p>
                      )}
                    </div>
                    {l.status === "PENDING" && (
                      <button
                        type="button"
                        disabled={cancellingId === l.id}
                        onClick={() => handleCancelLeave(l.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold shrink-0 disabled:opacity-50"
                      >
                        {cancellingId === l.id ? "Cancelling..." : "Cancel Request"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function BalanceCard({ title, used, total, colorClass }: { title: string, used: number, total: number, colorClass: string }) {
  const remaining = total - used;
  return (
    <div className={`p-5 rounded-lg border flex flex-col justify-between gap-3 shadow-sm ${colorClass}`}>
      <div className="font-bold text-sm">{title}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold">{remaining}</span>
        <span className="text-xs font-semibold uppercase tracking-wider opacity-80">Left</span>
      </div>
      <div className="text-xs font-semibold opacity-80 pt-2 border-t border-current/10 flex justify-between">
        <span>Used: {used}</span>
        <span>Total: {total}</span>
      </div>
    </div>
  );
}
