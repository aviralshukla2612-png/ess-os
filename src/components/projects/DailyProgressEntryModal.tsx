"use client";

import React, { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import {
  AlertTriangle,
  CheckCircle2,
  AlertOctagon,
  Clock,
  ShieldAlert,
  Globe,
  Lock,
} from "lucide-react";

interface ProjectOption {
  id: string;
  name: string;
  projectCode?: string;
  clientName?: string;
}

interface DailyProgressEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  fixedProject?: ProjectOption;
  availableProjects?: ProjectOption[];
}

export function DailyProgressEntryModal({
  isOpen,
  onClose,
  onSuccess,
  fixedProject,
  availableProjects = [],
}: DailyProgressEntryModalProps) {
  const { showToast } = useToast();

  const [selectedProjectId, setSelectedProjectId] = useState<string>(fixedProject?.id || "");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [blockers, setBlockers] = useState("");
  const [healthStatus, setHealthStatus] = useState<
    "ON_TRACK" | "AT_RISK" | "BLOCKED" | "WAITING_ON_CLIENT"
  >("ON_TRACK");
  const [visibility, setVisibility] = useState<"INTERNAL" | "CLIENT_VISIBLE">("INTERNAL");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showBlockerInput, setShowBlockerInput] = useState(false);

  React.useEffect(() => {
    if (fixedProject?.id) {
      setSelectedProjectId(fixedProject.id);
    }
  }, [fixedProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProjectId = fixedProject?.id || (selectedProjectId ? selectedProjectId : undefined);

    if (!title.trim()) {
      showToast("Please enter an update summary headline", "error");
      return;
    }

    if (!content.trim()) {
      showToast("Please enter detailed work notes", "error");
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch(apiUrl("/api/daily-updates"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: targetProjectId,
          title: title.trim(),
          content: content.trim(),
          blockers: blockers.trim() || undefined,
          healthStatus,
          visibility: targetProjectId ? visibility : "INTERNAL",
        }),
      });

      const json = await res.json();
      if (json.success) {
        showToast(
          visibility === "CLIENT_VISIBLE" && targetProjectId
            ? "Progress update published to team and Client Portal."
            : "Internal daily progress update saved.",
          "success"
        );
        setTitle("");
        setContent("");
        setBlockers("");
        setHealthStatus("ON_TRACK");
        setVisibility("INTERNAL");
        setShowBlockerInput(false);
        onClose();
        onSuccess?.();
      } else {
        showToast(json.error || "Failed to post daily update", "error");
      }
    } catch {
      showToast("An unexpected error occurred", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedProj = availableProjects.find((p) => p.id === selectedProjectId);
  const currentProjectName = fixedProject?.name || selectedProj?.name;
  const hasProject = Boolean(fixedProject?.id || selectedProjectId);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Post Daily Progress Update"
      subtitle={
        currentProjectName
          ? `Submit your work summary and progress for ${currentProjectName}.`
          : "Submit your work summary and progress for today."
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {!fixedProject && (
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Select Project Workspace <span className="text-zinc-400 font-normal">(Optional)</span>
            </label>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-medium"
            >
              <option value="">-- General Work / No Specific Project --</option>
              {availableProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode ? `[${p.projectCode}] ` : ""}
                  {p.name} {p.clientName ? `(${p.clientName})` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Visibility Control (Defaults strictly to INTERNAL to prevent accidental client portal leaks) */}
        {hasProject && (
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-2">
              Visibility Audience
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVisibility("INTERNAL")}
                className={`p-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  visibility === "INTERNAL"
                    ? "bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900"
                    : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Internal Team Only</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility("CLIENT_VISIBLE")}
                className={`p-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  visibility === "CLIENT_VISIBLE"
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Share on Client Portal</span>
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              {visibility === "CLIENT_VISIBLE"
                ? "This update will be visible to the client on their live portal link."
                : "Private to your internal team. Clients will not see this entry."}
            </p>
          </div>
        )}

        {/* Health Status Pills */}
        <div>
          <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-2">
            Execution Health Status
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setHealthStatus("ON_TRACK")}
              className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                healthStatus === "ON_TRACK"
                  ? "bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>On Track</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHealthStatus("WAITING_ON_CLIENT");
                setShowBlockerInput(true);
              }}
              className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                healthStatus === "WAITING_ON_CLIENT"
                  ? "bg-sky-50 dark:bg-sky-500/20 border-sky-500 text-sky-700 dark:text-sky-300 shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100"
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              <span>Client Wait</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHealthStatus("AT_RISK");
                setShowBlockerInput(true);
              }}
              className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                healthStatus === "AT_RISK"
                  ? "bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300 shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>At Risk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHealthStatus("BLOCKED");
                setShowBlockerInput(true);
              }}
              className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                healthStatus === "BLOCKED"
                  ? "bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300 shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100"
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5 text-rose-500" />
              <span>Blocked</span>
            </button>
          </div>
        </div>

        {/* Update Headline */}
        <div>
          <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
            Summary Headline *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Completed Checkout Integration & Staging Deployment"
            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-medium"
          />
        </div>

        {/* Detailed Work Notes */}
        <div>
          <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
            Detailed Work Notes *
          </label>
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="• Finalized payment checkout flows&#10;• Updated responsive navigation&#10;• Verified staging builds across mobile and desktop"
            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-mono leading-relaxed text-[11px]"
          />
        </div>

        {/* Blockers & Dependencies */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span>Blockers / Client Dependencies (Optional)</span>
            </label>
            {!showBlockerInput && (
              <button
                type="button"
                onClick={() => setShowBlockerInput(true)}
                className="text-[11px] text-blue-600 dark:text-blue-400 font-bold hover:underline"
              >
                + Add Blocker
              </button>
            )}
          </div>

          {showBlockerInput && (
            <textarea
              rows={2}
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="e.g. Awaiting client confirmation on payment credentials or design sign-off..."
              className="w-full bg-amber-50/50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/60 rounded-xl p-3 text-amber-900 dark:text-amber-200 outline-none focus:border-amber-500 transition-all text-[11px]"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
        >
          <span>
            {isSubmitting
              ? "Saving Update..."
              : visibility === "CLIENT_VISIBLE" && hasProject
              ? "Publish to Team & Client Portal"
              : "Save Internal Daily Update"}
          </span>
        </button>
      </form>
    </BottomSheet>
  );
}
