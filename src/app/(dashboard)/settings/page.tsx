"use client";

import React, { useState, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { apiUrl } from "@/lib/config";
import {
  Settings,
  Save,
  Sliders,
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
} from "lucide-react";

// ─── Inline Input Component ───────────────────────────────────────────────────
function Field({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  disabled = false,
  rightElement,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  rightElement?: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5 tracking-wide uppercase">
        {label}
      </label>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed pr-10"
        />
        {rightElement && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightElement}</div>
        )}
      </div>
    </div>
  );
}

// ─── Password Field with Show/Hide ────────────────────────────────────────────
function PasswordField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <Field
      label={label}
      type={show ? "text" : "password"}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rightElement={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
          className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      }
    />
  );
}

// ─── Status Banner ────────────────────────────────────────────────────────────
function StatusBanner({ type, message }: { type: "success" | "error"; message: string }) {
  const isSuccess = type === "success";
  return (
    <div
      className={`flex items-center gap-2.5 p-3 rounded-xl text-xs font-medium border ${
        isSuccess
          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80"
          : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/80"
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 className="w-4 h-4 shrink-0" />
      ) : (
        <AlertCircle className="w-4 h-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { showToast } = useToast();
  const { data: session } = useSession();

  // Company settings (real DB persistence via /api/settings)
  const [companyName, setCompanyName] = useState("ESS Company");
  const [workStartTime, setWorkStartTime] = useState("10:00");
  const [workEndTime, setWorkEndTime] = useState("19:00");
  const [graceMinutes, setGraceMinutes] = useState("10");
  const [defaultCurrency, setDefaultCurrency] = useState("INR");
  const [companyLoading, setCompanyLoading] = useState(false);
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);

  const playbooks = [
    { name: "E-Commerce Website Playbook", stages: 6, code: "ECOM_WEB" },
    { name: "Custom SaaS Web Application Playbook", stages: 7, code: "SAAS_APP" },
    { name: "Mobile Application Playbook", stages: 5, code: "MOBILE_APP" },
    { name: "AI Workflow Automation Playbook", stages: 4, code: "AI_AUTO" },
  ];

  const [lunchLoading, setLunchLoading] = useState(false);
  const [pendingMassAction, setPendingMassAction] = useState<"START_LUNCH" | "RESUME_WORK" | null>(null);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        setCompanyLoading(true);
        const res = await fetch(apiUrl("/api/settings"));
        const json = await res.json();
        if (active && json.success && json.data) {
          if (json.data.companyName) setCompanyName(json.data.companyName);
          if (json.data.workStartTime) setWorkStartTime(json.data.workStartTime);
          if (json.data.workEndTime) setWorkEndTime(json.data.workEndTime);
          if (json.data.graceMinutes) setGraceMinutes(json.data.graceMinutes);
          if (json.data.defaultCurrency) setDefaultCurrency(json.data.defaultCurrency);
        }
      } catch {
        // Non-fatal; defaults remain
      } finally {
        if (active) setCompanyLoading(false);
      }
    };
    loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveCompanySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (companySaving) return;
    try {
      setCompanySaving(true);
      const parsedGrace = Number(graceMinutes);
      const safeGrace = Number.isNaN(parsedGrace) ? 15 : Math.max(0, Math.min(120, Math.floor(parsedGrace)));
      const res = await fetch(apiUrl("/api/settings"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            companyName: companyName.trim() || "ESS Company",
            workStartTime,
            workEndTime,
            graceMinutes: String(safeGrace),
            defaultCurrency: defaultCurrency.trim() || "INR",
          },
        }),
      });
      const json = await res.json();
      if (json.success) {
        setCompanySaved(true);
        showToast("Company settings saved.", "success");
        setTimeout(() => setCompanySaved(false), 2500);
      } else {
        showToast(json.error || "Failed to save company settings", "error");
      }
    } catch {
      showToast("Network error saving company settings", "error");
    } finally {
      setCompanySaving(false);
    }
  };

  const executeMassAction = async () => {
    if (!pendingMassAction) return;
    const action = pendingMassAction;
    setPendingMassAction(null);
    setLunchLoading(true);
    try {
      const res = await fetch(apiUrl("/api/attendance/mass-break"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (data.success) {
        const affected = data.affectedCount ?? data.count ?? 0;
        showToast(
          action === "START_LUNCH"
            ? `Placed ${affected} active employee${affected === 1 ? "" : "s"} onto Lunch Break.`
            : `Resumed work for ${affected} employee${affected === 1 ? "" : "s"} on break.`,
          "success"
        );
      } else {
        showToast(data.error || "Mass action failed", "error");
      }
    } catch {
      showToast("Failed to trigger mass workforce action", "error");
    } finally {
      setLunchLoading(false);
    }
  };

  // ── Change Email ──
  const [emailForm, setEmailForm] = useState({
    currentPassword: "",
    newEmail: "",
  });
  const [emailStatus, setEmailStatus] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatus(null);
    setEmailLoading(true);

    try {
      const res = await fetch(apiUrl("/api/auth/update-credentials"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "email",
          currentPassword: emailForm.currentPassword,
          newValue: emailForm.newEmail,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setEmailStatus({ type: "success", msg: data.message });
        showToast("✅ Email updated! Please log in again.", "success");
        setEmailForm({ currentPassword: "", newEmail: "" });
        // Sign out so user re-authenticates with new email
        setTimeout(() => signOut({ callbackUrl: apiUrl("/login") }), 2500);
      } else {
        setEmailStatus({ type: "error", msg: data.error || "Failed to update email." });
      }
    } catch {
      setEmailStatus({ type: "error", msg: "Network error. Please try again." });
    } finally {
      setEmailLoading(false);
    }
  };

  // ── Change Password ──
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwStatus, setPwStatus] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [pwLoading, setPwLoading] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);

    if (pwForm.newPassword.length < 10 || !/[A-Z]/.test(pwForm.newPassword) || !/[a-z]/.test(pwForm.newPassword) || !/\d/.test(pwForm.newPassword)) {
      setPwStatus({
        type: "error",
        msg: "New password must be at least 10 characters and include uppercase, lowercase, and a number.",
      });
      return;
    }

    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwStatus({ type: "error", msg: "New passwords do not match." });
      return;
    }

    setPwLoading(true);

    try {
      const res = await fetch(apiUrl("/api/auth/update-credentials"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password",
          currentPassword: pwForm.currentPassword,
          newValue: pwForm.newPassword,
          confirmValue: pwForm.confirmPassword,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setPwStatus({ type: "success", msg: data.message });
        showToast("🔐 Password updated! Signing out to refresh session...", "success");
        setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
        setTimeout(() => signOut({ callbackUrl: apiUrl("/login") }), 2500);
      } else {
        setPwStatus({ type: "error", msg: data.error || "Failed to update password." });
      }
    } catch {
      setPwStatus({ type: "error", msg: "Network error. Please try again." });
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        title="Settings"
        description="Manage your account credentials, company configuration, and project templates."
        badge="SYSTEM CONFIG"
        icon={<Settings className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
      />

      {/* ── Account Credentials Section ────────────────────────────────────── */}
      <div>
        {/* Section heading */}
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Account Credentials
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Logged in as{" "}
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {session?.user?.email || "you"}
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* ── Change Email Card ─────────────────────────────────────────── */}
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6">
            {/* Card header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 mb-5">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-500" />
                Change Email Address
              </h3>
              <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                IDENTITY
              </span>
            </div>

            <form onSubmit={handleEmailChange} className="space-y-4">
              <PasswordField
                label="Current Password"
                value={emailForm.currentPassword}
                onChange={(v) => setEmailForm((f) => ({ ...f, currentPassword: v }))}
                placeholder="Enter your current password"
              />
              <Field
                label="New Email Address"
                type="email"
                value={emailForm.newEmail}
                onChange={(v) => setEmailForm((f) => ({ ...f, newEmail: v }))}
                placeholder="new.email@company.com"
              />

              {emailStatus && <StatusBanner type={emailStatus.type} message={emailStatus.msg} />}

              <button
                type="submit"
                disabled={emailLoading || !emailForm.currentPassword || !emailForm.newEmail}
                className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 active:scale-[0.98] text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-1"
              >
                {emailLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Updating Email…</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    <span>Update Email Address</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 text-center leading-relaxed">
                You will be signed out automatically after updating your email.
              </p>
            </form>
          </div>

          {/* ── Change Password Card ──────────────────────────────────────── */}
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6">
            {/* Card header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 mb-5">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Lock className="w-4 h-4 text-zinc-500" />
                Change Password
              </h3>
              <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-zinc-50 dark:bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-500/20">
                SECURITY
              </span>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-4">
              <PasswordField
                label="Current Password"
                value={pwForm.currentPassword}
                onChange={(v) => setPwForm((f) => ({ ...f, currentPassword: v }))}
                placeholder="Enter your current password"
              />
              <PasswordField
                label="New Password"
                value={pwForm.newPassword}
                onChange={(v) => setPwForm((f) => ({ ...f, newPassword: v }))}
                placeholder="Min 10 chars, upper, lower & number"
              />
              <PasswordField
                label="Confirm New Password"
                value={pwForm.confirmPassword}
                onChange={(v) => setPwForm((f) => ({ ...f, confirmPassword: v }))}
                placeholder="Re-enter new password"
              />

              {/* Password match indicator */}
              {pwForm.newPassword && pwForm.confirmPassword && (
                <div
                  className={`text-[11px] font-semibold flex items-center gap-1.5 ${
                    pwForm.newPassword === pwForm.confirmPassword
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-500 dark:text-rose-400"
                  }`}
                >
                  {pwForm.newPassword === pwForm.confirmPassword ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  {pwForm.newPassword === pwForm.confirmPassword
                    ? "Passwords match"
                    : "Passwords do not match"}
                </div>
              )}

              {pwStatus && <StatusBanner type={pwStatus.type} message={pwStatus.msg} />}

              <button
                type="submit"
                disabled={
                  pwLoading ||
                  !pwForm.currentPassword ||
                  !pwForm.newPassword ||
                  !pwForm.confirmPassword
                }
                className="w-full py-3 rounded-xl bg-zinc-600 hover:bg-zinc-500 active:scale-[0.98] text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-1"
              >
                {pwLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Updating Password…</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Update Password</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 text-center leading-relaxed">
                All active sessions will be invalidated and you will be asked to sign in again.
              </p>
            </form>
          </div>
        </div>
      </div>

      {/* ── Company & Playbooks ─────────────────────────────────────────────── */}
      {session?.user?.role === "OWNER" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Company Identity */}
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              Company Identity
            </h2>
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
              TENANT CONTROL
            </span>
          </div>

          <form
            onSubmit={handleSaveCompanySettings}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Company Name:
              </label>
              <input
                type="text"
                required
                disabled={companyLoading}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 transition-all font-medium disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                  Shift Start (IST)
                </label>
                <input
                  type="time"
                  value={workStartTime}
                  onChange={(e) => setWorkStartTime(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 font-mono"
                />
              </div>
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                  Shift End (IST)
                </label>
                <input
                  type="time"
                  value={workEndTime}
                  onChange={(e) => setWorkEndTime(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 font-mono"
                />
              </div>
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                  Grace Period (Min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={graceMinutes}
                  onChange={(e) => setGraceMinutes(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 font-mono"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Standard shift stays 10:00 AM–07:00 PM IST. Late cutoff: 10:10 AM IST (10m grace); punch-in after 1:00 PM IST counts as 2nd Half.
                </p>
              </div>
            </div>

            <div>
              <label className="text-zinc-700 dark:text-zinc-300 font-semibold block mb-1.5">
                Default Currency:
              </label>
              <input
                type="text"
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
                maxLength={10}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-zinc-900 dark:text-zinc-100 font-mono outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={companySaving || companyLoading}
              className="px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs shadow-sm transition-all flex items-center gap-2 mt-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{companySaving ? "Saving..." : companySaved ? "Settings Saved!" : "Save Company Settings"}</span>
            </button>
          </form>
        </div>

        {/* Playbooks Template */}
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Standardized Project Playbooks
            </h2>
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
              4 TEMPLATES
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {playbooks.map((pb) => (
              <div
                key={pb.code}
                className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shadow-xs hover:border-blue-500/40 transition-all"
              >
                <div>
                  <div className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                    {pb.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                    Code: {pb.code} • {pb.stages} Execution Stages
                  </div>
                </div>
                <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-[10px] border border-emerald-200 dark:border-emerald-500/20">
                  ACTIVE
                </span>
              </div>
            ))}
          </div>
        </div>
        
        {/* Workforce Automation */}
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6 md:col-span-2">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Workforce Automation
            </h2>
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
              TIME TRACKING
            </span>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex flex-col md:flex-row items-center justify-between p-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl gap-4">
              <div className="flex-1">
                <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">Force Team Mass Action</h3>
                <p className="text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">Instantly puts all currently working employees onto a Lunch Break, or forces all employees on break back to work.</p>
              </div>
              
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setPendingMassAction("START_LUNCH")}
                  disabled={lunchLoading}
                  className="px-6 py-3 rounded-xl bg-zinc-600 hover:bg-zinc-500 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {lunchLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
                  <span>Trigger Lunch</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPendingMassAction("RESUME_WORK")}
                  disabled={lunchLoading}
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {lunchLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  <span>Resume Work</span>
                </button>
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!pendingMassAction}
        onClose={() => setPendingMassAction(null)}
        onConfirm={executeMassAction}
        title={pendingMassAction === "START_LUNCH" ? "Confirm Mass Lunch Break" : "Confirm Mass Resume Work"}
        message={
          pendingMassAction === "START_LUNCH"
            ? "This will immediately move all currently working employees onto Lunch Break. Proceed?"
            : "This will immediately resume active work timers for all employees currently on break. Proceed?"
        }
        confirmText={pendingMassAction === "START_LUNCH" ? "Yes, Trigger Lunch" : "Yes, Resume All"}
        isDestructive={pendingMassAction === "START_LUNCH"}
      />
    </div>
  );
}
