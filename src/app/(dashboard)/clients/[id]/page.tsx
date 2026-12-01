"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { apiUrl } from "@/lib/config";
import {
  ArrowLeft,
  ExternalLink,
  FolderKanban,
  ShieldCheck,
  KeyRound,
  RefreshCw,
} from "lucide-react";

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>();
  const clientId = params?.id || "";
  const { showToast } = useToast();

  const [client, setClient] = useState<any>(null);
  const [linkedProjects, setLinkedProjects] = useState<any[]>([]);
  const [clientNotes, setClientNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingNote, setSavingNote] = useState(false);
  const [generatingToken, setGeneratingToken] = useState(false);

  const [activeTab, setActiveTab] = useState<"overview" | "projects" | "invoices" | "notes">("overview");
  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState(false);
  const [noteText, setNoteText] = useState("");

  const fetchClientData = useCallback(async () => {
    if (!clientId) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/clients/${clientId}`));
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success && json.data) {
        const c = json.data;
        const activeToken = c.portalTokens?.[0]?.token || null;
        const notesFromModel = Array.isArray(c.clientNotes)
          ? c.clientNotes.map((n: any) => ({
              id: n.id,
              author: n.author?.name || "Team Member",
              text: n.content,
              time: new Date(n.createdAt).toLocaleString("en-IN"),
            }))
          : [];
        if (c.notes && notesFromModel.length === 0) {
          notesFromModel.push({
            id: "legacy-note",
            author: "Account Note",
            text: c.notes,
            time: c.createdAt ? new Date(c.createdAt).toLocaleDateString("en-IN") : "",
          });
        }

        const totalBilling = Number(c.totalBusiness || 0);
        const pendingBilling = Number(c.outstandingBalance || 0);

        setClient({
          id: c.id,
          clientCode: c.clientNumber,
          companyName: c.companyName,
          contactPerson: c.contacts?.[0]?.name || "Primary Contact",
          email: c.email || "No email",
          phone: c.phone || "No phone",
          status: "ACTIVE",
          totalBilling,
          paidBilling: Math.max(0, totalBilling - pendingBilling),
          pendingBilling,
          portalToken: activeToken,
          invoices: Array.isArray(c.invoices) ? c.invoices : [],
        });
        setLinkedProjects(Array.isArray(c.projects) ? c.projects : []);
        setClientNotes(notesFromModel);
      } else {
        setClient(null);
      }
    } catch {
      setClient(null);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    fetchClientData();
  }, [fetchClientData]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !client || savingNote) return;
    setSavingNote(true);
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}/notes`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteText.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save note");
      }
      setClientNotes((prev) => [
        {
          id: json.data.id,
          author: json.data.author?.name || "You",
          text: json.data.content,
          time: new Date(json.data.createdAt).toLocaleString("en-IN"),
        },
        ...prev,
      ]);
      showToast("Note saved to Client 360° log.", "success");
      setNoteText("");
      setIsNoteSheetOpen(false);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save client note", "error");
    } finally {
      setSavingNote(false);
    }
  };

  const handleGeneratePortalToken = async () => {
    if (!client || generatingToken) return;
    setGeneratingToken(true);
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}/portal-token`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresInDays: 30 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to generate portal token");
      }
      showToast("Secure 30-day Client Portal link generated.", "success");
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not generate portal link", "error");
    } finally {
      setGeneratingToken(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-zinc-400">Loading Client 360°...</div>;
  }
  if (!client) {
    return <div className="p-12 text-center text-rose-400 font-semibold">Client Not Found</div>;
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-center justify-between">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Clients Directory</span>
        </Link>
        <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
          {client.clientCode}
        </span>
      </div>

      {/* Client Hero Card */}
      <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {client.status} ACCOUNT
            </span>
            <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              {client.companyName}
            </h1>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-3">
              <span>
                Primary Contact:{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">{client.contactPerson}</strong>
              </span>
              <span>•</span>
              <span>{client.email}</span>
              <span>•</span>
              <span>{client.phone}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {client.portalToken ? (
              <Link
                href={`/portal/${client.portalToken}`}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 touch-target"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Launch Client Portal</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={generatingToken}
                onClick={handleGeneratePortalToken}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 touch-target"
              >
                <KeyRound className="w-4 h-4" />
                <span>{generatingToken ? "Generating..." : "Generate Portal Link"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-0.5">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase">
              Total Contract Value
            </span>
            <div className="text-lg font-semibold font-mono text-zinc-900 dark:text-zinc-100">
              ₹{client.totalBilling.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 space-y-0.5">
            <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 uppercase">
              Total Paid Revenue
            </span>
            <div className="text-lg font-semibold font-mono text-emerald-700 dark:text-emerald-300">
              ₹{client.paidBilling.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 space-y-0.5">
            <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-400 uppercase">
              Pending Receivable
            </span>
            <div className="text-lg font-semibold font-mono text-rose-700 dark:text-rose-300">
              ₹{client.pendingBilling.toLocaleString("en-IN")}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-1 overflow-x-auto">
        {[
          { id: "overview", label: "Client 360° Overview" },
          { id: "projects", label: `Linked Projects (${linkedProjects.length})` },
          { id: "invoices", label: `Invoices & Billing (${client.invoices.length})` },
          { id: "notes", label: `Communication & Notes (${clientNotes.length})` },
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${
              activeTab === tab.id
                ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Account Details &amp; Contacts
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1">
                <span className="text-zinc-500 dark:text-zinc-400 block font-semibold">Company Name</span>
                <span className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{client.companyName}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1">
                <span className="text-zinc-500 dark:text-zinc-400 block font-semibold">Primary Contact</span>
                <span className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{client.contactPerson}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1">
                <span className="text-zinc-500 dark:text-zinc-400 block font-semibold">Email Address</span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">{client.email}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1">
                <span className="text-zinc-500 dark:text-zinc-400 block font-semibold">Phone Number</span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">{client.phone}</span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-zinc-900 dark:text-zinc-100">Portal Security Token</h3>
              <button
                type="button"
                disabled={generatingToken}
                onClick={handleGeneratePortalToken}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${generatingToken ? "animate-spin" : ""}`} />
                <span>Rotate</span>
              </button>
            </div>
            {client.portalToken ? (
              <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-300 font-mono text-[11px] flex items-center justify-between gap-2">
                <span className="truncate">{client.portalToken}</span>
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500">
                No active portal link yet. Click Generate to issue a 256-bit read-only client portal token.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Linked Projects */}
      {activeTab === "projects" && (
        <div className="space-y-4">
          {linkedProjects.length === 0 ? (
            <div className="p-8 rounded-lg bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 text-center text-xs text-zinc-500">
              No projects linked to this client yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {linkedProjects.map((proj) => {
                const progress = Number(proj.progressPercentage ?? proj.progress ?? 0);
                const leadMember =
                  proj.memberships?.[0]?.employee?.user?.name || "Unassigned";
                return (
                  <div
                    key={proj.id}
                    className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold text-zinc-400">
                          {proj.projectNumber || proj.id.slice(0, 8)}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {proj.status}
                        </span>
                      </div>
                      <h4 className="font-bold text-base text-zinc-900 dark:text-zinc-100">
                        {proj.name}
                      </h4>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Lead: <strong className="text-zinc-800 dark:text-zinc-200">{leadMember}</strong>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-zinc-600 dark:text-zinc-400">Weighted Progress</span>
                        <span className="text-blue-600 dark:text-blue-400 font-mono">
                          {progress}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                        />
                      </div>
                      <div className="pt-2 flex justify-end">
                        <Link
                          href={`/projects/${proj.id}`}
                          className="px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs flex items-center gap-1 shadow-xs touch-target"
                        >
                          <span>Open Workspace</span>
                          <FolderKanban className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Real Invoices */}
      {activeTab === "invoices" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Issued Invoices Ledger
            </h3>
            <Link
              href="/finance"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage in Finance &rarr;
            </Link>
          </div>
          {client.invoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No invoices issued for this client yet.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {client.invoices.map((inv: any) => (
                <div
                  key={inv.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-zinc-900 dark:text-zinc-100 text-sm font-mono">
                      {inv.invoiceNumber}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Issued: {new Date(inv.issueDate).toLocaleDateString("en-IN")} • Due:{" "}
                      {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-zinc-900 dark:text-zinc-100">
                      ₹{Number(inv.grandTotal || 0).toLocaleString("en-IN")}
                    </div>
                    <span
                      className={`text-[10px] font-bold ${
                        inv.status === "PAID"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : inv.status === "OVERDUE"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Persisted Notes */}
      {activeTab === "notes" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Client Communication &amp; Notes Log
            </h3>
            <button
              type="button"
              onClick={() => setIsNoteSheetOpen(true)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              + Add Client Note
            </button>
          </div>
          {clientNotes.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No communication notes recorded yet.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {clientNotes.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 space-y-1"
                >
                  <div className="font-bold text-zinc-900 dark:text-zinc-100">{n.author}</div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {n.text}
                  </p>
                  <div className="text-[10px] font-mono text-zinc-400">{n.time}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <BottomSheet
        isOpen={isNoteSheetOpen}
        onClose={() => setIsNoteSheetOpen(false)}
        title="Add Client Log Note"
        subtitle="Persisted directly to the Client 360° account log."
      >
        <form onSubmit={handleAddNote} className="space-y-4 text-xs">
          <textarea
            required
            rows={4}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Type notes from client meeting, call, or billing agreement..."
            className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-xs touch-target"
          >
            {savingNote ? "Saving Note..." : "Save Client Note"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
