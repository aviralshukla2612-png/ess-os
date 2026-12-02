"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import {
  ShieldAlert,
  CreditCard,
  Building2,
  User,
  ArrowRight,
  X,
} from "lucide-react";
import { apiUrl } from "@/lib/config";

export function KycReminderPopup() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [rejectionNote, setRejectionNote] = useState<string | null>(null);
  const storageKey = session?.user?.id
    ? `kyc_reminder_dismissed_${session.user.id}`
    : "kyc_reminder_dismissed";

  useEffect(() => {
    const role = session?.user?.role;
    if (
      status !== "authenticated" ||
      !session?.user ||
      role === "OWNER" ||
      role === "CLIENT" ||
      pathname?.includes("/kyc") ||
      pathname?.includes("/login")
    ) {
      return;
    }

    try {
      if (sessionStorage.getItem(storageKey) === "true") return;
    } catch {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const checkKycStatus = async () => {
      try {
        const res = await fetch(apiUrl("/api/kyc"));
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (cancelled) return;
        if (
          json.success &&
          json.data &&
          (json.data.status === "NOT_SUBMITTED" || json.data.status === "REJECTED")
        ) {
          setRejectionNote(json.data.status === "REJECTED" ? json.data.rejectionReason || null : null);
          timer = setTimeout(() => {
            if (!cancelled) setIsOpen(true);
          }, 1200);
        }
      } catch {
        // ignored
      }
    };

    checkKycStatus();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [session?.user, status, pathname, storageKey]);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem(storageKey, "true");
    } catch {}
  };

  const handleGoToKyc = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem(storageKey, "true");
    } catch {}
    router.push("/kyc");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-zinc-950/50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-w-md w-full bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-elevated p-6 space-y-5 text-zinc-900 dark:text-zinc-100"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                Payroll Compliance
              </span>
              <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
                Submit KYC Verification Details
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close KYC reminder"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {rejectionNote
            ? `Your previous KYC submission requires revision: "${rejectionNote}". Please update and resubmit your details.`
            : "Upload your identification and bank payout details so HR & Payroll can verify your employee profile."}
        </p>

        <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
            Required documents
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <div className="flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>Aadhaar Front &amp; Back</span>
            </div>
            <div className="flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>PAN Card Document</span>
            </div>
            <div className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>Passport Size Photo</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>Bank A/C &amp; Passbook</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleDismiss}
            className="h-9 px-3.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium text-xs transition-colors"
          >
            Remind Me Later
          </button>
          <button
            type="button"
            onClick={handleGoToKyc}
            className="h-9 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 font-medium text-xs transition-opacity flex items-center gap-1.5"
          >
            <span>Complete KYC</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
