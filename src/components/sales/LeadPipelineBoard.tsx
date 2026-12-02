"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PhoneCall,
  ArrowRight,
  ArrowUpRight,
  Trash,
  Pencil,
  Clock,
  FileText,
  MessageCircle,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { EditLeadModal } from "./EditLeadModal";
import { useToast } from "@/components/ui/Toast";
import {
  STAGE_LIST,
  SOURCE_LABELS,
  SalesRepOption,
  formatINR,
  getPriorityBadgeClass,
  buildWhatsAppUrl,
} from "@/lib/salesHelpers";

export interface Lead {
  id: string;
  leadNumber: string;
  clientName: string;
  contactPerson: string;
  email: string;
  phone: string;
  whatsapp?: string;
  source?: string;
  stage: string;
  leadValue: number;
  expectedRevenue: number;
  projectScope: string;
  assignedSalespersonId?: string | null;
  assignedSales: string;
  nextFollowupDate: string | null;
  leadPriority: string;
  gstNo?: string;
  remarks?: string;
  lostReason?: string | null;
  convertedClientId?: string | null;
  daysIdle?: number;
  hasOverdueFollowup?: boolean;
  quotesCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export function LeadPipelineBoard({
  leads,
  salesReps = [],
  updateLeadStageApi,
  onRequestMarkLost,
  convertLeadToClientApi,
  deleteLeadApi,
  onLeadUpdated,
}: {
  leads: Lead[];
  salesReps?: SalesRepOption[];
  updateLeadStageApi: (leadId: string, newStage: string) => void;
  onRequestMarkLost?: (lead: Lead) => void;
  convertLeadToClientApi: (leadId: string) => void;
  deleteLeadApi?: (leadId: string) => void;
  onLeadUpdated?: (lead: Lead) => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [deleteLeadId, setDeleteLeadId] = useState<string | null>(null);
  const [convertLead, setConvertLead] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex gap-3.5 overflow-x-auto pb-4 pt-1">
        {STAGE_LIST.map((stage) => {
          const stageLeads = leads.filter((l) => l.stage === stage.id);
          const totalVal = stageLeads.reduce((acc, curr) => acc + Number(curr.leadValue || 0), 0);

          return (
            <div
              key={stage.id}
              className="w-[296px] shrink-0 bg-zinc-50/90 dark:bg-zinc-900/70 rounded-xl p-3 border border-zinc-200 dark:border-zinc-800 space-y-3 flex flex-col"
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add(
                  "border-blue-500",
                  "bg-blue-50/30",
                  "dark:bg-blue-950/20"
                );
              }}
              onDragLeave={(e) => {
                e.currentTarget.classList.remove(
                  "border-blue-500",
                  "bg-blue-50/30",
                  "dark:bg-blue-950/20"
                );
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove(
                  "border-blue-500",
                  "bg-blue-50/30",
                  "dark:bg-blue-950/20"
                );
                const leadId = e.dataTransfer.getData("leadId");
                if (!leadId) return;
                const draggedLead = leads.find((l) => l.id === leadId);
                if (!draggedLead || draggedLead.stage === stage.id) return;

                if (stage.id === "LOST" && onRequestMarkLost) {
                  onRequestMarkLost(draggedLead);
                  return;
                }
                updateLeadStageApi(leadId, stage.id);
              }}
            >
              {/* Column Header */}
              <div className="px-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${stage.dotClass}`} />
                    <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                      {stage.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                    {stageLeads.length}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="tabular-nums font-medium">{formatINR(totalVal)}</span>
                  <span className="tabular-nums">{stage.weightPct}% prob</span>
                </div>
              </div>

              {/* Cards */}
              <div className="space-y-2.5 flex-1">
                {stageLeads.length === 0 && (
                  <div className="py-8 px-3 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-400 dark:text-zinc-500">
                    Drop lead here
                  </div>
                )}

                {stageLeads.map((lead) => {
                  const isActive = lead.stage !== "WON" && lead.stage !== "LOST";
                  const isStale = isActive && (lead.daysIdle || 0) >= 5;
                  const waUrl = buildWhatsAppUrl(
                    lead.whatsapp || lead.phone,
                    `Hi ${lead.contactPerson.split(" ")[0]}, following up from Emperor Smart Solutions regarding ${lead.clientName}.`
                  );

                  return (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("leadId", lead.id);
                      }}
                      onClick={(e) => {
                        const target = e.target as HTMLElement;
                        if (!target.closest("button") && !target.closest("a")) {
                          router.push(`/leads/${lead.id}`);
                        }
                      }}
                      className={`p-3.5 rounded-lg border transition-colors space-y-2.5 group cursor-grab active:cursor-grabbing ${
                        lead.stage === "LOST"
                          ? "bg-zinc-50 dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 opacity-80 hover:opacity-100"
                          : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600"
                      }`}
                    >
                      {/* Top row: code + priority + actions */}
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-medium text-zinc-400 dark:text-zinc-500 truncate">
                          {lead.leadNumber}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${getPriorityBadgeClass(
                              lead.leadPriority
                            )}`}
                          >
                            {lead.leadPriority}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingLead(lead);
                            }}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                            title="Edit lead"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/leads/${lead.id}`);
                            }}
                            className="p-1 rounded text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                            title="Open Lead 360"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                          {deleteLeadApi && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDeleteLeadId(lead.id);
                              }}
                              className="p-1 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Delete lead (Owner only)"
                            >
                              <Trash className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Title & Contact */}
                      <div>
                        <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                          {lead.clientName}
                        </h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {lead.contactPerson}
                        </p>
                      </div>

                      {/* Deal Value + Signals Row */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatINR(lead.leadValue)}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {lead.source && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              {SOURCE_LABELS[lead.source] || lead.source}
                            </span>
                          )}
                          {(lead.quotesCount || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                              <FileText className="w-2.5 h-2.5" />
                              {lead.quotesCount}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Alert chips: Overdue / Stale */}
                      {(lead.hasOverdueFollowup || isStale) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {lead.hasOverdueFollowup && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Overdue follow-up
                            </span>
                          )}
                          {isStale && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock className="w-2.5 h-2.5" />
                              {lead.daysIdle}d idle
                            </span>
                          )}
                        </div>
                      )}

                      {/* Quick Call / WhatsApp + Rep Footer */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                        <div className="flex items-center gap-1.5">
                          {lead.phone && (
                            <a
                              href={`tel:${lead.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 transition-colors"
                              title={`Call ${lead.phone}`}
                            >
                              <PhoneCall className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>Call</span>
                            </a>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                              title="Message on WhatsApp"
                            >
                              <MessageCircle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>WA</span>
                            </a>
                          )}
                        </div>
                        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate max-w-[100px]">
                          {lead.assignedSales}
                        </span>
                      </div>

                      {/* WON conversion state */}
                      {lead.stage === "WON" &&
                        (lead.convertedClientId ? (
                          <Link
                            href={`/clients/${lead.convertedClientId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center justify-between hover:bg-emerald-100/70 dark:hover:bg-emerald-950/80 transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Converted
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-emerald-800 dark:text-emerald-200">
                              Client
                              <ArrowUpRight className="w-3 h-3" />
                            </span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setConvertLead(lead);
                            }}
                            className="w-full py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>Convert to Client</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ))}

                      {/* LOST state with reason + reopen */}
                      {lead.stage === "LOST" && (
                        <div className="py-1.5 px-2.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 text-[11px] flex items-center justify-between gap-2">
                          <span className="truncate font-medium">
                            {lead.lostReason || "Deal Lost"}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              updateLeadStageApi(lead.id, "NEGOTIATION");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                            title="Reopen to Negotiation"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reopen
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmModal
        isOpen={!!deleteLeadId}
        onClose={() => setDeleteLeadId(null)}
        onConfirm={() => {
          if (deleteLeadId && deleteLeadApi) {
            deleteLeadApi(deleteLeadId);
          }
        }}
        title="Delete Lead"
        message="Are you sure you want to permanently delete this lead? This removes associated follow-ups and activity logs."
        confirmText="Delete Lead"
        isDestructive={true}
      />

      <ConfirmModal
        isOpen={!!convertLead}
        onClose={() => setConvertLead(null)}
        onConfirm={() => {
          if (convertLead && convertLeadToClientApi) {
            convertLeadToClientApi(convertLead.id);
          }
        }}
        title="Convert Lead to Client"
        message={
          convertLead
            ? `Create a Client record, initial Project workspace, link existing quotes, and generate a 90-day Client Portal link for "${convertLead.clientName}"?`
            : ""
        }
        confirmText="Convert Now"
      />

      <EditLeadModal
        isOpen={!!editingLead}
        lead={editingLead}
        salesReps={salesReps}
        onClose={() => setEditingLead(null)}
        onSuccess={(updatedLead) => {
          showToast(`Lead "${updatedLead.clientName}" updated`, "success");
          if (onLeadUpdated) {
            onLeadUpdated(updatedLead);
          }
        }}
      />
    </div>
  );
}
