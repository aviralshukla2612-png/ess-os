"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { User } from "lucide-react";
import { apiUrl } from "@/lib/config";

export function RealtimeTeamView({
  teamStatus,
  teamLoading,
  onSelectEmployee,
}: {
  teamStatus?: any[];
  teamLoading?: boolean;
  onSelectEmployee?: (employeeId: string) => void;
}) {
  const [internalTeam, setInternalTeam] = useState<any[]>([]);
  const [internalLoading, setInternalLoading] = useState(true);

  const isControlled = Array.isArray(teamStatus);
  const teamMembers = isControlled ? teamStatus : internalTeam;
  const loading = isControlled ? Boolean(teamLoading) : internalLoading;

  useEffect(() => {
    if (isControlled) return;
    const fetchTeamStatus = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(apiUrl("/api/attendance/team-status"));
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setInternalTeam(json.data);
        }
      } catch {
        // ignore transient network drop
      } finally {
        setInternalLoading(false);
      }
    };
    fetchTeamStatus();
    const interval = setInterval(fetchTeamStatus, 30_000);
    return () => clearInterval(interval);
  }, [isControlled]);

  const activeCount = teamMembers.filter((m) => m.status === "WORKING").length;

  const getStatusPill = (status?: string) => {
    const s = (status || "").toUpperCase();
    if (s === "WORKING") {
      return {
        dot: "bg-emerald-500",
        pill: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20",
        label: "Working",
      };
    }
    if (s === "ON_BREAK" || s === "BREAK") {
      return {
        dot: "bg-amber-500",
        pill: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20",
        label: "On Break",
      };
    }
    return {
      dot: "bg-zinc-400",
      pill: "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700",
      label: s === "OFFLINE" ? "Offline" : status || "Offline",
    };
  };

  return (
    <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Team Presence
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Live workforce work sessions today.
          </p>
        </div>

        <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20 shrink-0">
          {activeCount} / {teamMembers.length} active
        </span>
      </div>

      {loading ? (
        <div className="p-4 space-y-2.5">
          <div className="h-11 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          <div className="h-11 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          <div className="h-11 rounded-md bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
        </div>
      ) : teamMembers.length === 0 ? (
        <div className="p-8 text-center text-zinc-500 text-xs">
          No active employee profiles found.
        </div>
      ) : (
        <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 max-h-[420px] overflow-y-auto">
          {teamMembers.map((m) => {
            const initial = (m.name || "E").trim().charAt(0).toUpperCase() || "E";
            const profileHref = m.id ? `/employees/${m.id}` : "/employees";
            const st = getStatusPill(m.status);
            const rowInner = (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    {m.avatar ? (
                      <img
                        src={m.avatar}
                        alt={m.name || "Employee"}
                        className="w-8 h-8 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 bg-white"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          e.currentTarget.nextElementSibling?.classList.remove("hidden");
                          e.currentTarget.nextElementSibling?.classList.add("flex");
                        }}
                      />
                    ) : null}
                    <div
                      className={`${
                        m.avatar ? "hidden" : "flex"
                      } w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 items-center justify-center text-zinc-700 dark:text-zinc-300 font-medium text-xs`}
                    >
                      {initial || <User className="w-3.5 h-3.5" />}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-[13px] text-zinc-900 dark:text-zinc-100 truncate">
                        {m.name || "Team Member"}
                      </span>
                      {m.isSecondHalf && (
                        <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/20">
                          2nd Half
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {m.designation || "Staff"}
                      {m.punchInIST ? ` · In ${m.punchInIST}` : ""}
                      {m.project ? ` · ${m.project}` : ""}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${st.pill}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    {st.label}
                  </span>
                  {m.duration && (
                    <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                      {m.duration}
                    </span>
                  )}
                </div>
              </>
            );

            if (onSelectEmployee && m.id) {
              return (
                <button
                  key={m.id || m.name}
                  type="button"
                  onClick={() => onSelectEmployee(m.id)}
                  className="w-full text-left px-4 py-2.5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  {rowInner}
                </button>
              );
            }

            return (
              <Link
                key={m.id || m.name}
                href={profileHref}
                className="px-4 py-2.5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors flex items-center justify-between gap-3"
              >
                {rowInner}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
