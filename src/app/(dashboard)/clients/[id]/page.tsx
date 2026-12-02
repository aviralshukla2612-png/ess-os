"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl, BASE_PATH } from "@/lib/config";
import {
  ArrowLeft,
  ExternalLink,
  FolderKanban,
  KeyRound,
  RefreshCw,
  Copy,
  Edit2,
  Trash2,
  UserPlus,
  Download,
  ShieldOff,
  Eye,
} from "lucide-react";

interface ContactItem {
  id: string;
  name: string;
  designation: string;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
}

interface PortalTokenItem {
  id: string;
  token: string;
  label: string | null;
  projectId: string;
  project?: { id: string; name: string; projectNumber: string } | null;
  expiresAt: string;
  lastAccessedAt: string | null;
  accessCount: number;
}

interface QuoteItem {
  id: string;
  quoteNumber: string;
  title: string;
  grandTotal: number;
  status: string;
  createdAt: string;
  validUntil: string | null;
}

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const clientId = params?.id || "";
  const { showToast } = useToast();

  const isOwner = (session?.user as { role?: string } | undefined)?.role === "OWNER";

  const [client, setClient] = useState<any>(null);
  const [linkedProjects, setLinkedProjects] = useState<any[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [portalTokens, setPortalTokens] = useState<PortalTokenItem[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [clientNotes, setClientNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [savingNote, setSavingNote] = useState(false);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [selectedPortalProjectId, setSelectedPortalProjectId] = useState("");

  const [activeTab, setActiveTab] = useState<
    "overview" | "projects" | "invoices" | "quotes" | "notes"
  >("overview");

  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState(false);
  const [noteText, setNoteText] = useState("");

  // Edit Client Sheet
  const [isEditClientOpen, setIsEditClientOpen] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [editClientForm, setEditClientForm] = useState({
    companyName: "",
    email: "",
    phone: "",
    taxId: "",
    billingAddress: "",
    notes: "",
  });

  // Delete Client Confirm
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  // Add Contact Sheet
  const [isContactSheetOpen, setIsContactSheetOpen] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: "",
    designation: "",
    email: "",
    phone: "",
  });

  const fetchClientData = useCallback(async () => {
    if (!clientId) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/clients/${clientId}`));
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success && json.data) {
        const c = json.data;
        const tokens: PortalTokenItem[] = Array.isArray(c.portalTokens) ? c.portalTokens : [];
        const activeToken = tokens[0]?.token || null;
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
        const contactList: ContactItem[] = Array.isArray(c.contacts) ? c.contacts : [];
        const projectList = Array.isArray(c.projects) ? c.projects : [];

        setClient({
          id: c.id,
          clientCode: c.clientNumber,
          companyName: c.companyName,
          contactPerson: contactList[0]?.name || "Primary Contact",
          email: c.email || "No email",
          phone: c.phone || "No phone",
          taxId: c.taxId || "",
          billingAddress: c.billingAddress || "",
          notes: c.notes || "",
          status: "ACTIVE",
          totalBilling,
          paidBilling: Math.max(0, totalBilling - pendingBilling),
          pendingBilling,
          portalToken: activeToken,
          invoices: Array.isArray(c.invoices) ? c.invoices : [],
        });
        setContacts(contactList);
        setPortalTokens(tokens);
        setQuotes(Array.isArray(c.quotes) ? c.quotes : []);
        setLinkedProjects(projectList);
        setClientNotes(notesFromModel);
        if (projectList.length > 0) {
          setSelectedPortalProjectId((prev) => prev || projectList[0].id);
        }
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

  const openEditClient = () => {
    if (!client) return;
    setEditClientForm({
      companyName: client.companyName || "",
      email: client.email === "No email" ? "" : client.email || "",
      phone: client.phone === "No phone" ? "" : client.phone || "",
      taxId: client.taxId || "",
      billingAddress: client.billingAddress || "",
      notes: client.notes || "",
    });
    setIsEditClientOpen(true);
  };

  const handleSaveClientEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || savingClient) return;
    setSavingClient(true);
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: editClientForm.companyName.trim(),
          email: editClientForm.email.trim(),
          phone: editClientForm.phone.trim(),
          taxId: editClientForm.taxId.trim() || null,
          billingAddress: editClientForm.billingAddress.trim() || null,
          notes: editClientForm.notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update client");
      }
      showToast("Client account updated.", "success");
      setIsEditClientOpen(false);
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update client", "error");
    } finally {
      setSavingClient(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!client) return;
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}`), { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete client");
      }
      showToast("Client account deleted.", "info");
      router.push("/clients");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not delete client", "error");
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || savingContact) return;
    setSavingContact(true);
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}/contacts`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contactForm.name.trim(),
          designation: contactForm.designation.trim(),
          email: contactForm.email.trim() || null,
          phone: contactForm.phone.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to add contact");
      }
      showToast("Contact added to client account.", "success");
      setContactForm({ name: "", designation: "", email: "", phone: "" });
      setIsContactSheetOpen(false);
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to add contact", "error");
    } finally {
      setSavingContact(false);
    }
  };

  const handleRemoveContact = async (contactId: string) => {
    if (!client) return;
    try {
      const res = await fetch(
        apiUrl(`/api/clients/${client.id}/contacts?contactId=${encodeURIComponent(contactId)}`),
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to remove contact");
      }
      showToast("Contact removed.", "info");
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to remove contact", "error");
    }
  };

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

  const handleGeneratePortalToken = async (revokeExisting = true) => {
    if (!client || generatingToken) return;
    setGeneratingToken(true);
    try {
      const res = await fetch(apiUrl(`/api/clients/${client.id}/portal-token`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: selectedPortalProjectId || undefined,
          expiresInDays: 30,
          revokeExisting,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to generate portal link");
      }
      showToast("New 30-day Client Portal link generated.", "success");
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not generate portal link", "error");
    } finally {
      setGeneratingToken(false);
    }
  };

  const handleRevokePortalToken = async (tokenId: string) => {
    if (!client) return;
    try {
      const res = await fetch(
        apiUrl(`/api/clients/${client.id}/portal-token?tokenId=${encodeURIComponent(tokenId)}`),
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to revoke portal link");
      }
      showToast("Portal link revoked immediately.", "info");
      fetchClientData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not revoke link", "error");
    }
  };

  const copyPortalUrl = async (token: string) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${BASE_PATH}/portal/${token}`
        : `${BASE_PATH}/portal/${token}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast("Full Client Portal URL copied to clipboard.", "success");
    } catch {
      showToast("Could not copy automatically.", "error");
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
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
            {client.clientCode}
          </span>
          <button
            type="button"
            onClick={openEditClient}
            className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setIsDeleteConfirmOpen(true)}
              className="h-7 px-2 rounded-md border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-xs inline-flex items-center"
              title="Delete client"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Client Hero Card */}
      <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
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
              {client.taxId && (
                <>
                  <span>•</span>
                  <span className="font-mono">GSTIN: {client.taxId}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {client.portalToken ? (
              <>
                <button
                  type="button"
                  onClick={() => copyPortalUrl(client.portalToken)}
                  className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Portal URL</span>
                </button>
                <Link
                  href={`/portal/${client.portalToken}`}
                  target="_blank"
                  className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Client Portal</span>
                </Link>
              </>
            ) : (
              <button
                type="button"
                disabled={generatingToken || linkedProjects.length === 0}
                onClick={() => handleGeneratePortalToken(true)}
                className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-medium text-xs transition-colors inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{generatingToken ? "Generating..." : "Generate Portal Link"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Total Billed Value
            </span>
            <div className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              ₹{client.totalBilling.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-0.5">
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Total Collected
            </span>
            <div className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              ₹{client.paidBilling.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 space-y-0.5">
            <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
              Pending Receivable
            </span>
            <div className="text-lg font-semibold tabular-nums text-rose-700 dark:text-rose-300">
              ₹{client.pendingBilling.toLocaleString("en-IN")}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2 overflow-x-auto">
        {[
          { id: "overview", label: "Overview & Contacts" },
          { id: "projects", label: `Projects (${linkedProjects.length})` },
          { id: "invoices", label: `Invoices (${client.invoices.length})` },
          { id: "quotes", label: `Proposals (${quotes.length})` },
          { id: "notes", label: `Notes (${clientNotes.length})` },
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-3.5 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                : "bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Account &amp; Billing Details
                </h3>
                <button
                  type="button"
                  onClick={openEditClient}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Edit Details
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
                  <span className="text-zinc-500 dark:text-zinc-400 block">Company Name</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {client.companyName}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
                  <span className="text-zinc-500 dark:text-zinc-400 block">GSTIN / Tax ID</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">
                    {client.taxId || "Not provided"}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
                  <span className="text-zinc-500 dark:text-zinc-400 block">Email Address</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">{client.email}</span>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
                  <span className="text-zinc-500 dark:text-zinc-400 block">Phone Number</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">{client.phone}</span>
                </div>
                <div className="sm:col-span-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-0.5">
                  <span className="text-zinc-500 dark:text-zinc-400 block">Billing Address</span>
                  <span className="text-zinc-900 dark:text-zinc-100">
                    {client.billingAddress || "No billing address added yet."}
                  </span>
                </div>
              </div>
            </div>

            {/* Stakeholders / Contacts */}
            <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Client Contacts &amp; Stakeholders
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Decision-makers, accounts contacts, and technical leads.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsContactSheetOpen(true)}
                  className="h-8 px-2.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Contact</span>
                </button>
              </div>

              {contacts.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                  No contacts added yet.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {contacts.map((ct) => (
                    <div
                      key={ct.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {ct.name}
                          </span>
                          <span className="text-zinc-500">· {ct.designation}</span>
                          {ct.isPrimary && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-zinc-500 font-mono text-[11px]">
                          {[ct.email, ct.phone].filter(Boolean).join(" · ") || "No direct contact info"}
                        </div>
                      </div>
                      {!ct.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleRemoveContact(ct.id)}
                          className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                          title="Remove contact"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Client Portal Access Manager */}
          <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 text-xs h-fit">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Client Portal Links
              </h3>
              <p className="text-zinc-500">
                Share project scope, stage sign-offs, change requests, and invoices securely.
              </p>
            </div>

            {linkedProjects.length > 0 && (
              <div className="space-y-2">
                <select
                  value={selectedPortalProjectId}
                  onChange={(e) => setSelectedPortalProjectId(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none"
                >
                  {linkedProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={generatingToken}
                  onClick={() => handleGeneratePortalToken(true)}
                  className="w-full h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${generatingToken ? "animate-spin" : ""}`} />
                  <span>{portalTokens.length > 0 ? "Rotate Portal Link" : "Issue 30-Day Link"}</span>
                </button>
              </div>
            )}

            {portalTokens.length === 0 ? (
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500">
                No active portal link yet. Create a project and issue a link above to invite the client.
              </div>
            ) : (
              <div className="space-y-2.5">
                {portalTokens.map((tok) => (
                  <div
                    key={tok.id}
                    className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {tok.project?.name || tok.label || "Project Portal"}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                        Exp {new Date(tok.expiresAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Eye className="w-3 h-3" />
                      <span>
                        {tok.accessCount} {tok.accessCount === 1 ? "view" : "views"}
                        {tok.lastAccessedAt
                          ? ` · Last seen ${new Date(tok.lastAccessedAt).toLocaleDateString("en-IN")}`
                          : " · Not opened yet"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => copyPortalUrl(tok.token)}
                        className="flex-1 h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-zinc-700 dark:text-zinc-200 font-medium inline-flex items-center justify-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy URL</span>
                      </button>
                      <Link
                        href={`/portal/${tok.token}`}
                        target="_blank"
                        className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center"
                        title="Preview portal"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRevokePortalToken(tok.id)}
                        className="h-7 px-2 rounded-md border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 inline-flex items-center justify-center"
                        title="Revoke link immediately"
                      >
                        <ShieldOff className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Linked Projects */}
      {activeTab === "projects" && (
        <div className="space-y-4">
          {linkedProjects.length === 0 ? (
            <div className="p-8 rounded-lg bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 text-center text-xs text-zinc-500">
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
                    className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono text-zinc-400">
                          {proj.projectNumber || proj.id.slice(0, 8)}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {proj.status}
                        </span>
                      </div>
                      <h4 className="font-semibold text-base text-zinc-900 dark:text-zinc-100">
                        {proj.name}
                      </h4>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Lead:{" "}
                        <strong className="text-zinc-800 dark:text-zinc-200">{leadMember}</strong>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-zinc-600 dark:text-zinc-400">Progress</span>
                        <span className="text-blue-600 dark:text-blue-400 tabular-nums">
                          {progress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                        />
                      </div>
                      <div className="pt-2 flex justify-end">
                        <Link
                          href={`/projects/${proj.id}`}
                          className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs inline-flex items-center gap-1.5"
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
        <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Issued Invoices
            </h3>
            <Link
              href="/finance"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage in Finance &rarr;
            </Link>
          </div>
          {client.invoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No invoices issued for this client yet.
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {client.invoices.map((inv: any) => (
                <div
                  key={inv.id}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100 font-mono">
                      {inv.invoiceNumber}
                      {inv.project?.name ? (
                        <span className="font-sans font-normal text-zinc-500 ml-2">
                          · {inv.project.name}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Issued: {new Date(inv.issueDate).toLocaleDateString("en-IN")} · Due:{" "}
                      {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                      {inv.transactionReference ? ` · Ref: ${inv.transactionReference}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        ₹{Number(inv.grandTotal || 0).toLocaleString("en-IN")}
                      </div>
                      <span
                        className={`text-[11px] font-medium ${
                          inv.status === "PAID"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : inv.status === "OVERDUE"
                            ? "text-rose-600 dark:text-rose-400"
                            : inv.status === "CANCELLED"
                            ? "text-zinc-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {String(inv.status).replace("_", " ")}
                      </span>
                    </div>
                    <a
                      href={apiUrl(`/api/finance/${inv.id}/pdf`)}
                      download={`${inv.invoiceNumber}.pdf`}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-zinc-700 dark:text-zinc-200 font-medium inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Linked Quotes */}
      {activeTab === "quotes" && (
        <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Linked Proposals &amp; Quotes
            </h3>
            <Link
              href="/quotes"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open Quotes &rarr;
            </Link>
          </div>
          {quotes.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No proposals linked to this client account yet.
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {quotes.map((q) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
                        {q.quoteNumber}
                      </span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {q.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      Created {new Date(q.createdAt).toLocaleDateString("en-IN")}
                      {q.validUntil
                        ? ` · Valid until ${new Date(q.validUntil).toLocaleDateString("en-IN")}`
                        : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        ₹{Number(q.grandTotal || 0).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-zinc-500">{q.status}</div>
                    </div>
                    <a
                      href={apiUrl(`/api/quotes/${q.id}/pdf`)}
                      download={`${q.quoteNumber}.pdf`}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-zinc-700 dark:text-zinc-200 font-medium inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Persisted Notes */}
      {activeTab === "notes" && (
        <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Client Communication &amp; Notes
            </h3>
            <button
              type="button"
              onClick={() => setIsNoteSheetOpen(true)}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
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
                  className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1"
                >
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{n.author}</div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {n.text}
                  </p>
                  <div className="text-[11px] font-mono text-zinc-400">{n.time}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Note Sheet */}
      <BottomSheet
        isOpen={isNoteSheetOpen}
        onClose={() => setIsNoteSheetOpen(false)}
        title="Add Client Note"
        subtitle="Internal note logged on this client account."
      >
        <form onSubmit={handleAddNote} className="space-y-4 text-xs">
          <textarea
            required
            rows={4}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Type notes from client meeting, call, or billing agreement..."
            className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-medium text-xs"
          >
            {savingNote ? "Saving Note..." : "Save Client Note"}
          </button>
        </form>
      </BottomSheet>

      {/* Edit Client Sheet */}
      <BottomSheet
        isOpen={isEditClientOpen}
        onClose={() => setIsEditClientOpen(false)}
        title={`Edit Client — ${client.companyName}`}
        subtitle="Update contact details, GSTIN, and billing address shown on tax invoices."
      >
        <form onSubmit={handleSaveClientEdit} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Company Name
            </label>
            <input
              type="text"
              required
              value={editClientForm.companyName}
              onChange={(e) =>
                setEditClientForm({ ...editClientForm, companyName: e.target.value })
              }
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">Email</label>
              <input
                type="email"
                required
                value={editClientForm.email}
                onChange={(e) => setEditClientForm({ ...editClientForm, email: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">Phone</label>
              <input
                type="tel"
                required
                value={editClientForm.phone}
                onChange={(e) => setEditClientForm({ ...editClientForm, phone: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              GSTIN / Tax ID
            </label>
            <input
              type="text"
              value={editClientForm.taxId}
              onChange={(e) =>
                setEditClientForm({ ...editClientForm, taxId: e.target.value.toUpperCase() })
              }
              placeholder="e.g. 24ABCDE1234F1Z5"
              className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 font-mono outline-none focus:border-blue-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
              Billing Address
            </label>
            <textarea
              rows={2}
              value={editClientForm.billingAddress}
              onChange={(e) =>
                setEditClientForm({ ...editClientForm, billingAddress: e.target.value })
              }
              placeholder="Registered business address for tax invoices..."
              className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 resize-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingClient}
            className="w-full h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 disabled:opacity-50 font-medium text-xs"
          >
            {savingClient ? "Saving Changes..." : "Save Client Details"}
          </button>
        </form>
      </BottomSheet>

      {/* Add Contact Sheet */}
      <BottomSheet
        isOpen={isContactSheetOpen}
        onClose={() => setIsContactSheetOpen(false)}
        title="Add Client Contact"
        subtitle="Add an additional stakeholder, finance POC, or technical reviewer."
      >
        <form onSubmit={handleAddContact} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">Full Name</label>
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                placeholder="e.g. Priya Shah"
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Role / Designation
              </label>
              <input
                type="text"
                required
                value={contactForm.designation}
                onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })}
                placeholder="e.g. Finance Head"
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Email (Optional)
              </label>
              <input
                type="email"
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-700 dark:text-zinc-300 font-medium block">
                Phone (Optional)
              </label>
              <input
                type="tel"
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                className="w-full h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingContact}
            className="w-full h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 disabled:opacity-50 font-medium text-xs"
          >
            {savingContact ? "Adding Contact..." : "Save Contact"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={() => void handleDeleteClient()}
        title="Delete Client Account"
        message={`Permanently delete "${client.companyName}"? Ensure no active projects or invoices depend on this record.`}
        confirmText="Delete Client"
        isDestructive
      />
    </div>
  );
}
