"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Plus, Trash2, PartyPopper } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl } from "@/lib/config";

export function OwnerHolidayManager() {
  const { showToast } = useToast();
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  const fetchHolidays = async () => {
    try {
      setLoading(true);
      const res = await fetch(apiUrl("/api/holidays"));
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setHolidays(json.data);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHolidays();
  }, []);

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim() || !date) {
      showToast("Please provide both Title and Date for the holiday.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/holidays"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), date, description: description.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast(`Declared holiday "${title}" successfully.`, "success");
        setTitle("");
        setDate("");
        setDescription("");
        setIsAdding(false);
        fetchHolidays();
      } else {
        showToast(json.error || "Failed to declare holiday", "error");
      }
    } catch {
      showToast("Network error while declaring holiday", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const executeDeleteHoliday = async (target: { id: string; title: string }) => {
    try {
      const res = await fetch(apiUrl(`/api/holidays?id=${encodeURIComponent(target.id)}`), {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast(`Holiday "${target.title}" removed.`, "success");
        fetchHolidays();
      } else {
        showToast(json.error || "Failed to delete holiday", "error");
      }
    } catch {
      showToast("Network error while deleting holiday", "error");
    }
  };

  return (
    <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void executeDeleteHoliday(deleteTarget);
        }}
        title="Remove Company Holiday"
        message={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.title}" from the company holiday calendar?`
            : ""
        }
        confirmText="Remove Holiday"
        isDestructive
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h3 className="font-bold text-lg text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <PartyPopper className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Company Holidays Management
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Declare official company holidays reflected across all employee calendars.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs flex items-center gap-2 transition-all shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{isAdding ? "Cancel" : "Declare New Holiday"}</span>
        </button>
      </div>

      {isAdding && (
        <form
          onSubmit={handleAddHoliday}
          className="p-4 rounded-lg bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 space-y-4 text-xs"
        >
          <h4 className="font-bold text-blue-900 dark:text-blue-300 text-sm">
            Declare Official Holiday
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Holiday Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Independence Day, Diwali"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1">
              Description / Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. National holiday - Office Closed"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-all"
          >
            {submitting ? "Publishing..." : "Save & Publish Holiday"}
          </button>
        </form>
      )}

      {loading ? (
        <div className="p-6 text-center text-zinc-500">Loading holidays...</div>
      ) : holidays.length === 0 ? (
        <div className="p-6 text-center text-zinc-500 dark:text-zinc-400 text-xs">
          No declared holidays yet. Click &ldquo;Declare New Holiday&rdquo; above to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {holidays.map((h) => {
            const hDate = new Date(h.date).toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            return (
              <div
                key={h.id}
                className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700/80 flex items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-500" />
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">{h.title}</span>
                  </div>
                  <div className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                    {hDate}
                  </div>
                  {h.description && (
                    <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                      {h.description}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ id: h.id, title: h.title })}
                  className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all"
                  title="Remove Holiday"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
