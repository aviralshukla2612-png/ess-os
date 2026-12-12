"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { TrendingUp, IndianRupee, AlertCircle, FolderKanban, Users } from "lucide-react";
import { apiUrl } from "@/lib/config";

interface FinanceSnapshot {
  pipelineValue: number;
  totalBilling: number;
  upcoming: number;
  overdue: number;
  overdueCount: number;
}

export function CommandMetrics({ teamStatus }: { teamStatus?: any[] }) {
  const [financeData, setFinanceData] = useState<FinanceSnapshot | null>(null);
  const [leadCount, setLeadCount] = useState<number>(0);
  const [projectCount, setProjectCount] = useState<number>(0);
  const [attendanceStats, setAttendanceStats] = useState<{ present: number; total: number }>({
    present: 0,
    total: 0,
  });

  useEffect(() => {
    if (Array.isArray(teamStatus)) {
      const total = teamStatus.length;
      const present = teamStatus.filter((e: any) => e.status !== "OFFLINE").length;
      setAttendanceStats({ present, total });
    }
  }, [teamStatus]);

  const shouldFetchTeam = !Array.isArray(teamStatus);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const [finRes, leadRes, prjRes, attRes] = await Promise.all([
          fetch(apiUrl("/api/finance")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(apiUrl("/api/leads?limit=100")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(apiUrl("/api/projects?limit=100")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          shouldFetchTeam
            ? fetch(apiUrl("/api/attendance/team-status"))
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        if (finRes?.success && finRes.data) {
          const invoices = Array.isArray(finRes.data.invoices) ? finRes.data.invoices : [];
          const overdueCount = invoices.filter((i: any) => i.status === "OVERDUE").length;
          const m = finRes.data.metrics || {};

          setFinanceData({
            pipelineValue: Number(m.pipelineValue || 0),
            totalBilling: Number(m.totalBilling || 0),
            upcoming: Number(m.pendingBilling || 0),
            overdue: Number(m.overdueBilling || 0),
            overdueCount,
          });
        }
        if (leadRes?.success && Array.isArray(leadRes.data)) {
          const openLeads = leadRes.data.filter(
            (l: any) => l.status !== "WON" && l.status !== "LOST"
          ).length;
          setLeadCount(openLeads);
        }
        if (prjRes?.success && Array.isArray(prjRes.data)) {
          const activeProjects = prjRes.data.filter(
            (p: any) => p.status !== "COMPLETED" && p.status !== "CANCELLED"
          ).length;
          setProjectCount(activeProjects);
        }
        if (attRes?.success && Array.isArray(attRes.data)) {
          const total = attRes.data.length;
          const present = attRes.data.filter((e: any) => e.status !== "OFFLINE").length;
          setAttendanceStats({ present, total });
        }
      } catch {
        // silent fallback
      }
    };

    fetchMetrics();
  }, [shouldFetchTeam]);

  const formatInrCompact = (amount: number) => {
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
    return `₹${amount.toLocaleString("en-IN")}`;
  };

  const hasOverdue = (financeData?.overdueCount || 0) > 0;

  const metrics = [
    {
      title: "Active Pipeline",
      value: formatInrCompact(financeData?.pipelineValue || 0),
      subtext: `${leadCount} open leads`,
      href: "/leads",
      icon: <TrendingUp className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors" />,
      alert: false,
    },
    {
      title: "Pending Collections",
      value: formatInrCompact(financeData?.upcoming || 0),
      subtext: "Upcoming invoices",
      href: "/finance?status=UNPAID",
      icon: <IndianRupee className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors" />,
      alert: false,
    },
    {
      title: "Overdue Payments",
      value: formatInrCompact(financeData?.overdue || 0),
      subtext: `${financeData?.overdueCount || 0} invoice${financeData?.overdueCount === 1 ? "" : "s"} overdue`,
      href: "/finance?status=OVERDUE",
      icon: (
        <AlertCircle
          className={`w-4 h-4 transition-colors ${
            hasOverdue
              ? "text-red-500"
              : "text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200"
          }`}
        />
      ),
      alert: hasOverdue,
    },
    {
      title: "Active Projects",
      value: String(projectCount),
      subtext: "Delivery board",
      href: "/projects",
      icon: <FolderKanban className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors" />,
      alert: false,
    },
    {
      title: "Team Present",
      value: `${attendanceStats.present} / ${attendanceStats.total}`,
      subtext: "Live attendance",
      href: "/attendance",
      icon: <Users className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors" />,
      alert: false,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {metrics.map((m, idx) => (
        <Link
          key={idx}
          href={m.href}
          className="group bg-white dark:bg-[#111113] rounded-lg p-4 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {m.title}
            </span>
            {m.icon}
          </div>

          <div className="space-y-0.5">
            <div
              className={`text-2xl font-semibold tracking-tight tabular-nums leading-none ${
                m.alert
                  ? "text-red-600 dark:text-red-400"
                  : "text-zinc-950 dark:text-zinc-50"
              }`}
            >
              {m.value}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 pt-1 truncate">
              {m.subtext}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
