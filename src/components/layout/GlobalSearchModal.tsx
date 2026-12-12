"use client";

import React, { useState, useEffect } from "react";
import { Search, X, FolderKanban, Target, Users, UserCheck } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { usePrototypeStore } from "@/lib/prototypeStore";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onInspectEmployee?: (employeeId: string) => void;
}

export function GlobalSearchModal({ isOpen, onClose, onInspectEmployee }: Props) {
  const { data: session } = useSession();
  const role = session?.user?.role || "EMPLOYEE";
  const canViewCommercial = role === "OWNER" || role === "SUB_ADMIN" || role === "SALES";
  const canQuickInspect = role === "OWNER" || role === "SUB_ADMIN";

  const [query, setQuery] = useState("");
  const { leads, clients, projects, employees } = usePrototypeStore();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();

  const matchedLeads = canViewCommercial
    ? (leads || [])
        .filter(
          (l) =>
            (l.clientName || "").toLowerCase().includes(q) ||
            (l.contactPerson || "").toLowerCase().includes(q) ||
            (l.leadNumber || "").toLowerCase().includes(q)
        )
        .slice(0, 8)
    : [];

  const matchedClients = canViewCommercial
    ? (clients || [])
        .filter(
          (c) =>
            (c.companyName || "").toLowerCase().includes(q) ||
            (c.contactPerson || "").toLowerCase().includes(q) ||
            (c.clientCode || "").toLowerCase().includes(q)
        )
        .slice(0, 8)
    : [];

  const matchedProjects = (projects || [])
    .filter(
      (p) =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.clientName || "").toLowerCase().includes(q) ||
        (p.projectCode || "").toLowerCase().includes(q)
    )
    .slice(0, 8);

  const matchedEmployees = (employees || [])
    .filter(
      (e) =>
        (e.name || "").toLowerCase().includes(q) ||
        (e.designation || "").toLowerCase().includes(q) ||
        (e.employeeId || "").toLowerCase().includes(q)
    )
    .slice(0, 8);

  const totalMatches =
    matchedLeads.length +
    matchedClients.length +
    matchedProjects.length +
    matchedEmployees.length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-zinc-950/50 flex items-start justify-center pt-16 sm:pt-24 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Global Search"
        className="w-full max-w-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-elevated overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              canViewCommercial
                ? "Search leads, clients, projects, team..."
                : "Search projects and team..."
            }
            className="w-full bg-transparent text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 text-sm outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 text-xs">
          {totalMatches === 0 && (
            <div className="py-10 text-center text-zinc-500 dark:text-zinc-400">
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          )}

          {matchedLeads.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[11px] text-zinc-400 px-2 pb-0.5">
                <Target className="w-3.5 h-3.5" />
                <span>Leads ({matchedLeads.length})</span>
              </div>
              {matchedLeads.map((l) => (
                <Link
                  key={l.id}
                  href={`/leads/${l.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {l.clientName}
                    </div>
                    <div className="text-[11px] text-zinc-500 tabular-nums">
                      {l.contactPerson || "—"} · ₹{Number(l.leadValue || 0).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 shrink-0 ml-2">
                    {l.stage}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {matchedClients.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[11px] text-zinc-400 px-2 pb-0.5">
                <Users className="w-3.5 h-3.5" />
                <span>Clients ({matchedClients.length})</span>
              </div>
              {matchedClients.map((c) => (
                <Link
                  key={c.id}
                  href={`/clients/${c.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {c.companyName}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {c.contactPerson || "—"} · {c.email || "—"}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 shrink-0 ml-2">
                    {c.clientCode}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {matchedProjects.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[11px] text-zinc-400 px-2 pb-0.5">
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Projects ({matchedProjects.length})</span>
              </div>
              {matchedProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      Client: {p.clientName || "—"}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 shrink-0 ml-2">
                    {p.progress ?? 0}%
                  </span>
                </Link>
              ))}
            </div>
          )}

          {matchedEmployees.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[11px] text-zinc-400 px-2 pb-0.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Team ({matchedEmployees.length})</span>
              </div>
              {matchedEmployees.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group gap-2"
                >
                  <Link
                    href={`/employees/${e.id}`}
                    onClick={onClose}
                    className="min-w-0 flex-1"
                  >
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {e.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {e.designation || "Team Member"} · {e.email || "—"}
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canQuickInspect && onInspectEmployee && (
                      <button
                        type="button"
                        onClick={() => {
                          onInspectEmployee(e.id);
                          onClose();
                        }}
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity"
                      >
                        Inspect
                      </button>
                    )}
                    <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {e.employeeId}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 flex items-center justify-between">
          <span>Quick navigation across ESS OS</span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
            ESC
          </kbd>
        </div>
      </div>
    </div>
  );
}
