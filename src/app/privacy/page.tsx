import React from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Privacy Policy — ESS OS",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 px-4 py-10">
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Privacy Policy</h1>
              <p className="text-xs text-zinc-500">Emperor Smart Solutions (ESS OS) · Effective 2026</p>
            </div>
          </div>
          <Link
            href="/login"
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
        </div>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">1. Data We Collect</h2>
          <p>
            ESS OS collects business operational records strictly required for employment administration,
            attendance and leave management, CRM sales pipeline tracking, project delivery, and billing.
            Employee KYC verification records (such as masked Aadhaar, PAN, and bank payout details) are
            encrypted at rest using AES-256-GCM and stored in access-controlled server storage.
          </p>
        </section>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">2. Cookies &amp; Sessions</h2>
          <p>
            Authentication relies on HttpOnly, SameSite=Lax, Secure (over HTTPS) session cookies paired
            with CSRF protection. Optional preference settings (theme, consent choices) are stored
            locally in your browser. Non-essential tracking or push permissions are never activated
            without explicit user action.
          </p>
        </section>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            3. Access Control &amp; Retention
          </h2>
          <p>
            Access to sensitive staff and client data is governed by strict role-based access control
            (Owner, Sub-Admin module grants, Sales, Employee, Client Portal). All privileged actions,
            credential changes, and KYC reviews are recorded in an immutable audit log.
          </p>
        </section>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            4. Your Rights (India DPDP Act &amp; Data Requests)
          </h2>
          <p>
            You may request correction, export, or deletion of personal data subject to statutory
            payroll, tax, and audit retention obligations by contacting the ESS Company Administrator.
          </p>
        </section>
      </div>
    </div>
  );
}
