import React from "react";
import Link from "next/link";
import { FileText, ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Terms & Conditions — ESS OS",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 px-4 py-10">
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Terms &amp; Conditions</h1>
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
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">1. Authorized Access</h2>
          <p>
            ESS OS is an internal enterprise operating system and client delivery portal provided by
            Emperor Smart Solutions. Access is strictly limited to authorized personnel and invited
            clients holding valid credentials or active read-only portal tokens.
          </p>
        </section>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            2. Acceptable Use &amp; Security
          </h2>
          <p>
            Users must safeguard their account passwords, avoid sharing credentials, and only access
            client, financial, and employee data required for their assigned duties. Unauthorized
            scraping, credential sharing, or bypassing access controls is strictly prohibited.
          </p>
        </section>

        <section className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            3. Client Portal &amp; Billing
          </h2>
          <p>
            Project timelines, milestone progress, and invoice summaries presented via Client Portal
            links reflect current delivery records and are governed by your signed Master Service
            Agreement or Proposal with Emperor Smart Solutions.
          </p>
        </section>
      </div>
    </div>
  );
}
