"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useWorkClock } from "@/lib/workClockContext";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import {
  formatDateTimeIST,
  getISTDateParts,
} from "@/lib/attendance/dateUtils";
import {
  CheckCircle2,
  FileText,
  Send,
  Plus,
  RefreshCw,
  FolderKanban,
  Clock,
  ExternalLink,
  CalendarOff,
} from "lucide-react";

interface DeskTask {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  isMostImportant: boolean;
  deadline: string | null;
}

interface DeskProject {
  id: string;
  name: string;
  projectNumber: string;
  status: string;
  roleInProject: string;
}

interface DeskNote {
  id: string;
  projectId: string;
  projectName: string;
  text: string;
  createdAt: string;
}

export default function EmployeeDeskPage() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const {
    status: clockStatus,
    workSeconds,
    breakSeconds,
    formatHMS,
    punchInTime,
    requiredWorkSeconds,
    remainingWorkSeconds,
    targetPunchOutTime,
  } = useWorkClock();

  const userName = session?.user?.name ? session.user.name.split(" ")[0] : "Team Member";

  const getGreeting = () => {
    const hour = getISTDateParts()?.hours ?? new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  const [tasks, setTasks] = useState<DeskTask[]>([]);
  const [projects, setProjects] = useState<DeskProject[]>([]);
  const [notes, setNotes] = useState<DeskNote[]>([]);
  const [balances, setBalances] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState(false);
  const [inspectedProject, setInspectedProject] = useState<DeskProject | null>(null);
  const [drawerNoteText, setDrawerNoteText] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [newNoteText, setNewNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const fetchDesk = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const empIdParam = session?.user?.employeeId
        ? `?employeeId=${encodeURIComponent(session.user.employeeId)}`
        : "";
      const [res, leaveRes] = await Promise.all([
        fetch(apiUrl("/api/employee/desk")),
        session?.user?.employeeId
          ? fetch(apiUrl(`/api/attendance/leave${empIdParam}`)).catch(() => null)
          : Promise.resolve(null),
      ]);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load desk workspace");
      }
      setTasks(json.data.tasks || []);
      setProjects(json.data.projects || []);
      setNotes(json.data.notes || []);
      if (json.data.projects?.length > 0 && !selectedProjectId) {
        setSelectedProjectId(json.data.projects[0].id);
      }
      if (leaveRes && leaveRes.ok) {
        const leaveJson = await leaveRes.json().catch(() => null);
        if (leaveJson?.success && leaveJson.data?.balances) {
          setBalances(leaveJson.data.balances);
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, session?.user?.employeeId]);

  useEffect(() => {
    fetchDesk();
  }, [fetchDesk]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim() || !selectedProjectId || savingNote) return;

    setSavingNote(true);
    try {
      const res = await fetch(apiUrl("/api/employee/desk"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: selectedProjectId,
          content: newNoteText.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save note");
      }
      setNotes((prev) => [json.data, ...prev]);
      setNewNoteText("");
      setIsNoteSheetOpen(false);
      showToast("Work note saved to project log.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save note", "error");
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddDrawerNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerNoteText.trim() || !inspectedProject || savingNote) return;

    setSavingNote(true);
    try {
      const res = await fetch(apiUrl("/api/employee/desk"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: inspectedProject.id,
          content: drawerNoteText.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save note");
      }
      setNotes((prev) => [json.data, ...prev]);
      setDrawerNoteText("");
      showToast("Work note saved to project log.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save note", "error");
    } finally {
      setSavingNote(false);
    }
  };

  const toggleTaskStatus = async (task: DeskTask, newStatus: string) => {
    setUpdatingTaskId(task.id);
    try {
      const res = await fetch(apiUrl(`/api/projects/${task.projectId}/tasks/${task.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update task");
      }
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)));
      showToast(`Task marked ${newStatus}.`, "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update task", "error");
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const activeProject = projects[0] || null;
  const isTaskDone = (st: string) => st === "COMPLETED" || st === "DONE";
  const activeTask =
    tasks.find((t) => t.status === "IN_PROGRESS") ||
    tasks.find((t) => !isTaskDone(t.status)) ||
    null;

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title={`${getGreeting()}, ${userName}`}
        description="Your live work session, assigned project tasks, and persistent work log."
        badge={session?.user?.role || "EMPLOYEE"}
        actions={
          <button
            type="button"
            disabled={projects.length === 0}
            onClick={() => setIsNoteSheetOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-50 transition-colors shadow-xs flex items-center gap-1.5 touch-target"
          >
            <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Add Work Note</span>
          </button>
        }
      />

      {/* Live Work Clock Status Card */}
      <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                clockStatus === "WORKING"
                  ? "bg-emerald-500"
                  : clockStatus === "ON_BREAK" || clockStatus === "PUNCH_OUT_PENDING"
                  ? "bg-amber-500"
                  : clockStatus === "DAY_COMPLETE"
                  ? "bg-blue-500"
                  : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
            <span
              className={`text-[11px] font-semibold uppercase tracking-wider ${
                clockStatus === "WORKING"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : clockStatus === "ON_BREAK" || clockStatus === "PUNCH_OUT_PENDING"
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {clockStatus === "WORKING"
                ? "ACTIVE WORK SESSION"
                : clockStatus === "ON_BREAK"
                ? "ON BREAK"
                : clockStatus === "PUNCH_OUT_PENDING"
                ? "EARLY PUNCH-OUT PENDING • CLOCK PAUSED"
                : clockStatus === "DAY_COMPLETE"
                ? "SHIFT COMPLETE"
                : "NOT PUNCHED IN"}
            </span>
          </div>
          <span
            className={`text-xs font-mono font-semibold tabular-nums px-3 py-1 rounded-md border flex items-center gap-1.5 ${
              clockStatus === "WORKING"
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                : clockStatus === "ON_BREAK" || clockStatus === "PUNCH_OUT_PENDING"
                ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                : "bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {clockStatus === "ON_BREAK"
                ? `Break ${formatHMS(breakSeconds)}`
                : clockStatus === "PUNCH_OUT_PENDING"
                ? `Paused at ${formatHMS(workSeconds)}`
                : `${formatHMS(workSeconds)} Worked`}
            </span>
          </span>
        </div>

        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {activeProject ? activeProject.name : "ESS Operations Workspace"}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {activeTask
              ? `Active focus: ${activeTask.title}`
              : punchInTime
              ? `Punched in at ${punchInTime}`
              : "Use the Punch In button in the header to begin tracking today's shift."}
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-2">
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => setIsNoteSheetOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Quick Log Note</span>
            </button>
          )}
          <Link
            href="/projects"
            className="px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
          >
            <FolderKanban className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Assigned Projects ({projects.length})</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-xs">
          <span className="text-rose-700 dark:text-rose-300 font-semibold">{error}</span>
          <button
            type="button"
            onClick={fetchDesk}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Shift Target & Leave Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-zinc-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {requiredWorkSeconds <= 15000
                  ? "2nd Half Shift (4h Target)"
                  : "Standard Shift (10:00 AM–07:00 PM IST)"}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {clockStatus === "WORKING" || clockStatus === "ON_BREAK"
                  ? `Target punch-out: ${targetPunchOutTime} IST · Left: ${formatHMS(remainingWorkSeconds)}`
                  : punchInTime
                  ? `Punched in at ${punchInTime} IST`
                  : "Cutoff: 10:10 AM IST · After 1:00 PM IST marks 2nd Half"}
              </div>
            </div>
          </div>
          <Link
            href="/attendance"
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
          >
            Clock →
          </Link>
        </div>

        <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarOff className="w-4 h-4 text-zinc-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Leave Balances
              </div>
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                {balances
                  ? `Sick ${Math.max(0, (balances.sickLeaveTotal ?? 0) - (balances.sickLeaveUsed ?? 0))} · Casual ${Math.max(0, (balances.casualLeaveTotal ?? 0) - (balances.casualLeaveUsed ?? 0))} · Paid ${Math.max(0, (balances.paidLeaveTotal ?? 0) - (balances.paidLeaveUsed ?? 0))}`
                  : "View leave balances & apply"}
              </div>
            </div>
          </div>
          <Link
            href="/attendance/leave"
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
          >
            Apply →
          </Link>
        </div>
      </div>

      {/* Assigned Projects Quick Grid */}
      {projects.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-zinc-500" />
              <span>Assigned Projects ({projects.length})</span>
            </h2>
            <Link
              href="/projects"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open All Projects →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((p) => {
              const pTasks = tasks.filter((t) => t.projectId === p.id && !isTaskDone(t.status)).length;
              const pNotes = notes.filter((n) => n.projectId === p.id).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setInspectedProject(p);
                    setDrawerNoteText("");
                  }}
                  className="text-left p-4 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-xs text-zinc-950 dark:text-zinc-50 truncate">
                      {p.name}
                    </div>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                      {p.status ? p.status.replace(/_/g, " ") : "Active"}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {p.roleInProject || "Contributor"} · {pTasks} open task{pTasks === 1 ? "" : "s"} · {pNotes} note{pNotes === 1 ? "" : "s"}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Assigned Tasks Stack */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
          <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
            My Assigned Task Stack
          </h2>
          <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
            {tasks.length} TASKS
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-20 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 animate-pulse" />
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 text-center text-xs text-zinc-500">
            No tasks assigned to your account right now. Check your assigned projects for upcoming sprints.
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="p-4 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/projects/${task.projectId}`}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono hover:underline"
                      >
                        {task.projectName}
                      </Link>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-mono">
                        {task.status.replace(/_/g, " ")}
                      </span>
                      {task.deadline && (
                        <span className="text-[10px] font-mono text-zinc-400">
                          Due {new Date(task.deadline).toLocaleDateString("en-IN")}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {task.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isTaskDone(task.status) ? (
                      <button
                        type="button"
                        disabled={updatingTaskId === task.id}
                        onClick={() => toggleTaskStatus(task, "COMPLETED")}
                        className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition-colors touch-target"
                        title="Mark Complete"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingTaskId === task.id}
                        onClick={() => toggleTaskStatus(task, "IN_PROGRESS")}
                        className="text-xs font-bold text-emerald-600 hover:underline px-2 py-1"
                      >
                        Completed (Reopen)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Work Log Notes */}
      <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Work Log Notes</h2>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => setIsNoteSheetOpen(true)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              + Add Note
            </button>
          )}
        </div>

        {notes.length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-[#111113] border border-dashed border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
            No work log notes recorded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {notes.map((note) => (
              <div
                key={note.id}
                className="p-3.5 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400">
                    {note.projectName}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {formatDateTimeIST(note.createdAt, true)} IST
                  </span>
                </div>
                <div className="text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                  {note.text}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Slide-Over Project & Work-Log Sheet */}
      <BottomSheet
        isOpen={Boolean(inspectedProject)}
        onClose={() => setInspectedProject(null)}
        title={inspectedProject?.name || "Project Details"}
        subtitle={
          inspectedProject
            ? `${inspectedProject.roleInProject || "Contributor"} · ${inspectedProject.projectNumber || "Active Project"}`
            : ""
        }
      >
        {inspectedProject && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                {inspectedProject.status ? inspectedProject.status.replace(/_/g, " ") : "Active"}
              </span>
              <Link
                href={`/projects/${inspectedProject.id}`}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open Full Project</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                Your Tasks on This Project (
                {tasks.filter((t) => t.projectId === inspectedProject.id).length})
              </div>
              {tasks.filter((t) => t.projectId === inspectedProject.id).length === 0 ? (
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  No tasks assigned directly on this project. Log updates below or view the full project board.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {tasks
                    .filter((t) => t.projectId === inspectedProject.id)
                    .map((t) => (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {t.title}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                          {t.status}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <form onSubmit={handleAddDrawerNote} className="space-y-2.5 pt-1">
              <label className="font-semibold text-zinc-700 dark:text-zinc-300 block">
                Add Project Work Log Note
              </label>
              <textarea
                required
                rows={3}
                value={drawerNoteText}
                onChange={(e) => setDrawerNoteText(e.target.value)}
                placeholder={`Log your progress on ${inspectedProject.name}...`}
                className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={savingNote}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{savingNote ? "Saving..." : "Post Note to Project"}</span>
              </button>
            </form>

            <div className="space-y-1.5 pt-1">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                Recent Notes ({notes.filter((n) => n.projectId === inspectedProject.id).length})
              </div>
              {notes.filter((n) => n.projectId === inspectedProject.id).length === 0 ? (
                <div className="text-zinc-500 text-[11px]">No work notes posted for this project yet.</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {notes
                    .filter((n) => n.projectId === inspectedProject.id)
                    .map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1"
                      >
                        <div className="text-[10px] font-mono text-zinc-400">
                          {formatDateTimeIST(n.createdAt, true)} IST
                        </div>
                        <div className="text-zinc-800 dark:text-zinc-200 whitespace-pre-line">
                          {n.text}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Add Note Bottom Sheet */}
      <BottomSheet
        isOpen={isNoteSheetOpen}
        onClose={() => setIsNoteSheetOpen(false)}
        title="Add Quick Work Note"
        subtitle="Persisted directly to your assigned project log."
      >
        <form onSubmit={handleAddNote} className="space-y-4 text-xs">
          <div>
            <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1.5">
              Project
            </label>
            <select
              required
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl outline-none focus:border-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={4}
            value={newNoteText}
            onChange={(e) => setNewNoteText(e.target.value)}
            placeholder="Type your work log, test findings, or progress note..."
            className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs touch-target"
          >
            <Send className="w-4 h-4" />
            <span>{savingNote ? "Saving..." : "Save Work Note"}</span>
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
