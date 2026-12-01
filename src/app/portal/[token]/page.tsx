import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Receipt,
  Clock,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { BASE_PATH, sanitizeExternalUrl } from "@/lib/config";

export default async function ClientPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const portalToken = await prisma.clientPortalToken.findUnique({
    where: { token },
    include: {
      client: {
        select: {
          id: true,
          companyName: true,
          contacts: {
            where: { isPrimary: true },
            take: 1,
            select: { name: true },
          },
        },
      },
      project: {
        include: {
          stages: { orderBy: { orderIndex: "asc" } },
          paymentMilestones: { orderBy: { dueDate: "asc" } },
          invoices: { orderBy: { createdAt: "desc" }, take: 10 },
          clientUpdates: {
            where: { visibility: "CLIENT_VISIBLE" },
            orderBy: { createdAt: "desc" },
            take: 5,
            include: { author: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!portalToken || !portalToken.isActive || portalToken.expiresAt < new Date()) {
    return notFound();
  }

  const clientRecord = portalToken.client;
  const activeProject = portalToken.project;

  const safeStagingUrl = sanitizeExternalUrl(activeProject?.stagingUrl);
  const safeProductionUrl = sanitizeExternalUrl(activeProject?.liveUrl);

  const stages = activeProject?.stages || [];
  const milestones = activeProject?.paymentMilestones || [];
  const updates = activeProject?.clientUpdates || [];
  const invoices = activeProject?.invoices || [];

  const progress = Math.min(100, Math.max(0, activeProject?.progressPercentage ?? 0));
  const launchDate = activeProject?.targetDeadline
    ? new Date(activeProject.targetDeadline).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "TBD";

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={`${BASE_PATH}/ess-logo.png`}
              alt="ESS Logo"
              className="w-8 h-8 object-contain"
            />
            <div>
              <h1 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                ESS Client Portal
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Verified read-only delivery &amp; billing status
              </p>
            </div>
          </div>

          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Verified Access</span>
          </span>
        </div>

        {/* Project Summary Card */}
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {clientRecord.companyName}
              </span>
              <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50 tracking-tight">
                {activeProject ? activeProject.name : "Client Onboarding"}
              </h2>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 pt-0.5 flex flex-wrap items-center gap-3">
                <span>
                  Target Launch:{" "}
                  <strong className="font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {launchDate}
                  </strong>
                </span>
                {activeProject?.status && (
                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 font-medium text-[11px]">
                    {activeProject.status.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {safeStagingUrl && (
                <a
                  href={safeStagingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 font-medium text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Staging Preview</span>
                </a>
              )}
              {safeProductionUrl && (
                <a
                  href={safeProductionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 font-medium text-xs inline-flex items-center gap-1.5 transition-opacity"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Live Site</span>
                </a>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-zinc-600 dark:text-zinc-400">
                Overall Project Completion
              </span>
              <span className="font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {progress}%
              </span>
            </div>
            <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-zinc-900 dark:bg-zinc-100 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Delivery & Updates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
            <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Delivery Stages &amp; Milestones</span>
            </h3>

            <div className="space-y-2 text-xs">
              {stages.length === 0 && milestones.length === 0 ? (
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-500 text-center">
                  Delivery milestones will appear here once finalized.
                </div>
              ) : (
                <>
                  {stages.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{s.name}</div>
                        <div className="text-[11px] text-zinc-500">
                          {s.status.replace(/_/g, " ")}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                        {s.status === "COMPLETED"
                          ? "100%"
                          : s.status === "IN_PROGRESS"
                          ? "Active"
                          : "Pending"}
                      </span>
                    </div>
                  ))}
                  {milestones.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{m.title}</div>
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>
                            Due{" "}
                            {new Date(m.dueDate).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {m.status}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
            <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-zinc-500" />
              <span>Published Updates</span>
            </h3>

            {updates.length === 0 ? (
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                No client-visible updates have been published yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {updates.map((upd) => (
                  <div
                    key={upd.id}
                    className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5 text-xs"
                  >
                    <div className="flex justify-between gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                      <span>{upd.title}</span>
                      <span className="text-zinc-400 font-normal text-[11px] tabular-nums shrink-0">
                        {new Date(upd.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line">
                      {upd.content}
                    </p>
                    <div className="text-[11px] text-zinc-400">
                      Posted by {upd.author?.name || "ESS Delivery Team"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Invoices */}
        {invoices.length > 0 && (
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
            <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-zinc-500" />
              <span>Billing &amp; Invoices</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] font-medium text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Invoice #</th>
                    <th className="py-2 pr-4 font-medium">Amount</th>
                    <th className="py-2 pr-4 font-medium">Due Date</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-4 font-mono text-[12px] font-medium text-zinc-900 dark:text-zinc-100">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 pr-4 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                        ₹{Number(inv.grandTotal).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-4 text-zinc-500 tabular-nums">
                        {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                            inv.status === "PAID"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20"
                              : inv.status === "OVERDUE"
                              ? "bg-red-50 text-red-700 border-red-200/80 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20"
                              : "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20"
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-zinc-400 pt-2 flex items-center justify-center gap-3">
          <span>ESS Company Client Portal</span>
          <span>·</span>
          <Link href="/privacy" className="hover:text-zinc-700 dark:hover:text-zinc-200 hover:underline">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-zinc-700 dark:hover:text-zinc-200 hover:underline">
            Terms &amp; Conditions
          </Link>
        </div>
      </div>
    </div>
  );
}
