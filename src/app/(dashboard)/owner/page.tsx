"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { CommandMetrics } from "@/components/owner/CommandMetrics";
import { NeedsAttentionQueue } from "@/components/owner/NeedsAttentionQueue";
import { AIOwnerAssistant } from "@/components/owner/AIOwnerAssistant";
import { RealtimeTeamView } from "@/components/owner/RealtimeTeamView";
import { EmployeeInspectorDrawer } from "@/components/owner/EmployeeInspectorDrawer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Plus, Download } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import { getISTDateParts, getISTDateString } from "@/lib/attendance/dateUtils";

function escapeCsvCell(val: unknown): string {
  let str = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\r\n]/.test(str)) str = `"${str.replace(/"/g, '""')}"`;
  return str;
}

export default function OwnerDashboardPage() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [teamStatus, setTeamStatus] = useState<any[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [inspectedEmployeeId, setInspectedEmployeeId] = useState<string | null>(null);

  const firstName = session?.user?.name ? session.user.name.split(" ")[0] : "Founder";
  const hour = getISTDateParts()?.hours ?? new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const fetchTeamStatus = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const res = await fetch(apiUrl("/api/attendance/team-status"));
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setTeamStatus(json.data);
      }
    } catch {
      // silent
    } finally {
      setTeamLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeamStatus();
    const interval = setInterval(fetchTeamStatus, 30_000);
    return () => clearInterval(interval);
  }, [fetchTeamStatus]);

  const handleExportBrief = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const [finRes, leadsRes, projectsRes, attRes] = await Promise.all([
        fetch(apiUrl("/api/finance")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(apiUrl("/api/leads?limit=100")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(apiUrl("/api/projects?limit=100")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(apiUrl("/api/attendance/team-status")).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      const metrics = finRes?.data?.metrics || {};
      const team = Array.isArray(attRes?.data) ? attRes.data : [];
      const present = team.filter((t: any) => t.status !== "OFFLINE").length;

      const rows = [
        ["Metric", "Value"],
        ["Generated At", new Date().toISOString()],
        ["Active Pipeline Value (INR)", metrics.pipelineValue ?? 0],
        ["Total Billed Revenue (INR)", metrics.totalBilling ?? 0],
        ["Collected Revenue (INR)", metrics.paidBilling ?? 0],
        ["Pending Collections (INR)", metrics.pendingBilling ?? 0],
        ["Overdue Payments (INR)", metrics.overdueBilling ?? 0],
        ["Total CRM Leads", Array.isArray(leadsRes?.data) ? leadsRes.data.length : 0],
        ["Active Projects", Array.isArray(projectsRes?.data) ? projectsRes.data.length : 0],
        ["Staff Present Today", `${present} / ${team.length}`],
      ];

      const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ess-executive-brief-${getISTDateString()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Executive brief exported as CSV.", "success");
    } catch {
      showToast("Failed to export executive brief.", "error");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title={`${greeting}, ${firstName}`}
        description="Live pipeline, collections, pending exceptions, and team presence across ESS."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportBrief}
              className="h-9 px-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" />
              <span>{exporting ? "Exporting..." : "Export Brief"}</span>
            </button>
            <Link
              href="/leads"
              className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs transition-colors inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Lead</span>
            </Link>
          </div>
        }
      />

      {/* Tier 1: Clickable Operational KPIs */}
      <section aria-label="Key Metrics">
        <CommandMetrics teamStatus={teamStatus} />
      </section>

      {/* Tier 2: Action Queue & Live Team Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7">
          <NeedsAttentionQueue
            onSelectEmployee={(empId) => setInspectedEmployeeId(empId)}
            onActionComplete={fetchTeamStatus}
          />
        </div>
        <div className="xl:col-span-5">
          <RealtimeTeamView
            teamStatus={teamStatus}
            teamLoading={teamLoading}
            onSelectEmployee={(empId) => setInspectedEmployeeId(empId)}
          />
        </div>
      </section>

      {/* Tier 3: Executive Database Brief */}
      <section>
        <AIOwnerAssistant />
      </section>

      <EmployeeInspectorDrawer
        employeeId={inspectedEmployeeId}
        onClose={() => setInspectedEmployeeId(null)}
        onActionSuccess={fetchTeamStatus}
        viewerRole={session?.user?.role}
        viewerPermissions={(session?.user?.permissions as string[]) || []}
      />
    </div>
  );
}
