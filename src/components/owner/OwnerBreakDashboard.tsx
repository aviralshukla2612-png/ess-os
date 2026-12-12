"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Coffee, Clock, CheckCircle2, ArrowUpRight } from "lucide-react";
import { apiUrl } from "@/lib/config";
import { formatTimeIST } from "@/lib/attendance/dateUtils";

export function OwnerBreakDashboard({
  inspectedEmployee,
  onSelectEmployee,
}: {
  inspectedEmployee?: string;
  onSelectEmployee?: (employeeId: string) => void;
}) {
  const [breaks, setBreaks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBreaks = async () => {
      try {
        const res = await fetch(apiUrl("/api/attendance/breaks/today"));
        const json = await res.json();
        if (json.success && json.data) {
          setBreaks(json.data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchBreaks();
    const interval = setInterval(fetchBreaks, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
          <Coffee className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          Today's Employee Breaks
        </h2>
        <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
          Live Tracking
        </span>
      </div>

      {loading ? (
        <div className="p-8 text-center text-zinc-500">Loading break data...</div>
      ) : breaks.filter(b => !inspectedEmployee || inspectedEmployee === "ALL" || b.employeeId === inspectedEmployee).length === 0 ? (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 text-center text-zinc-500">
          <Clock className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">No Breaks Yet</h3>
          <p>No employees have taken a break today.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {breaks.filter(b => !inspectedEmployee || inspectedEmployee === "ALL" || b.employeeId === inspectedEmployee).map((b) => {
            const empId = b.employee?.id || b.employeeId;
            const name = b.employee?.user?.name || "Unknown Employee";
            const type = b.statusType || "Break";
            const reason = b.notes || "No reason provided";
            const started = formatTimeIST(b.startedAt);
            const ended = b.endedAt ? formatTimeIST(b.endedAt) : null;
            
            let durationStr = "Ongoing";
            if (b.endedAt) {
              const startMs = new Date(b.startedAt).getTime();
              const endMs = new Date(b.endedAt).getTime();
              const mins = Math.round((endMs - startMs) / 60000);
              durationStr = `${mins} min`;
            }

            const cardContent = (
              <>
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-xl transition-all ${
                    ended 
                      ? "bg-zinc-50 dark:bg-zinc-800 text-zinc-500 group-hover:bg-zinc-100 dark:group-hover:bg-zinc-700" 
                      : "bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 group-hover:bg-orange-100 dark:group-hover:bg-orange-900/60"
                  }`}>
                    {ended ? <CheckCircle2 className="w-6 h-6" /> : <Coffee className="w-6 h-6" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1">
                        <span>{name}</span>
                        <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-all -translate-y-0.5 text-blue-500 shrink-0" />
                      </h4>
                      {!ended && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase font-mono bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                          Active Now
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">{type}</span> • {reason}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {durationStr}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono mt-1">
                    {started} {ended ? `- ${ended}` : ""} IST
                  </div>
                </div>
              </>
            );

            if (onSelectEmployee && empId) {
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectEmployee(empId)}
                  className="w-full text-left p-5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer group"
                >
                  {cardContent}
                </button>
              );
            }

            return (
              <Link
                key={b.id}
                href={`/employees/${empId}`}
                className="p-5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer group"
              >
                {cardContent}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
