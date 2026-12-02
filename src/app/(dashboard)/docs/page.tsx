"use client";

import React, { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  BookOpen,
  ArrowRight,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  History,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { apiUrl } from "@/lib/config";

interface DocVersion {
  id: string;
  version: number;
  content: string;
  changeReason: string;
  updatedBy: string;
  createdAt: string;
}

interface DocItem {
  id: string;
  projectId: string;
  project: string;
  projectCode: string;
  title: string;
  category: string;
  visibility?: string;
  approvalStatus?: string;
  approvedByName?: string | null;
  content: string;
  summary: string;
  version: string;
  versionNumber: number;
  updatedBy: string;
  updatedAt: string;
  versions: DocVersion[];
}

interface ProjectOption {
  id: string;
  name: string;
}

export default function DocsPage() {
  const { showToast } = useToast();
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<DocItem | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [selectedHistoryVersion, setSelectedHistoryVersion] = useState<DocVersion | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    projectId: "",
    title: "",
    category: "SPEC",
    visibility: "INTERNAL",
    approvalStatus: "DRAFT",
    content: "",
  });

  const fetchDocs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ limit: "50" });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(apiUrl(`/api/docs?${params.toString()}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load documents");
      }
      setDocs(Array.isArray(json.data) ? json.data : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load knowledge base");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  useEffect(() => {
    fetch(apiUrl("/api/projects?limit=100"))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) {
          setProjects(d.data.map((p: any) => ({ id: p.id, name: p.name })));
        }
      })
      .catch(() => {});
  }, []);

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch(apiUrl("/api/docs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create document");
      }
      showToast("Specification document saved (v1.0).", "success");
      setIsCreateOpen(false);
      setForm({ projectId: "", title: "", category: "SPEC", visibility: "INTERNAL", approvalStatus: "DRAFT", content: "" });
      fetchDocs();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to create document", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNewVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || saving) return;
    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/docs/${selectedDoc.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: editingContent,
          changeReason: changeReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to publish new version");
      }
      showToast(`Published v${selectedDoc.versionNumber + 1}.0 successfully.`, "success");
      setIsEditing(false);
      setSelectedDoc(null);
      setChangeReason("");
      fetchDocs();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update document", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        title="Project Living Knowledge Base"
        description="Version-controlled technical specifications, architecture docs, and project handovers."
        badge="KNOWLEDGE REPOSITORY"
        icon={<BookOpen className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>New Living Doc</span>
          </button>
        }
      />

      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Project Documentation Register ({docs.length})
            </h2>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search specs, architecture..."
              className="pl-8 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-28 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={fetchDocs}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : docs.length === 0 ? (
          <div className="p-10 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">No documents yet</p>
            <p className="text-xs text-zinc-500">
              Publish architecture specs, API runbooks, or handover guides tied to your projects.
            </p>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Document</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="p-6 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40 transition-all space-y-3 group"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400 font-mono">
                      {doc.project}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {doc.category}
                    </span>
                    {doc.visibility === "CLIENT_VISIBLE" && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300">
                        PORTAL SHARED
                      </span>
                    )}
                    {doc.approvalStatus === "APPROVED" && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        SIGNED ({doc.approvedByName || "CLIENT"})
                      </span>
                    )}
                    {doc.approvalStatus === "PENDING_APPROVAL" && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        PENDING SIGN-OFF
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono font-bold px-3 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                    {doc.version}
                  </span>
                </div>

                <div>
                  <h3 className="font-semibold text-base text-zinc-900 dark:text-zinc-100">
                    {doc.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed line-clamp-2">
                    {doc.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  <span>
                    Updated by:{" "}
                    <strong className="text-zinc-800 dark:text-zinc-200">{doc.updatedBy}</strong> (
                    {new Date(doc.updatedAt).toLocaleDateString("en-IN")})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDoc(doc);
                      setEditingContent(doc.content);
                      setIsEditing(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5"
                  >
                    <span>Inspect Spec &amp; History</span>
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Document Sheet */}
      <BottomSheet
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Publish Project Specification"
        subtitle="Creates version v1.0 with full change history tracking."
      >
        <form onSubmit={handleCreateDoc} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Project
              </label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
              >
                <option value="" disabled>
                  Select project...
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
              >
                <option value="SCOPE_OF_WORK">Scope of Work (SOW)</option>
                <option value="SPEC">Specification</option>
                <option value="ARCHITECTURE">Architecture</option>
                <option value="API">Integration Spec</option>
                <option value="RUNBOOK">Runbook</option>
                <option value="HANDOVER">Handover</option>
                <option value="GENERAL">General</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Visibility
              </label>
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
              >
                <option value="INTERNAL">Internal Team Only</option>
                <option value="CLIENT_VISIBLE">Share on Client Portal</option>
              </select>
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Client Approval
              </label>
              <select
                value={form.approvalStatus}
                onChange={(e) =>
                  setForm({
                    ...form,
                    approvalStatus: e.target.value,
                    visibility: e.target.value === "PENDING_APPROVAL" ? "CLIENT_VISIBLE" : form.visibility,
                  })
                }
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
              >
                <option value="DRAFT">Reference Only (No Sign-Off)</option>
                <option value="PENDING_APPROVAL">Request Client Digital Sign-Off</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Document Title
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Payment Webhook Security Architecture"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Content
            </label>
            <textarea
              required
              rows={8}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Write technical specifications, endpoints, or operational SOP..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 font-mono outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving || projects.length === 0}
            className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs"
          >
            {saving ? "Publishing..." : "Publish Document (v1.0)"}
          </button>
        </form>
      </BottomSheet>

      {/* Inspect / Version History Sheet */}
      <BottomSheet
        isOpen={Boolean(selectedDoc)}
        onClose={() => {
          setSelectedDoc(null);
          setIsEditing(false);
        }}
        title={selectedDoc ? `${selectedDoc.title} (${selectedDoc.version})` : ""}
        subtitle={selectedDoc ? `${selectedDoc.project} • ${selectedDoc.category}` : ""}
      >
        {selectedDoc && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? "Cancel Edit" : "Edit & Publish New Version"}</span>
              </button>
            </div>

            {isEditing ? (
              <form onSubmit={handleSaveNewVersion} className="space-y-3">
                <textarea
                  required
                  rows={8}
                  value={editingContent}
                  onChange={(e) => setEditingContent(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 font-mono outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="Summary of changes in this revision..."
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  {saving ? "Saving..." : `Publish v${selectedDoc.versionNumber + 1}.0`}
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 whitespace-pre-wrap font-mono leading-relaxed max-h-64 overflow-y-auto">
                {selectedDoc.content}
              </div>
            )}

            {selectedDoc.versions.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="font-bold flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <History className="w-3.5 h-3.5 text-blue-500" />
                  <span>Version History ({selectedDoc.versions.length})</span>
                </div>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {selectedDoc.versions.map((v) => (
                    <button
                      type="button"
                      key={v.id}
                      onClick={() =>
                        setSelectedHistoryVersion((prev) => (prev?.id === v.id ? null : v))
                      }
                      className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        selectedHistoryVersion?.id === v.id
                          ? "bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700"
                          : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      <div>
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          v{v.version}.0
                        </span>{" "}
                        <span className="text-zinc-600 dark:text-zinc-300">
                          — {v.changeReason || "Revision"}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {v.updatedBy} • {new Date(v.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </button>
                  ))}
                </div>
                {selectedHistoryVersion && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-blue-200 dark:border-blue-800 space-y-1.5">
                    <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      Snapshot Content — v{selectedHistoryVersion.version}.0
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-zinc-700 dark:text-zinc-300 max-h-48 overflow-y-auto">
                      {selectedHistoryVersion.content}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
