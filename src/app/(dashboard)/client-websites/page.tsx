"use client";

import React, { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { PremiumDatePicker } from "@/components/ui/PremiumDatePicker";
import { apiUrl, sanitizeExternalUrl } from "@/lib/config";
import {
  Globe,
  Plus,
  Search,
  ExternalLink,
  Phone,
  Calendar,
  IndianRupee,
  Server,
  FileText,
  User,
  Edit2,
  Trash2,
  RefreshCw,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Copy,
  MessageCircle,
} from "lucide-react";

interface CreatedBy {
  id: string;
  name: string;
  email: string;
  designation?: string;
  activeRole?: string;
}

interface ClientWebsite {
  id: string;
  clientName: string;
  mobileNumber: string;
  dateOfDevelopment: string | null;
  websiteLink: string | null;
  websiteDetails: string | null;
  price: number;
  serverDate: string | null;
  serverPrice: number;
  status: string;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: CreatedBy | null;
}

export default function ClientWebsitesPage() {
  const { showToast } = useToast();

  const [websites, setWebsites] = useState<ClientWebsite[]>([]);
  const [stats, setStats] = useState({
    totalWebsites: 0,
    totalWebsiteRevenue: 0,
    totalServerRevenue: 0,
    renewalsDueSoon: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search & Filter
  const [search, setSearch] = useState("");
  const [renewalFilter, setRenewalFilter] = useState<"ALL" | "DUE_SOON" | "ACTIVE" | "EXPIRED">("ALL");

  // Modals
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClientWebsite | null>(null);
  const [viewDetailsItem, setViewDetailsItem] = useState<ClientWebsite | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const toSafeWebsiteUrl = (raw?: string | null): string | null => {
    if (!raw || !raw.trim()) return null;
    const trimmed = raw.trim();
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    return sanitizeExternalUrl(hasScheme ? trimmed : `https://${trimmed}`);
  };

  const toWhatsAppUrl = (raw: string): string => {
    const digits = raw.replace(/[^0-9]/g, "");
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}`;
  };

  // Form State
  const [formData, setFormData] = useState({
    clientName: "",
    mobileNumber: "",
    dateOfDevelopment: "",
    websiteLink: "",
    websiteDetails: "",
    price: "",
    hasServer: false,
    serverDate: "",
    serverPrice: "",
  });

  const fetchWebsites = async () => {
    try {
      setLoading(true);
      const res = await fetch(apiUrl("/api/client-websites"));
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setWebsites(json.data);
        if (json.stats) {
          setStats(json.stats);
        }
      } else {
        showToast(json.error || "Failed to load website records", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Network error fetching client websites", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWebsites();
  }, []);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({
      clientName: "",
      mobileNumber: "",
      dateOfDevelopment: new Date().toISOString().split("T")[0],
      websiteLink: "",
      websiteDetails: "",
      price: "",
      hasServer: false,
      serverDate: "",
      serverPrice: "",
    });
    setIsAddEditOpen(true);
  };

  const openEditModal = (item: ClientWebsite) => {
    setEditingItem(item);
    const hasServerData = Boolean(
      (item.serverDate && item.serverDate.trim() !== "") ||
      (item.serverPrice && Number(item.serverPrice) > 0)
    );
    setFormData({
      clientName: item.clientName,
      mobileNumber: item.mobileNumber,
      dateOfDevelopment: item.dateOfDevelopment ? item.dateOfDevelopment.split("T")[0] : "",
      websiteLink: item.websiteLink || "",
      websiteDetails: item.websiteDetails || "",
      price: item.price ? String(item.price) : "",
      hasServer: hasServerData,
      serverDate: item.serverDate ? item.serverDate.split("T")[0] : "",
      serverPrice: item.serverPrice ? String(item.serverPrice) : "",
    });
    setIsAddEditOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.clientName.trim()) {
      showToast("Please enter client name", "error");
      return;
    }
    const cleanMobile = formData.mobileNumber.replace(/\D/g, "");
    if (cleanMobile.length !== 10) {
      showToast("Mobile number must be exactly 10 digits", "error");
      return;
    }

    if (formData.websiteLink.trim() && !toSafeWebsiteUrl(formData.websiteLink)) {
      showToast("Please enter a valid http(s) website URL", "error");
      return;
    }

    try {
      setIsSubmitting(true);
      const url = editingItem
        ? apiUrl(`/api/client-websites/${editingItem.id}`)
        : apiUrl("/api/client-websites");
      const method = editingItem ? "PATCH" : "POST";

      const payload = {
        clientName: formData.clientName.trim(),
        mobileNumber: cleanMobile,
        dateOfDevelopment: formData.dateOfDevelopment || null,
        websiteLink: formData.websiteLink.trim() || null,
        websiteDetails: formData.websiteDetails.trim() || null,
        price: parseFloat(formData.price) || 0,
        serverDate: formData.hasServer ? (formData.serverDate || null) : null,
        serverPrice: formData.hasServer ? (parseFloat(formData.serverPrice) || 0) : 0,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success) {
        showToast(
          editingItem
            ? `✓ Updated website details for "${formData.clientName}"`
            : `✓ Added new website record for "${formData.clientName}"`,
          "success"
        );
        setIsAddEditOpen(false);
        fetchWebsites();
      } else {
        showToast(`✕ ${json.error || "Save operation failed"}`, "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Network error while saving details", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setDeleteTarget(null);

    try {
      setDeletingId(id);
      const res = await fetch(apiUrl(`/api/client-websites/${id}`), {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        showToast(`✓ Removed website record for "${name}"`, "success");
        setWebsites((prev) => prev.filter((w) => w.id !== id));
        fetchWebsites();
      } else {
        showToast(`✕ ${json.error || "Failed to delete"}`, "error");
      }
    } catch (err) {
      showToast("Network error deleting record", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      showToast(`✓ Copied ${label} to clipboard`, "success");
    } catch {
      showToast(`Could not copy ${label} automatically`, "error");
    }
  };

  const MONTH_NAMES_SHORT = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  const formatDateDisplay = (dateStr: string | null) => {
    if (!dateStr) return "Not Specified";
    const cleanStr = dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`;
    const d = new Date(cleanStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate();
    const month = MONTH_NAMES_SHORT[d.getMonth()] || "";
    const year = d.getFullYear();
    return `${day} ${month}, ${year}`;
  };

  const handleQuickRenew = async (item: ClientWebsite) => {
    if (!item.serverDate) return;
    const cleanStr = item.serverDate.includes("T") ? item.serverDate : `${item.serverDate}T00:00:00`;
    const curDate = new Date(cleanStr);
    if (isNaN(curDate.getTime())) return;

    // Advance 1 year
    const nextDate = new Date(curDate);
    nextDate.setFullYear(nextDate.getFullYear() + 1);
    const yr = nextDate.getFullYear();
    const mm = String(nextDate.getMonth() + 1).padStart(2, "0");
    const dd = String(nextDate.getDate()).padStart(2, "0");
    const formattedNext = `${yr}-${mm}-${dd}`;

    try {
      const res = await fetch(apiUrl(`/api/client-websites/${item.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serverDate: formattedNext,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`✓ Server renewed for "${item.clientName}" until ${formatDateDisplay(formattedNext)}`, "success");
        fetchWebsites();
        if (viewDetailsItem && viewDetailsItem.id === item.id) {
          setViewDetailsItem({ ...viewDetailsItem, serverDate: formattedNext });
        }
      } else {
        showToast(json.error || "Failed to renew", "error");
      }
    } catch (err) {
      showToast("Network error renewing server", "error");
    }
  };

  // Filtered websites
  const filteredWebsites = useMemo(() => {
    const now = new Date();
    const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thirtyDaysDay = new Date(nowDay);
    thirtyDaysDay.setDate(nowDay.getDate() + 30);

    return websites.filter((item) => {
      // Search
      const matchSearch =
        !search ||
        item.clientName.toLowerCase().includes(search.toLowerCase()) ||
        item.mobileNumber.toLowerCase().includes(search.toLowerCase()) ||
        (item.websiteLink && item.websiteLink.toLowerCase().includes(search.toLowerCase())) ||
        (item.websiteDetails && item.websiteDetails.toLowerCase().includes(search.toLowerCase())) ||
        (item.createdBy?.name && item.createdBy.name.toLowerCase().includes(search.toLowerCase()));

      if (!matchSearch) return false;

      // Renewal Filter
      if (renewalFilter === "ALL") return true;

      if (!item.serverDate) {
        return renewalFilter === "ACTIVE";
      }

      const cleanStr = item.serverDate.includes("T") ? item.serverDate : `${item.serverDate}T00:00:00`;
      const parsed = new Date(cleanStr);
      if (Number.isNaN(parsed.getTime())) return false;
      const sDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());

      if (renewalFilter === "DUE_SOON") {
        return sDay >= nowDay && sDay <= thirtyDaysDay;
      }
      if (renewalFilter === "EXPIRED") {
        return sDay < nowDay;
      }
      if (renewalFilter === "ACTIVE") {
        return sDay >= nowDay;
      }

      return true;
    });
  }, [websites, search, renewalFilter]);

  const getServerDateStatus = (dateStr: string | null) => {
    if (!dateStr) {
      return {
        diffDays: 0,
        isExpired: false,
        label: "No date set",
        color: "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700",
      };
    }
    const cleanStr = dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`;
    const target = new Date(cleanStr);
    const now = new Date();
    // Normalize to calendar day for accurate difference
    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffTime = targetDay.getTime() - nowDay.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        diffDays,
        isExpired: true,
        label: `Expired (${Math.abs(diffDays)}d ago)`,
        color: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/60",
      };
    }
    if (diffDays === 0) {
      return {
        diffDays,
        isExpired: false,
        label: "Expires Today",
        color: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/60",
      };
    }
    if (diffDays <= 30) {
      return {
        diffDays,
        isExpired: false,
        label: `Due in ${diffDays}d`,
        color: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60",
      };
    }
    return {
      diffDays,
      isExpired: false,
      label: `Active (${diffDays}d left)`,
      color: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60",
    };
  };

  const exportToCSV = () => {
    if (websites.length === 0) {
      showToast("No records available to export", "error");
      return;
    }

    const csvCell = (val: string | number | null | undefined) => {
      const raw = String(val ?? "").replace(/\r?\n/g, " ");
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      "Client Name",
      "Mobile Number",
      "Date of Development",
      "Website Link",
      "Website Details",
      "Price (INR)",
      "Server Date",
      "Server Price (INR)",
      "Added By",
      "Created At",
    ];

    const rows = websites.map((w) => [
      csvCell(w.clientName),
      csvCell(w.mobileNumber),
      csvCell(w.dateOfDevelopment ? formatDateDisplay(w.dateOfDevelopment) : ""),
      csvCell(w.websiteLink || ""),
      csvCell(w.websiteDetails || ""),
      String(w.price || 0),
      csvCell(w.serverDate ? formatDateDisplay(w.serverDate) : ""),
      String(w.serverPrice || 0),
      csvCell(w.createdBy?.name || "Salesperson"),
      csvCell(new Date(w.createdAt).toLocaleDateString()),
    ]);

    const csvText = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `client_websites_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("✓ CSV Export complete", "success");
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Page Header */}
      <PageHeader
        title="Client Websites Directory"
        description="Comprehensive repository of client development deliverables, web links, hosting dates, and server pricing."
        badge={`${websites.length} SITES`}
        icon={<Globe className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <button
              onClick={exportToCSV}
              className="px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs shadow-xs transition-all flex items-center gap-2"
              title="Export as CSV"
            >
              <Download className="w-4 h-4 text-zinc-500" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            <button
              onClick={fetchWebsites}
              className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition-all shadow-xs"
              title="Refresh Records"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
            </button>

            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-xs transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add Client Website</span>
            </button>
          </div>
        }
      />

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Websites */}
        <div className="p-5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>Total Client Sites</span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Globe className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight font-mono">
            {stats.totalWebsites}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Active client development projects</p>
        </div>

        {/* Development Revenue */}
        <div className="p-5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>Development Value</span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight font-mono">
            ₹{stats.totalWebsiteRevenue.toLocaleString("en-IN")}
          </div>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">Aggregated project billing</p>
        </div>

        {/* Server / Hosting Revenue */}
        <div className="p-5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>Annual Hosting Value</span>
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
              <Server className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight font-mono">
            ₹{stats.totalServerRevenue.toLocaleString("en-IN")}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Recurring server maintenance</p>
        </div>

        {/* Renewals Due Soon */}
        <div className="p-5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>Renewals in 30 Days</span>
            <div
              className={`p-2 rounded-xl ${
                stats.renewalsDueSoon > 0
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight font-mono flex items-center gap-2">
            <span>{stats.renewalsDueSoon}</span>
            {stats.renewalsDueSoon > 0 && (
              <span className="text-[10px] font-sans font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                Action Needed
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Upcoming hosting renewal deadlines</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by client name, mobile, website URL, details, or salesperson..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100 font-medium"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-400 hover:text-zinc-600"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap">Filter Status:</span>
          {(
            [
              { key: "ALL", label: "All Records" },
              { key: "DUE_SOON", label: "Due Soon (30d)" },
              { key: "ACTIVE", label: "Active" },
              { key: "EXPIRED", label: "Expired" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setRenewalFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                renewalFilter === tab.key
                  ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                  : "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table View ("i want thia as column") */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Websites & Hosting Records
            </h2>
          </div>
          <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
            Showing {filteredWebsites.length} of {websites.length}
          </span>
        </div>

        {loading ? (
          <div className="p-16 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto opacity-70" />
            <p className="text-sm font-semibold text-zinc-500">Loading website records...</p>
          </div>
        ) : filteredWebsites.length === 0 ? (
          <div className="p-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-inner">
              <Globe className="w-8 h-8 opacity-80" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">No Website Records Found</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                {search || renewalFilter !== "ALL"
                  ? "No client records match your search or filter criteria. Clear filters to see all entries."
                  : "Sales persons can start recording client website deliverables, development dates, and server hosting pricing."}
              </p>
            </div>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs inline-flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Website Record</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-50/80 dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">#</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Client Name</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Mobile Number</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Date of Dev</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Website Link</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Website Details</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Price</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Server Date</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Server Price</th>
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Salesperson</th>
                  <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {filteredWebsites.map((item, idx) => {
                  const status = getServerDateStatus(item.serverDate);
                  const cleanUrl = toSafeWebsiteUrl(item.websiteLink);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors group"
                    >
                      {/* Serial */}
                      <td className="py-4 px-4 font-mono text-zinc-400 font-semibold">{idx + 1}</td>

                      {/* Client Name */}
                      <td className="py-4 px-4 font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-semibold flex items-center justify-center text-xs shadow-xs shrink-0">
                            {item.clientName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="block hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                              {item.clientName}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-400 font-normal">
                              Added {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Mobile Number */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-mono text-zinc-700 dark:text-zinc-300">
                          <Phone className="w-3.5 h-3.5 text-zinc-400" />
                          <a
                            href={`tel:${item.mobileNumber}`}
                            className="hover:text-blue-600 hover:underline font-semibold"
                          >
                            {item.mobileNumber}
                          </a>
                          <button
                            onClick={() => copyToClipboard(item.mobileNumber, "Phone Number")}
                            className="opacity-0 group-hover:opacity-100 p-1 hover:text-blue-600 transition-opacity"
                            title="Copy number"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <a
                            href={toWhatsAppUrl(item.mobileNumber)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-emerald-600 hover:text-emerald-500"
                            title="Open WhatsApp chat"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>

                      {/* Date of Development */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {item.dateOfDevelopment ? (
                          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                            <span className="font-mono text-xs">{formatDateDisplay(item.dateOfDevelopment)}</span>
                          </div>
                        ) : (
                          <span className="text-zinc-400 italic">Not set</span>
                        )}
                      </td>

                      {/* Website Link */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {cleanUrl ? (
                          <a
                            href={cleanUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 transition-all font-mono font-medium max-w-[180px] truncate"
                          >
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="truncate">{item.websiteLink}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-zinc-400 italic">—</span>
                        )}
                      </td>

                      {/* Website Details */}
                      <td className="py-4 px-4 max-w-xs">
                        {item.websiteDetails ? (
                          <div
                            onClick={() => setViewDetailsItem(item)}
                            className="cursor-pointer group/desc hover:text-blue-600 dark:hover:text-blue-400"
                            title="Click to view full details"
                          >
                            <p className="line-clamp-2 text-zinc-600 dark:text-zinc-400 text-xs font-normal">
                              {item.websiteDetails}
                            </p>
                          </div>
                        ) : (
                          <span className="text-zinc-400 italic">—</span>
                        )}
                      </td>

                      {/* Price */}
                      <td className="py-4 px-4 whitespace-nowrap font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {item.price > 0 ? (
                          <span className="text-blue-600 dark:text-blue-400 font-semibold">
                            ₹{item.price.toLocaleString("en-IN")}
                          </span>
                        ) : (
                          <span className="text-zinc-400">₹0</span>
                        )}
                      </td>

                      {/* Server Date */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {item.serverDate ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 font-medium">
                              <Server className="w-3.5 h-3.5 text-zinc-400" />
                              <span className="font-mono font-bold text-xs">{formatDateDisplay(item.serverDate)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-block text-[10px] font-bold font-mono px-2 py-0.5 rounded-md border ${status.color}`}
                              >
                                {status.label}
                              </span>
                              {(status.isExpired || status.diffDays <= 30) && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickRenew(item)}
                                  title="Advance renewal by 1 year"
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 transition-colors flex items-center gap-1 shadow-xs"
                                >
                                  <RefreshCw className="w-2.5 h-2.5" />
                                  <span>Renew (+1y)</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-400 italic">No date set</span>
                        )}
                      </td>

                      {/* Server Price */}
                      <td className="py-4 px-4 whitespace-nowrap font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {item.serverPrice > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            ₹{item.serverPrice.toLocaleString("en-IN")}
                          </span>
                        ) : (
                          <span className="text-zinc-400">₹0</span>
                        )}
                      </td>

                      {/* Added By / Salesperson */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <User className="w-3.5 h-3.5 text-blue-500" />
                          <span className="font-semibold">{item.createdBy?.name || "Sales Team"}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setViewDetailsItem(item)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
                            title="View Full Profile"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
                            title="Edit Record"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ id: item.id, name: item.clientName })}
                            disabled={deletingId === item.id}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all"
                            title="Delete Record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit BottomSheet Modal */}
      <BottomSheet
        isOpen={isAddEditOpen}
        onClose={() => setIsAddEditOpen(false)}
        title={editingItem ? `Edit: ${editingItem.clientName}` : "Add Client Website Record"}
        subtitle="Record development parameters, website links, and server hosting renewal schedules."
      >
        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs pb-36">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Client Name */}
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5">
                Client Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.clientName}
                onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                placeholder="e.g. Acme Innovations Corp"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-blue-500 outline-none font-medium text-zinc-900 dark:text-zinc-100"
              />
            </div>

            {/* 2. Mobile Number */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-zinc-700 dark:text-zinc-300 font-bold">
                  Mobile Number <span className="text-rose-500">*</span>
                </label>
                <span
                  className={`text-[10px] font-mono font-bold ${
                    formData.mobileNumber.length === 10
                      ? "text-emerald-500"
                      : formData.mobileNumber.length > 0
                      ? "text-amber-500"
                      : "text-zinc-400"
                  }`}
                >
                  {formData.mobileNumber.length}/10 digits
                </span>
              </div>
              <input
                type="tel"
                required
                maxLength={10}
                value={formData.mobileNumber}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData({ ...formData, mobileNumber: val });
                }}
                placeholder="e.g. 9876543210"
                className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border text-xs focus:ring-2 outline-none font-medium text-zinc-900 dark:text-zinc-100 font-mono transition-colors ${
                  formData.mobileNumber.length === 10
                    ? "border-emerald-500/60 focus:ring-emerald-500"
                    : formData.mobileNumber.length > 0
                    ? "border-amber-500/60 focus:ring-amber-500"
                    : "border-zinc-200 dark:border-zinc-700 focus:ring-blue-500"
                }`}
              />
              {formData.mobileNumber.length > 0 && formData.mobileNumber.length < 10 && (
                <p className="text-[10px] text-amber-500 mt-1 font-medium">
                  Must be exactly 10 digits ({10 - formData.mobileNumber.length} more needed)
                </p>
              )}
              {formData.mobileNumber.length === 10 && (
                <p className="text-[10px] text-emerald-500 mt-1 font-medium flex items-center gap-1">
                  <span>✓ 10-digit number</span>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 3. Date of Development */}
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-500" />
                <span>Date of Development</span>
              </label>
              <PremiumDatePicker
                value={formData.dateOfDevelopment}
                onChange={(d) => setFormData({ ...formData, dateOfDevelopment: d })}
                placeholder="Select date of dev..."
                presets={[
                  { label: "Today", isToday: true },
                  { label: "-1 Month", monthsOffset: -1 },
                  { label: "-3 Months", monthsOffset: -3 },
                  { label: "-6 Months", monthsOffset: -6 },
                ]}
              />
            </div>

            {/* 4. Website Link */}
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-500" />
                <span>Website Link</span>
              </label>
              <input
                type="text"
                value={formData.websiteLink}
                onChange={(e) => setFormData({ ...formData, websiteLink: e.target.value })}
                placeholder="e.g. https://www.clientwebsite.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-blue-500 outline-none font-medium text-zinc-900 dark:text-zinc-100 font-mono"
              />
            </div>
          </div>

          {/* 5. Website Details */}
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-500" />
              <span>Website Details & Tech Scope</span>
            </label>
            <textarea
              rows={3}
              value={formData.websiteDetails}
              onChange={(e) => setFormData({ ...formData, websiteDetails: e.target.value })}
              placeholder="e.g. Next.js corporate portal with payment gateway, CMS blog, multi-lingual support, and SEO setup."
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-blue-500 outline-none font-medium text-zinc-900 dark:text-zinc-100 resize-none"
            />
          </div>

          {/* 6. Price */}
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5 flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-emerald-500" />
              <span>Development Price (₹)</span>
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              placeholder="e.g. 75000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-zinc-900 dark:text-zinc-100 font-mono"
            />
          </div>

          {/* Server / Hosting Purchase Checkbox */}
          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/80 transition-all">
            <label htmlFor="hasServerCheckbox" className="flex items-center justify-between cursor-pointer select-none">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="hasServerCheckbox"
                  checked={formData.hasServer}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      hasServer: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 text-sky-600 focus:ring-sky-500 cursor-pointer accent-sky-600"
                />
                <div className="flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-sky-500" />
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">
                    Client purchased Server / Hosting from us?
                  </span>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-colors ${
                  formData.hasServer
                    ? "bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800"
                    : "bg-zinc-200/80 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {formData.hasServer ? "Yes (Add Details)" : "No"}
              </span>
            </label>
            <p className="text-[10px] text-zinc-400 mt-1 ml-6.5">
              Check this if the client bought server hosting from us to configure renewal date and price.
            </p>
          </div>

          {/* Conditional Server Renewal Section */}
          {formData.hasServer && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-sky-50/40 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/60 animate-in fade-in slide-in-from-top-1 duration-200">
              {/* 7. Server Date */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-zinc-700 dark:text-zinc-300 font-bold flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-sky-500" />
                    <span>Server Renewal Date</span>
                  </label>
                  {formData.dateOfDevelopment && (
                    <button
                      type="button"
                      onClick={() => {
                        const devStr = formData.dateOfDevelopment.includes("T")
                          ? formData.dateOfDevelopment
                          : `${formData.dateOfDevelopment}T00:00:00`;
                        const dev = new Date(devStr);
                        if (!isNaN(dev.getTime())) {
                          const next = new Date(dev);
                          const now = new Date();
                          while (next <= now) {
                            next.setFullYear(next.getFullYear() + 1);
                          }
                          const yr = next.getFullYear();
                          const mm = String(next.getMonth() + 1).padStart(2, "0");
                          const dd = String(next.getDate()).padStart(2, "0");
                          const nextVal = `${yr}-${mm}-${dd}`;
                          setFormData({ ...formData, serverDate: nextVal });
                          showToast(`✓ Set to upcoming active cycle: ${formatDateDisplay(nextVal)}`, "success");
                        }
                      }}
                      className="text-[10px] text-sky-600 dark:text-sky-400 hover:text-sky-500 font-bold hover:underline flex items-center gap-1"
                      title="Set to the next upcoming annual anniversary based on development date"
                    >
                      <span>Next Active Cycle</span>
                    </button>
                  )}
                </div>
                <PremiumDatePicker
                  value={formData.serverDate}
                  onChange={(d) => setFormData({ ...formData, serverDate: d })}
                  placeholder="Select renewal date..."
                  accentColor="sky"
                  align="left"
                  presets={[
                    { label: "Today", isToday: true },
                    { label: "+1 Month", monthsOffset: 1 },
                    { label: "+6 Months", monthsOffset: 6 },
                    { label: "+1 Year", monthsOffset: 12 },
                    { label: "+2 Years", monthsOffset: 24 },
                  ]}
                />
                <span className="text-[10px] text-zinc-400 mt-1 block">Date when hosting/domain renewal is due</span>
              </div>

              {/* 8. Server Price */}
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-bold block mb-1.5 flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-sky-500" />
                  <span>Server Renewal Price (₹)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={formData.serverPrice}
                  onChange={(e) => setFormData({ ...formData, serverPrice: e.target.value })}
                  placeholder="e.g. 5000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-sky-500 outline-none font-bold text-zinc-900 dark:text-zinc-100 font-mono"
                />
                <span className="text-[10px] text-zinc-400 mt-1 block">Annual hosting or maintenance cost</span>
              </div>

              {/* Alert if selected server date is in the past */}
              {formData.serverDate && getServerDateStatus(formData.serverDate).isExpired && (
                <div className="sm:col-span-2 flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                  <div className="flex items-center gap-2 text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>
                      This date has passed ({getServerDateStatus(formData.serverDate).label}).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const curStr = formData.serverDate.includes("T")
                        ? formData.serverDate
                        : `${formData.serverDate}T00:00:00`;
                      const d = new Date(curStr);
                      if (!isNaN(d.getTime())) {
                        const next = new Date(d);
                        const now = new Date();
                        while (next <= now) {
                          next.setFullYear(next.getFullYear() + 1);
                        }
                        const yr = next.getFullYear();
                        const mm = String(next.getMonth() + 1).padStart(2, "0");
                        const dd = String(next.getDate()).padStart(2, "0");
                        const nextVal = `${yr}-${mm}-${dd}`;
                        setFormData({ ...formData, serverDate: nextVal });
                        showToast(`✓ Advanced renewal date to: ${formatDateDisplay(nextVal)}`, "success");
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] shadow-sm transition-all whitespace-nowrap"
                  >
                    Advance to Next Cycle (+1 Year)
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddEditOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs hover:bg-zinc-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs transition-all flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingItem ? "Update Record" : "Save Website Record"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Detailed View Modal */}
      {viewDetailsItem && (
        <BottomSheet
          isOpen={!!viewDetailsItem}
          onClose={() => setViewDetailsItem(null)}
          title={viewDetailsItem.clientName}
          subtitle="Full record specification and hosting details"
        >
          <div className="space-y-5 text-xs pb-4">
            {/* Quick action bar */}
            <div className="p-4 rounded-lg bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-between flex-wrap gap-3">
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 font-mono">
                  Primary Client Contact
                </span>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 font-mono">
                  {viewDetailsItem.mobileNumber}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${viewDetailsItem.mobileNumber}`}
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-bold flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" /> Call
                </a>
                <a
                  href={toWhatsAppUrl(viewDetailsItem.mobileNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </div>

            {/* Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-1">
                <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                  Date of Development
                </span>
                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 font-mono">
                  {formatDateDisplay(viewDetailsItem.dateOfDevelopment)}
                </span>
              </div>

              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-1">
                <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                  Development Price
                </span>
                <span className="text-sm font-semibold text-blue-600 dark:text-blue-400 font-mono">
                  ₹{(viewDetailsItem.price || 0).toLocaleString("en-IN")}
                </span>
              </div>

              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                    Server Renewal Date
                  </span>
                  {viewDetailsItem.serverDate &&
                    (getServerDateStatus(viewDetailsItem.serverDate).isExpired ||
                      getServerDateStatus(viewDetailsItem.serverDate).diffDays <= 30) && (
                    <button
                      type="button"
                      onClick={() => handleQuickRenew(viewDetailsItem)}
                      className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Renew (+1 Year)</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 font-mono">
                    {formatDateDisplay(viewDetailsItem.serverDate)}
                  </span>
                  {viewDetailsItem.serverDate && (
                    <span
                      className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-md border ${
                        getServerDateStatus(viewDetailsItem.serverDate).color
                      }`}
                    >
                      {getServerDateStatus(viewDetailsItem.serverDate).label}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-1">
                <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                  Server Hosting Price
                </span>
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                  ₹{(viewDetailsItem.serverPrice || 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Website Link */}
            {toSafeWebsiteUrl(viewDetailsItem.websiteLink) && (
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-2">
                <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                  Website URL
                </span>
                <div className="flex items-center justify-between gap-3">
                  <a
                    href={toSafeWebsiteUrl(viewDetailsItem.websiteLink)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5 break-all"
                  >
                    <span>{viewDetailsItem.websiteLink}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(viewDetailsItem.websiteLink!, "Website URL")}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-blue-600"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Scope Details */}
            <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/80 space-y-1.5">
              <span className="text-zinc-400 font-bold text-[10px] uppercase tracking-wider block">
                Website Scope & Technical Details
              </span>
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap font-sans">
                {viewDetailsItem.websiteDetails || "No specific details logged for this record."}
              </p>
            </div>

            {/* Audit info */}
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
              <span>Added by: {viewDetailsItem.createdBy?.name || "Sales Team"}</span>
              <span>Logged on: {new Date(viewDetailsItem.createdAt).toLocaleString()}</span>
            </div>
          </div>
        </BottomSheet>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={executeDelete}
        title="Delete Client Website Record"
        message={`Are you sure you want to delete website details for "${deleteTarget?.name || ""}"? This cannot be undone.`}
        confirmText="Yes, delete record"
        isDestructive={true}
      />
    </div>
  );
}
