"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  ExternalLink,
  Clock,
  Coffee,
  Calendar,
  FileCheck,
  FolderKanban,
  Sliders,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  CalendarOff,
  User,
} from "lucide-react";
import { apiUrl } from "@/lib/config";
import { useToast } from "@/components/ui/Toast";
import {
  formatTimeIST,
  formatDateIST,
  formatDateTimeIST,
  getISTDateString,
  isLateArrival,
  isSecondHalfArrival,
} from "@/lib/attendance/dateUtils";

interface EmployeeInspectorDrawerProps {
  employeeId: string | null;
  onClose: () => void;
  onActionSuccess?: () => void;
  viewerRole?: string;
  viewerPermissions?: string[];
}

type DrawerTab = "today" | "history" | "leaves" | "projects" | "manage";

export function EmployeeInspectorDrawer({
  employeeId,
  onClose,
  onActionSuccess,
  viewerRole,
  viewerPermissions = [],
}: EmployeeInspectorDrawerProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<DrawerTab>("today");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [declineTarget, setDeclineTarget] = useState<{
    type: "PUNCH_OUT" | "LEAVE";
    id: string;
    label: string;
  } | null>(null);
  const [declineReason, setDeclineReason] = useState("");

  // Quick manage form state
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("");
  const [salaryMonthly, setSalaryMonthly] = useState("");
  const [empStatus, setEmpStatus] = useState("ACTIVE");
  const [savingManage, setSavingManage] = useState(false);

  const isOwner = viewerRole === "OWNER";
  const canApprovePunchOut =
    isOwner || (viewerRole === "SUB_ADMIN" && viewerPermissions.includes("attendance-requests"));
  const canApproveLeave =
    isOwner || (viewerRole === "SUB_ADMIN" && viewerPermissions.includes("leave-requests"));
  const canManageEmployee =
    isOwner || (viewerRole === "SUB_ADMIN" && viewerPermissions.includes("employees"));

  const fetchDetail = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/employees/${encodeURIComponent(employeeId)}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Could not load employee details");
      }
      setData(json.data);
      setDesignation(json.data.user?.designation || "");
      setDepartment(json.data.user?.department || "");
      setSalaryMonthly(
        json.data.salaryMonthly !== undefined && json.data.salaryMonthly !== null
          ? String(json.data.salaryMonthly)
          : ""
      );
      setEmpStatus(json.data.status || "ACTIVE");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load employee details");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId) {
      setData(null);
      setDeclineTarget(null);
      setDeclineReason("");
      return;
    }
    setActiveTab("today");
    fetchDetail();
  }, [employeeId, fetchDetail]);

  useEffect(() => {
    if (!employeeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [employeeId, onClose]);

  if (!employeeId) return null;

  const shiftCfg = data?.shiftConfig || {
    workStartTime: "10:00",
    workEndTime: "19:00",
    cutoffHour: 10,
    cutoffMinute: 10,
    halfDayCutoffHour: 14,
    halfDayCutoffMinute: 0,
  };

  const todayKey = getISTDateString();
  const attendances: any[] = Array.isArray(data?.attendances) ? data.attendances : [];
  const statusEvents: any[] = Array.isArray(data?.statusEvents) ? data.statusEvents : [];
  const approvedLeaves: any[] = Array.isArray(data?.leaveRequests) ? data.leaveRequests : [];
  const pendingLeaves: any[] = Array.isArray(data?.pendingLeaveRequests)
    ? data.pendingLeaveRequests
    : [];
  const memberships: any[] = Array.isArray(data?.memberships) ? data.memberships : [];
  const kycSummary = data?.kycSummary || { status: "NOT_SUBMITTED" };

  const todayAttendance =
    attendances.find(
      (a) => (a.dateKey || getISTDateString(new Date(a.punchIn || a.date))) === todayKey
    ) || null;

  const pendingPunchOuts = attendances.filter(
    (a) => a.punchOutRequestStatus === "PENDING" && !a.punchOut
  );

  const todayEvents = statusEvents
    .filter((ev) => getISTDateString(new Date(ev.startedAt)) === todayKey)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  const todayBreaks = todayEvents.filter((ev) => ev.statusType !== "WORKING");
  const todayBreakMinutes = todayBreaks.reduce((acc, b) => {
    const start = new Date(b.startedAt).getTime();
    const end = b.endedAt ? new Date(b.endedAt).getTime() : Date.now();
    return acc + Math.max(0, Math.floor((end - start) / 60000));
  }, 0);

  const getAttendanceStatusMeta = (att: any) => {
    if (!att) {
      return {
        label: "Not Punched In",
        cls: "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700",
      };
    }
    const isSecondHalf =
      att.status === "HALF_DAY" ||
      (att.punchIn
        ? isSecondHalfArrival(
            att.punchIn,
            shiftCfg.halfDayCutoffHour,
            shiftCfg.halfDayCutoffMinute
          )
        : false);
    const isLate =
      !isSecondHalf && att.punchIn
        ? isLateArrival(att.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
        : false;

    if (isSecondHalf) {
      return {
        label: "2nd Half (Half Day)",
        cls: "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/20",
      };
    }
    if (isLate) {
      return {
        label: "Late Arrival",
        cls: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20",
      };
    }
    if (!att.punchOut) {
      const openBreak = todayBreaks.find((b) => !b.endedAt);
      if (att.punchOutRequestStatus === "PENDING") {
        return {
          label: "Punch-Out Pending",
          cls: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20",
        };
      }
      if (openBreak) {
        return {
          label: "On Break",
          cls: "bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/20",
        };
      }
      return {
        label: "Working",
        cls: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20",
      };
    }
    return {
      label: att.status === "EARLY_OUT" ? "Early Out" : "Present",
      cls: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20",
    };
  };

  const handlePunchOutAction = async (
    attendanceId: string,
    action: "APPROVE" | "REJECT",
    reason?: string
  ) => {
    setProcessingId(attendanceId);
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed");
      }
      showToast(
        action === "APPROVE"
          ? "Early punch-out approved and shift closed."
          : "Early punch-out declined and shift resumed.",
        "success"
      );
      setDeclineTarget(null);
      setDeclineReason("");
      await fetchDetail();
      onActionSuccess?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed to update request", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleLeaveAction = async (
    leaveId: string,
    status: "APPROVED" | "REJECTED",
    reason?: string
  ) => {
    setProcessingId(leaveId);
    try {
      const res = await fetch(apiUrl(`/api/attendance/leave/${encodeURIComponent(leaveId)}`), {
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
        status === "APPROVED" ? "Leave application approved." : "Leave application declined.",
        "success"
      );
      setDeclineTarget(null);
      setDeclineReason("");
      await fetchDetail();
      onActionSuccess?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed to update leave request", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || savingManage) return;
    setSavingManage(true);
    try {
      const payload: Record<string, unknown> = {
        designation: designation.trim() || undefined,
        department: department.trim() || undefined,
        status: empStatus,
      };
      if (isOwner && salaryMonthly !== "") {
        const parsed = Number(salaryMonthly);
        if (!Number.isNaN(parsed) && parsed >= 0) {
          payload.salaryMonthly = parsed;
        }
      }

      const res = await fetch(apiUrl(`/api/employees/${encodeURIComponent(employeeId)}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update employee");
      }
      showToast("Employee profile updated.", "success");
      await fetchDetail();
      onActionSuccess?.();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Update failed", "error");
    } finally {
      setSavingManage(false);
    }
  };

  const todayMeta = getAttendanceStatusMeta(todayAttendance);

  const historySummary = attendances.reduce(
    (acc, a) => {
      const isSecondHalf =
        a.status === "HALF_DAY" ||
        (a.punchIn
          ? isSecondHalfArrival(
              a.punchIn,
              shiftCfg.halfDayCutoffHour,
              shiftCfg.halfDayCutoffMinute
            )
          : false);
      const isLate =
        !isSecondHalf && a.punchIn
          ? isLateArrival(a.punchIn, shiftCfg.cutoffHour, shiftCfg.cutoffMinute)
          : false;
      if (isSecondHalf) acc.halfDays++;
      else if (isLate) acc.lateDays++;
      acc.totalMins += a.totalMinutes || 0;
      return acc;
    },
    { lateDays: 0, halfDays: 0, totalMins: 0 }
  );

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: "today",
      label: "Today",
      icon: <Clock className="w-3.5 h-3.5" />,
      badge: pendingPunchOuts.length || undefined,
    },
    { id: "history", label: "90-Day Log", icon: <Calendar className="w-3.5 h-3.5" /> },
    {
      id: "leaves",
      label: "Leaves & KYC",
      icon: <FileCheck className="w-3.5 h-3.5" />,
      badge: pendingLeaves.length || undefined,
    },
    {
      id: "projects",
      label: "Projects",
      icon: <FolderKanban className="w-3.5 h-3.5" />,
      badge: memberships.length || undefined,
    },
    ...(canManageEmployee
      ? [{ id: "manage" as DrawerTab, label: "Quick Edit", icon: <Sliders className="w-3.5 h-3.5" /> }]
      : []),
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-[1px] flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Employee Quick Inspector"
        className="w-full max-w-2xl h-full bg-white dark:bg-[#111113] border-l border-zinc-200 dark:border-zinc-800 shadow-elevated flex flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-sm font-semibold text-zinc-700 dark:text-zinc-200 shrink-0">
              {data?.user?.name ? (
                data.user.name.trim().charAt(0).toUpperCase()
              ) : (
                <User className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  {data?.user?.name || (loading ? "Loading..." : "Employee")}
                </h2>
                {data?.employeeIdCode && (
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                    {data.employeeIdCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {data?.user?.designation || "Team Member"} · {data?.user?.department || "General"}
                {data?.user?.email ? ` · ${data.user.email}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/employees/${employeeId}`}
              className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Full 360°</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? "border-zinc-900 dark:border-zinc-100 text-zinc-950 dark:text-zinc-50 bg-zinc-50 dark:bg-zinc-900/60"
                    : "border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge ? (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {loading && !data ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-zinc-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading employee snapshot...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <>
              {/* TAB 1: TODAY & BREAKS */}
              {activeTab === "today" && (
                <div className="space-y-4">
                  {/* Pending Early Punch-Out Banner */}
                  {pendingPunchOuts.map((po) => (
                    <div
                      key={po.id}
                      className="p-4 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/60 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Early Punch-Out Request Pending</span>
                          </div>
                          <p className="text-zinc-700 dark:text-zinc-300">
                            Requested at{" "}
                            <span className="font-mono font-medium">
                              {formatTimeIST(po.punchOutRequestedAt || po.punchIn)} IST
                            </span>
                            {po.punchOutReason ? ` · "${po.punchOutReason}"` : ""}
                          </p>
                        </div>
                        {canApprovePunchOut && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={processingId === po.id}
                              onClick={() => handlePunchOutAction(po.id, "APPROVE")}
                              className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={processingId === po.id}
                              onClick={() => {
                                setDeclineTarget({
                                  type: "PUNCH_OUT",
                                  id: po.id,
                                  label: "Decline Early Punch-Out",
                                });
                                setDeclineReason("");
                              }}
                              className="h-7 px-2.5 rounded-md bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Decline</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {declineTarget?.type === "PUNCH_OUT" && declineTarget.id === po.id && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={declineReason}
                            onChange={(e) => setDeclineReason(e.target.value)}
                            placeholder="Optional decline note..."
                            className="flex-1 h-8 px-2.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            disabled={processingId === po.id}
                            onClick={() => handlePunchOutAction(po.id, "REJECT", declineReason)}
                            className="h-8 px-3 rounded-md bg-rose-600 text-white font-medium"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeclineTarget(null)}
                            className="h-8 px-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Today Summary Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                      <div className="text-[11px] text-zinc-500">Punch In (IST)</div>
                      <div className="text-sm font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {todayAttendance?.punchIn ? formatTimeIST(todayAttendance.punchIn) : "--:--"}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                      <div className="text-[11px] text-zinc-500">Punch Out (IST)</div>
                      <div className="text-sm font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {todayAttendance?.punchOut
                          ? formatTimeIST(todayAttendance.punchOut)
                          : todayAttendance
                          ? "Ongoing"
                          : "--:--"}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                      <div className="text-[11px] text-zinc-500">Today Status</div>
                      <div>
                        <span
                          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${todayMeta.cls}`}
                        >
                          {todayMeta.label}
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                      <div className="text-[11px] text-zinc-500">Breaks Used</div>
                      <div className="text-sm font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {todayBreakMinutes}m{" "}
                        <span className="text-[11px] font-normal text-zinc-500">/ 55m</span>
                      </div>
                    </div>
                  </div>

                  {/* IST Policy Note */}
                  <div className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Shift: {shiftCfg.workStartTime}–{shiftCfg.workEndTime} IST
                    </span>
                    <span>
                      Late after {String(shiftCfg.cutoffHour).padStart(2, "0")}:
                      {String(shiftCfg.cutoffMinute).padStart(2, "0")} IST · 2nd Half after 02:00 PM IST
                    </span>
                  </div>

                  {/* Today's Timeline & Breaks */}
                  <div className="space-y-2">
                    <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <Coffee className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Today&apos;s Activity & Breaks ({todayEvents.length})</span>
                    </h3>
                    {todayEvents.length === 0 ? (
                      <div className="p-6 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500">
                        No punches or breaks logged today ({formatDateIST(new Date())}).
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        {todayEvents.map((ev) => {
                          const durMin = ev.endedAt
                            ? Math.max(
                                0,
                                Math.round(
                                  (new Date(ev.endedAt).getTime() -
                                    new Date(ev.startedAt).getTime()) /
                                    60000
                                )
                              )
                            : null;
                          return (
                            <div
                              key={ev.id}
                              className="px-3.5 py-2.5 bg-white dark:bg-zinc-950/40 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                  {(ev.statusType || "ACTIVITY").replace(/_/g, " ")}
                                </div>
                                {ev.notes && (
                                  <div className="text-[11px] text-zinc-500 truncate">{ev.notes}</div>
                                )}
                              </div>
                              <div className="text-right font-mono shrink-0">
                                <div className="text-zinc-700 dark:text-zinc-300">
                                  {formatTimeIST(ev.startedAt)}
                                  {ev.endedAt ? ` – ${formatTimeIST(ev.endedAt)}` : " – Now"}
                                </div>
                                {durMin !== null && (
                                  <div className="text-[11px] text-zinc-400">{durMin} min</div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: 90-DAY LOG */}
              {activeTab === "history" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Logged Shifts</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {attendances.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Late / 2nd Half</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {historySummary.lateDays}{" "}
                        <span className="text-xs text-zinc-500 font-normal">
                          / {historySummary.halfDays} half
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Total Hours</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {Math.floor(historySummary.totalMins / 60)}h {historySummary.totalMins % 60}m
                      </div>
                    </div>
                  </div>

                  {attendances.length === 0 ? (
                    <div className="p-6 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      No attendance history recorded in the last 90 days.
                    </div>
                  ) : (
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                            <th className="p-2.5 font-medium">Date (IST)</th>
                            <th className="p-2.5 font-medium">In</th>
                            <th className="p-2.5 font-medium">Out</th>
                            <th className="p-2.5 font-medium">Hours</th>
                            <th className="p-2.5 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                          {attendances.slice(0, 45).map((a) => {
                            const st = getAttendanceStatusMeta(a);
                            const mins = a.totalMinutes || 0;
                            return (
                              <tr key={a.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                                <td className="p-2.5 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                  {formatDateIST(a.date || a.punchIn)}
                                </td>
                                <td className="p-2.5 font-mono text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                                  {a.punchIn ? formatTimeIST(a.punchIn) : "--"}
                                </td>
                                <td className="p-2.5 font-mono text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                                  {a.punchOut ? formatTimeIST(a.punchOut) : "Open"}
                                </td>
                                <td className="p-2.5 font-mono text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                  {mins > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : "--"}
                                </td>
                                <td className="p-2.5">
                                  <span
                                    className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap ${st.cls}`}
                                  >
                                    {st.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: LEAVES & KYC */}
              {activeTab === "leaves" && (
                <div className="space-y-5">
                  {/* KYC Verification Card */}
                  <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-zinc-500" />
                        <span>KYC Onboarding Status</span>
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        {kycSummary.submittedAt
                          ? `Submitted ${formatDateTimeIST(kycSummary.submittedAt, true)}`
                          : "No KYC submission received yet."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          kycSummary.status === "APPROVED"
                            ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                            : kycSummary.status === "PENDING"
                            ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20"
                            : kycSummary.status === "REJECTED"
                            ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        {kycSummary.status || "NOT_SUBMITTED"}
                      </span>
                      {isOwner && (
                        <Link
                          href="/admin/kyc"
                          className="h-7 px-2.5 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium inline-flex items-center gap-1"
                        >
                          <span>Review</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Leave Balances */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Sick Remaining</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {(data?.sickLeaveTotal ?? 0) - (data?.sickLeaveUsed ?? 0)}
                        <span className="text-[11px] font-normal text-zinc-500">
                          {" "}
                          / {data?.sickLeaveTotal ?? 0}
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Casual Remaining</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {(data?.casualLeaveTotal ?? 0) - (data?.casualLeaveUsed ?? 0)}
                        <span className="text-[11px] font-normal text-zinc-500">
                          {" "}
                          / {data?.casualLeaveTotal ?? 0}
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Paid Remaining</div>
                      <div className="text-base font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                        {(data?.paidLeaveTotal ?? 0) - (data?.paidLeaveUsed ?? 0)}
                        <span className="text-[11px] font-normal text-zinc-500">
                          {" "}
                          / {data?.paidLeaveTotal ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Pending Leave Requests */}
                  <div className="space-y-2">
                    <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <CalendarOff className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Pending Leave Requests ({pendingLeaves.length})</span>
                    </h3>
                    {pendingLeaves.length === 0 ? (
                      <div className="p-4 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500">
                        No pending leave requests.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {pendingLeaves.map((lv) => (
                          <div
                            key={lv.id}
                            className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  {lv.leaveType} · {lv.days} day{lv.days === 1 ? "" : "s"}
                                </div>
                                <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                                  {formatDateIST(lv.startDate)} – {formatDateIST(lv.endDate)}
                                </div>
                                <div className="text-zinc-700 dark:text-zinc-300 mt-1">
                                  {lv.reason}
                                </div>
                              </div>
                              {canApproveLeave && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={processingId === lv.id}
                                    onClick={() => handleLeaveAction(lv.id, "APPROVED")}
                                    className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={processingId === lv.id}
                                    onClick={() => {
                                      setDeclineTarget({
                                        type: "LEAVE",
                                        id: lv.id,
                                        label: "Decline Leave",
                                      });
                                      setDeclineReason("");
                                    }}
                                    className="h-7 px-2.5 rounded-md bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Decline</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {declineTarget?.type === "LEAVE" && declineTarget.id === lv.id && (
                              <div className="flex items-center gap-2 pt-1">
                                <input
                                  type="text"
                                  value={declineReason}
                                  onChange={(e) => setDeclineReason(e.target.value)}
                                  placeholder="Optional decline note..."
                                  className="flex-1 h-8 px-2.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                                />
                                <button
                                  type="button"
                                  disabled={processingId === lv.id}
                                  onClick={() => handleLeaveAction(lv.id, "REJECTED", declineReason)}
                                  className="h-8 px-3 rounded-md bg-rose-600 text-white font-medium"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeclineTarget(null)}
                                  className="h-8 px-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Approved Leaves History */}
                  <div className="space-y-2">
                    <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Recent Approved Leaves ({approvedLeaves.length})
                    </h3>
                    {approvedLeaves.length === 0 ? (
                      <div className="text-zinc-500 text-[11px]">No approved leaves logged.</div>
                    ) : (
                      <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        {approvedLeaves.slice(0, 10).map((lv) => (
                          <div
                            key={lv.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                {lv.leaveType} ({lv.days}d)
                              </div>
                              <div className="text-[11px] text-zinc-500">{lv.reason}</div>
                            </div>
                            <div className="text-[11px] font-mono text-zinc-500 shrink-0">
                              {formatDateIST(lv.startDate)} – {formatDateIST(lv.endDate)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: PROJECTS */}
              {activeTab === "projects" && (
                <div className="space-y-3">
                  <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Assigned Projects ({memberships.length})
                  </h3>
                  {memberships.length === 0 ? (
                    <div className="p-6 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      Not assigned to any active projects yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {memberships.map((m) => (
                        <Link
                          key={m.id}
                          href={`/projects/${m.project?.id || ""}`}
                          className="block p-3.5 rounded-lg bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {m.project?.name || "Project"}
                              </div>
                              <div className="text-[11px] text-zinc-500">
                                Role: {m.roleInProject || "Contributor"}
                                {m.project?.projectNumber ? ` · ${m.project.projectNumber}` : ""}
                              </div>
                            </div>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 shrink-0">
                              {m.project?.status ? m.project.status.replace(/_/g, " ") : "Active"}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: QUICK EDIT */}
              {activeTab === "manage" && canManageEmployee && (
                <form onSubmit={handleSaveManage} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Designation
                      </label>
                      <input
                        type="text"
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Department
                      </label>
                      <input
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                      />
                    </div>
                    {isOwner && (
                      <div>
                        <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                          Monthly Salary (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={salaryMonthly}
                          onChange={(e) => setSalaryMonthly(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono outline-none focus:border-blue-500"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Employment Status
                      </label>
                      <select
                        value={empStatus}
                        onChange={(e) => setEmpStatus(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="ON_LEAVE">ON LEAVE</option>
                        <option value="INACTIVE">INACTIVE</option>
                        <option value="TERMINATED">TERMINATED</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Link
                      href={`/employees/${employeeId}`}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Full 360° Profile & Payroll Simulator</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>

                    <button
                      type="submit"
                      disabled={savingManage}
                      className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 font-semibold"
                    >
                      {savingManage ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
