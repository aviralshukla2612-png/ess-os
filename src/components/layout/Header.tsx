"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  ChevronDown,
  LogOut,
  Coffee,
  Play,
  Power,
  Clock,
  ShieldCheck,
  Hourglass,
  Bot,
  Menu,
} from "lucide-react";
import { ThemeToggle } from "../ui/ThemeToggle";
import { BrandLogo } from "../ui/BrandLogo";
import { BottomSheet } from "../ui/BottomSheet";
import { NotificationDropdown } from "./NotificationDropdown";
import { useWorkClock } from "@/lib/workClockContext";
import { useToast } from "@/components/ui/Toast";
import { apiUrl, BASE_PATH } from "@/lib/config";
import { formatTimeIST } from "@/lib/attendance/dateUtils";

interface Props {
  currentUser: {
    name: string;
    email: string;
    role: string;
    designation?: string;
    employeeId?: string;
    permissions?: string[];
    icon?: unknown;
  };
  onOpenSearch: () => void;
  onOpenAiAssistant?: () => void;
  onOpenHelpDrawer?: () => void;
  onToggleMobileMenu?: () => void;
  onLogout?: () => void;
}

function getRoleHomeHref(role: string): string {
  switch (role) {
    case "OWNER":
      return "/owner";
    case "SALES":
      return "/sales";
    case "SUB_ADMIN":
    case "EMPLOYEE":
      return "/employee";
    default:
      return "/";
  }
}

export function Header({
  currentUser,
  onOpenSearch,
  onOpenAiAssistant,
  onToggleMobileMenu,
  onLogout,
}: Props) {
  const {
    status,
    workSeconds,
    breakSeconds,
    breakType,
    punchOutReason: pendingPunchOutReason,
    punchOutRequestedAt,
    requiredWorkSeconds,
    formatHMS,
    remainingWorkSeconds,
    creditedWorkSeconds,
    punchIn,
    startBreak,
    resumeWork,
    punchOut,
    confirmPunchOutAnyway,
    markPunchOutPending,
    cancelPunchOutRequest,
  } = useWorkClock();
  const { showToast } = useToast();

  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isBreakSheetOpen, setIsBreakSheetOpen] = useState(false);
  const [isPunchOutConfirmOpen, setIsPunchOutConfirmOpen] = useState(false);
  const [punchOutReason, setPunchOutReason] = useState("");
  const [isPunchingIn, setIsPunchingIn] = useState(false);
  const [isSubmittingEarlyOut, setIsSubmittingEarlyOut] = useState(false);
  const isPunchingInRef = useRef(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const knownBreakStarts = useRef<Set<string>>(new Set());
  const knownBreakEnds = useRef<Set<string>>(new Set());
  const initialFetchDone = useRef(false);

  // Close profile menu on outside click or Escape
  useEffect(() => {
    if (!isProfileMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isProfileMenuOpen]);

  const [isCancellingEarlyOut, setIsCancellingEarlyOut] = useState(false);

  // Poll active breaks ONLY for Owner or Sub-Admin with explicit attendance permission (eliminates 403 polling)
  const canViewTeamBreaks =
    currentUser.role === "OWNER" ||
    (currentUser.role === "SUB_ADMIN" && Boolean(currentUser.permissions?.includes("attendance")));

  useEffect(() => {
    if (!canViewTeamBreaks) return;
    const checkBreaks = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(apiUrl("/api/attendance/breaks/today"));
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          json.data.forEach((b: any) => {
            const name = b.employee?.user?.name || "An employee";
            if (initialFetchDone.current && !knownBreakStarts.current.has(b.id)) {
              showToast(`${name} started a ${b.statusType || "break"}.`, "info");
            }
            knownBreakStarts.current.add(b.id);

            if (b.endedAt && initialFetchDone.current && !knownBreakEnds.current.has(b.id)) {
              const start = new Date(b.startedAt).getTime();
              const end = new Date(b.endedAt).getTime();
              const mins = Math.max(0, Math.round((end - start) / 60000));
              showToast(`${name} resumed work (break: ${mins} min).`, "success");
            }
            if (b.endedAt) {
              knownBreakEnds.current.add(b.id);
            }
          });
          initialFetchDone.current = true;
        }
      } catch {
        // ignore transient network errors
      }
    };

    checkBreaks();
    const interval = setInterval(checkBreaks, 30_000);
    return () => clearInterval(interval);
  }, [canViewTeamBreaks, showToast]);

  const handlePunchInClick = async () => {
    if (isPunchingInRef.current) return;

    if (
      typeof navigator !== "undefined" &&
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    ) {
      showToast("Punch In requires a desktop or laptop computer.", "error");
      return;
    }

    isPunchingInRef.current = true;
    setIsPunchingIn(true);
    try {
      const res = await fetch(apiUrl("/api/attendance/punch-in"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: currentUser.employeeId }),
      });

      const contentType = res.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await res.json()
        : { error: `Server error (${res.status})` };

      if (!res.ok || !data?.success) {
        showToast(data?.error || `Failed to punch in (Status: ${res.status})`, "error");
        return;
      }

      punchIn();
      showToast("Punched in successfully.", "success");
    } catch (e: unknown) {
      showToast(
        e instanceof Error ? `Punch In error: ${e.message}` : "Network error while punching in.",
        "error"
      );
    } finally {
      isPunchingInRef.current = false;
      setIsPunchingIn(false);
    }
  };

  const handlePunchOutClick = async () => {
    const res = punchOut();
    if (res.requiresConfirmation) {
      setIsPunchOutConfirmOpen(true);
      setIsBreakSheetOpen(false);
    } else {
      setIsBreakSheetOpen(false);
      await confirmPunchOutAnyway();
    }
  };

  const handleConfirmPunchOutAnyway = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!punchOutReason.trim()) {
      showToast("Please provide a reason for leaving early.", "error");
      return;
    }
    if (isSubmittingEarlyOut) return;

    setIsSubmittingEarlyOut(true);
    try {
      const response = await fetch(apiUrl("/api/attendance/punch-out-request"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: currentUser.employeeId, reason: punchOutReason.trim() }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok && data.success) {
        markPunchOutPending(punchOutReason.trim(), data.data?.punchOutRequestedAt);
        setPunchOutReason("");
        setIsPunchOutConfirmOpen(false);
        showToast("Early punch-out request submitted. Your work timer is now paused awaiting approval.", "info");
      } else {
        showToast(data.error || "Failed to submit request", "error");
      }
    } catch {
      showToast("Error submitting request", "error");
    } finally {
      setIsSubmittingEarlyOut(false);
    }
  };

  const userInitial = (currentUser.name || "U").trim().charAt(0).toUpperCase() || "U";
  const homeHref = getRoleHomeHref(currentUser.role);

  return (
    <header className="sticky top-0 z-40 h-14 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-5 flex items-center justify-between shrink-0 w-full">
      {/* Left Brand Logo & Mobile Menu */}
      <div className="flex items-center gap-2.5 shrink-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Toggle Menu"
            className="md:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 transition-colors"
            title="Toggle Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <Link href={homeHref} className="flex items-center gap-2.5 select-none">
          <BrandLogo size="md" alt="ESS Logo" />
          <span className="text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-1">
            <span>ESS</span>
            <span className="hidden md:inline text-zinc-400 dark:text-zinc-500 font-normal">
              OS
            </span>
          </span>
        </Link>
      </div>

      {/* Center Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="hidden lg:flex items-center justify-between max-w-xs xl:max-w-sm w-full mx-4 h-8 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs transition-colors shrink"
      >
        <div className="flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span className="truncate">
            {currentUser.role === "EMPLOYEE"
              ? "Search projects, team, or quick actions..."
              : "Search leads, clients, projects, team..."}
          </span>
        </div>
        <kbd className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 shrink-0 ml-2">
          ⌘K
        </kbd>
      </button>

      {/* Right Controls & Work Clock */}
      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {currentUser.role !== "OWNER" && currentUser.role !== "CLIENT" && (
          <div className="flex items-center gap-1.5 shrink-0">
            {status === "WORKING" && (
              <>
                <button
                  type="button"
                  onClick={() => setIsBreakSheetOpen(true)}
                  className="h-8 flex items-center gap-2 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/15 transition-colors shrink-0"
                  title="Break & Session Controls"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="font-mono tabular-nums text-xs">{formatHMS(workSeconds)}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePunchOutClick}
                  className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shrink-0"
                  title="Punch Out for Today"
                >
                  <Power className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Punch Out</span>
                </button>
              </>
            )}

            {status === "ON_BREAK" && (
              <>
                <button
                  type="button"
                  onClick={() => setIsBreakSheetOpen(true)}
                  className="h-8 flex items-center gap-2 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-500/15 transition-colors shrink-0"
                  title="Break Controls"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="font-mono tabular-nums text-xs">{formatHMS(breakSeconds)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void resumeWork();
                  }}
                  className="h-8 px-2.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs flex items-center gap-1.5 transition-colors shrink-0"
                  title="Resume Work Session"
                >
                  <Play className="w-3 h-3 fill-current shrink-0" />
                  <span className="hidden sm:inline">Resume</span>
                </button>
              </>
            )}

            {status === "NOT_PUNCHED_IN" && (
              <button
                type="button"
                onClick={handlePunchInClick}
                disabled={isPunchingIn}
                className={`h-8 px-3 rounded-lg text-white font-medium text-xs flex items-center gap-1.5 transition-colors shrink-0 ${
                  isPunchingIn
                    ? "bg-emerald-400 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
                title="Punch In to Work Clock"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>{isPunchingIn ? "Punching In..." : "Punch In"}</span>
              </button>
            )}

            {status === "PUNCH_OUT_PENDING" && (
              <button
                type="button"
                onClick={() => setIsBreakSheetOpen(true)}
                className="h-8 flex items-center gap-2 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-500/15 transition-colors shrink-0"
                title="Early punch-out awaiting approval (clock paused)"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <span className="hidden sm:inline">Early Out Pending</span>
                <span className="font-mono tabular-nums text-xs">{formatHMS(workSeconds)}</span>
              </button>
            )}

            {status === "DAY_COMPLETE" && (
              <div className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-medium text-xs flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 select-none shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Shift Complete</span>
              </div>
            )}
          </div>
        )}

        {onOpenAiAssistant && (
          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
            title="Open CRM & Attendance Assistant"
          >
            <Bot className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">Assistant</span>
          </button>
        )}

        <NotificationDropdown />

        <div className="hidden md:block shrink-0">
          <ThemeToggle />
        </div>

        {/* User Profile Menu */}
        <div className="relative shrink-0" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
            aria-label="User Profile Menu"
            className="h-8 flex items-center gap-1.5 pl-1 pr-2 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 transition-colors"
          >
            <div className="w-6 h-6 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-[11px] flex items-center justify-center">
              {userInitial}
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
          </button>

          {isProfileMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-60 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-elevated p-1.5 z-50 text-xs space-y-1">
              <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 space-y-0.5">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {currentUser.email}
                </div>
                <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400 pt-0.5 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  {currentUser.designation || currentUser.role}
                </div>
              </div>

              <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 md:hidden flex items-center justify-between">
                <span className="text-zinc-600 dark:text-zinc-300 font-medium">Theme</span>
                <ThemeToggle />
              </div>

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 dark:text-red-400 font-medium flex items-center gap-2 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Break & Punch Out Sheet */}
      <BottomSheet
        isOpen={isBreakSheetOpen}
        onClose={() => setIsBreakSheetOpen(false)}
        title="Work Session Controls"
        subtitle={`Current status: ${
          status === "WORKING"
            ? "Working"
            : status === "PUNCH_OUT_PENDING"
            ? "Early Punch-Out Pending Approval (Clock Paused)"
            : "On Break"
        }`}
      >
        <div className="space-y-4 text-xs">
          {status === "PUNCH_OUT_PENDING" ? (
            <div className="space-y-4">
              <div className="p-5 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-center space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Clock Paused • Awaiting Approval
                </div>
                <div className="text-3xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatHMS(workSeconds)}
                </div>
                {punchOutRequestedAt && (
                  <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    Requested at {formatTimeIST(punchOutRequestedAt)} IST
                  </div>
                )}
                {pendingPunchOutReason && (
                  <div className="text-xs text-zinc-700 dark:text-zinc-300 pt-1">
                    Reason: {pendingPunchOutReason}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={isCancellingEarlyOut}
                onClick={async () => {
                  setIsCancellingEarlyOut(true);
                  const ok = await cancelPunchOutRequest();
                  setIsCancellingEarlyOut(false);
                  if (ok) setIsBreakSheetOpen(false);
                }}
                className="w-full h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isCancellingEarlyOut ? "Cancelling..." : "Cancel Request & Resume Shift"}</span>
              </button>
            </div>
          ) : status === "WORKING" ? (
            <>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                    <Hourglass className="w-3.5 h-3.5" />
                    Time Left
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatHMS(remainingWorkSeconds)}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    to complete {Math.round(requiredWorkSeconds / 3600)}h shift
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Worked Today
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatHMS(creditedWorkSeconds)}
                  </div>
                  <div className="text-[11px] text-zinc-500">active session</div>
                </div>
              </div>

              <div className="space-y-3">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  Start a break
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {["Lunch", "Tea", "Client Call", "Meeting"].map((type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => {
                        void startBreak(type);
                        setIsBreakSheetOpen(false);
                      }}
                      className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs border border-zinc-200 dark:border-zinc-800 flex items-center justify-center gap-2 transition-colors"
                    >
                      <Coffee className="w-3.5 h-3.5 text-zinc-500" />
                      <span>{type}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handlePunchOutClick}
                  className="w-full h-9 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs flex items-center justify-center gap-2 transition-colors mt-2"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Punch Out for Today</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="p-5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-1">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Break Duration ({breakType})
                </div>
                <div className="text-3xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatHMS(breakSeconds)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 pt-1">
                  Shift Remaining: {formatHMS(remainingWorkSeconds)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  void resumeWork();
                  setIsBreakSheetOpen(false);
                }}
                className="w-full h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume Work Session</span>
              </button>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Early Punch Out Reason Sheet */}
      <BottomSheet
        isOpen={isPunchOutConfirmOpen}
        onClose={() => setIsPunchOutConfirmOpen(false)}
        title="Early Punch Out Request"
        subtitle={`Leaving before completing ${Math.round(requiredWorkSeconds / 3600)} hours pauses your timer until approved.`}
      >
        <form onSubmit={handleConfirmPunchOutAnyway} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Reason for leaving early
            </label>
            <input
              type="text"
              required
              value={punchOutReason}
              onChange={(e) => setPunchOutReason(e.target.value)}
              placeholder="e.g. Doctor's appointment, family emergency"
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <button
            type="submit"
            disabled={isSubmittingEarlyOut}
            className="w-full h-9 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isSubmittingEarlyOut ? "Submitting..." : "Submit Punch Out Request"}</span>
          </button>
        </form>
      </BottomSheet>
    </header>
  );
}
