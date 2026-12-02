"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DataImportModal } from "@/components/ui/DataImportModal";
import { apiUrl } from "@/lib/config";
import {
  Users,
  Plus,
  FileSpreadsheet,
  ArrowRight,
  Building2,
  Search,
  RefreshCw,
} from "lucide-react";

export default function ClientsPage() {
  const { showToast } = useToast();
  const [clientsList, setClientsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [isImportOpen, setIsImportOpen] = useState(false);

  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ limit: "100" });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(apiUrl(`/api/clients?${params.toString()}`));
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load clients");
      }
      setClientsList(Array.isArray(json.data) ? json.data : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load client directory");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/clients"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim(),
          contactPerson: contactPerson.trim(),
          email: email.trim(),
          phone: phone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast(`Client "${companyName.trim()}" created.`, "success");
        fetchClients();
        setIsAddOpen(false);
        setCompanyName("");
        setContactPerson("");
        setEmail("");
        setPhone("");
      } else {
        showToast(json.error || "Failed to create client", "error");
      }
    } catch {
      showToast("Network error creating client", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportData = async (data: Record<string, unknown>[]) => {
    const rows = data
      .map((row) => ({
        companyName: String(
          row["Company Name"] || row["companyName"] || row["Company"] || row["clientName"] || ""
        ).trim(),
        contactPerson: String(
          row["Contact Person"] || row["contactPerson"] || row["Contact"] || row["Name"] || ""
        ).trim(),
        email: String(row["Email"] || row["email"] || "").trim(),
        phone: String(row["Phone"] || row["phone"] || row["Mobile"] || "").trim(),
      }))
      .filter((r) => r.companyName.length > 0);

    if (rows.length === 0) {
      showToast("No valid client rows found (Company Name column required).", "error");
      return;
    }

    const res = await fetch(apiUrl("/api/clients/import"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clients: rows }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.error || "Failed to import clients");
    }

    showToast(`Imported ${json.importedCount ?? json.count ?? rows.length} clients successfully.`, "success");
    fetchClients();
  };

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        title="Clients Directory"
        description="Manage company accounts, financial ledgers, project links, and portal access."
        badge={`${clientsList.length} CLIENT ACCOUNTS`}
        icon={<Users className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search clients..."
                className="pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Import CSV/XLSX</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>New Client</span>
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-52 rounded-xl bg-zinc-100 dark:bg-zinc-800/50 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={fetchClients}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : clientsList.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-3">
          <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">No clients found</p>
          <p className="text-xs text-zinc-500">
            Add a client manually, import a spreadsheet, or convert a Won lead.
          </p>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Client</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {clientsList.map((c) => (
            <div
              key={c.id}
              className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-xs hover:border-blue-500/50 transition-all duration-200 flex flex-col justify-between group space-y-4"
            >
              <Link href={`/clients/${c.id}`} className="space-y-3 block">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 px-2.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
                    {c.clientCode || c.clientNumber || c.id.slice(0, 8)}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                    {c.status || "ACTIVE"}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-semibold text-lg text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span className="truncate">{c.companyName}</span>
                  </h3>
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {c.contactPerson || "Primary Contact"}
                  </div>
                </div>

                <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1 font-mono pt-1">
                  <div className="truncate">{c.email || "No email"}</div>
                  <div>{c.phone || "No phone"}</div>
                </div>
              </Link>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                <div>
                  <span className="text-zinc-400 text-[10px] block font-sans uppercase font-semibold">
                    Total Billing
                  </span>
                  <span className="font-bold font-mono text-zinc-900 dark:text-zinc-100">
                    ₹{Number(c.totalBilling ?? c.totalBusiness ?? 0).toLocaleString("en-IN")}
                  </span>
                </div>

                <Link
                  href={`/clients/${c.id}`}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs flex items-center gap-1.5 transition-all group-hover:translate-x-0.5"
                >
                  <span>Client 360°</span>
                  <ArrowRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add New Client Account"
        subtitle="Provision a persistent client account in ESS OS."
      >
        <form onSubmit={handleCreateClient} className="space-y-4 text-xs">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Company Name
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Paramount Retail Group"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
              Primary Contact Person
            </label>
            <input
              type="text"
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="e.g. Vikram Patel"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vikram@paramount.com"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Phone
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98222 11000"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-all mt-2"
          >
            {submitting ? "Creating Client..." : "Create Client Account"}
          </button>
        </form>
      </BottomSheet>

      <DataImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportData}
        title="Import Client Directory"
      />
    </div>
  );
}
