"use client";

import React, { useState } from "react";
import {
  Send,
  Bot,
  User,
  X,
  CheckCircle2,
  Clock,
  Users,
  Building2,
  RefreshCw,
  FileText,
  Trophy,
  UserCheck,
  UserX,
} from "lucide-react";
import { apiUrl } from "@/lib/config";

interface Message {
  role: "user" | "assistant";
  content: string;
  toolUsed?: string;
  source?: "ollama" | "fallback";
  data?: any;
  downloadUrl?: string;
}

function renderCleanContent(text: string) {
  if (!text) return null;

  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 font-sans">
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={lineIdx} className="h-1" />;

        const isBullet = trimmed.startsWith("•") || trimmed.startsWith("-");
        const cleanLine = isBullet ? trimmed.replace(/^[•-]\s*/, "") : trimmed;
        const parts = cleanLine.split(/(\*{2}.*?\*{2})/g);

        return (
          <div
            key={lineIdx}
            className={`${isBullet ? "flex items-start gap-2 pl-1" : ""} leading-relaxed`}
          >
            {isBullet && (
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 mt-1.5 shrink-0" />
            )}
            <div className="flex-1">
              {parts.map((part, pIdx) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                  return (
                    <strong key={pIdx} className="font-semibold text-zinc-950 dark:text-zinc-50">
                      {part.slice(2, -2)}
                    </strong>
                  );
                }
                return <span key={pIdx}>{part.replace(/\*\*/g, "")}</span>;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AttendanceAiAssistant({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello. I can analyze live attendance logs, employee rosters, late arrivals, and sales performance directly from your database. What would you like to check?",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    "How many employees are present today?",
    "How many employees are in sales?",
    "Who arrived late today?",
    "Which employees have incomplete check-outs?",
    "Show attendance for Sales department",
    "Generate monthly attendance summary",
  ];

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    setInput("");
    const newMessages: Message[] = [...messages, { role: "user", content: query }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const res = await fetch(apiUrl("/api/attendance/analytics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: query }),
      });

      const data = await res.json();

      if (data.success) {
        setMessages([
          ...newMessages,
          {
            role: "assistant",
            content: data.explanation || "Query executed successfully.",
            toolUsed: data.toolUsed,
            source: data.source,
            data: data.data,
            downloadUrl: data.downloadUrl || data.data?.downloadUrl,
          },
        ]);
      } else {
        setMessages([
          ...newMessages,
          {
            role: "assistant",
            content: data.explanation || data.error || "Unable to complete query.",
            source: data.source || "fallback",
          },
        ]);
      }
    } catch {
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content: "Network error connecting to the Analytics Assistant. Please check connectivity.",
          source: "fallback",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-end bg-zinc-950/50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="ESS Operations Assistant"
        className="w-full max-w-lg h-full bg-white dark:bg-[#111113] border-l border-zinc-200 dark:border-zinc-800 shadow-elevated flex flex-col justify-between overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">
                  Operations Assistant
                </h3>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                  Live DB
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Attendance, workforce &amp; sales queries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, idx) => {
            const summaryData =
              msg.data?.type === "summary"
                ? msg.data.data
                : msg.data?.present !== undefined
                ? msg.data
                : null;
            const salesData = msg.data?.type === "sales_performance" ? msg.data : null;

            return (
              <div
                key={idx}
                className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[86%] rounded-xl px-3.5 py-3 text-xs leading-relaxed space-y-3 ${
                    msg.role === "user"
                      ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium"
                      : "bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  {msg.role === "assistant" &&
                    msg.toolUsed &&
                    !["assistant_guide", "general_chat", "none", "guide"].includes(msg.toolUsed) && (
                      <div className="flex items-center gap-1.5 pb-2 border-b border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono text-zinc-500">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        <span>{msg.toolUsed}</span>
                        <span>·</span>
                        <span>Verified</span>
                      </div>
                    )}

                  <div>{renderCleanContent(msg.content)}</div>

                  {msg.downloadUrl && msg.downloadUrl.startsWith("/") && (
                    <div className="pt-1">
                      <a
                        href={msg.downloadUrl}
                        download
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 rounded-lg text-xs font-medium transition-opacity"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Download PDF Report</span>
                      </a>
                    </div>
                  )}

                  {msg.data?.type === "employee_profile" && msg.data?.found && msg.data?.user && (
                    <div className="p-3 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center font-semibold text-xs">
                            {msg.data.user.name.charAt(0)}
                          </div>
                          <div>
                            <div className="font-semibold text-xs text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                              <span>{msg.data.user.name}</span>
                              {msg.data.isSelf && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {msg.data.user.designation} · {msg.data.user.department}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                          {msg.data.user.employeeCode}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              msg.data.user.todayStatus === "PRESENT" ? "bg-emerald-500" : "bg-zinc-400"
                            }`}
                          />
                          <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                            {msg.data.user.todayStatus === "PRESENT"
                              ? `Present (In: ${msg.data.user.punchIn})`
                              : "Not checked in today"}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-400 truncate max-w-[150px]">
                          {msg.data.user.email}
                        </span>
                      </div>
                    </div>
                  )}

                  {msg.data?.type === "department_employees" && (
                    <div className="p-3 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-zinc-500" />
                          <div>
                            <div className="font-semibold text-xs text-zinc-950 dark:text-zinc-50">
                              {msg.data.department} Team
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {msg.data.totalEmployees} active member
                              {msg.data.totalEmployees === 1 ? "" : "s"}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.data.employees?.map((emp: any, i: number) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                          >
                            <span className="font-medium">{emp.name}</span>
                            <span className="text-[10px] text-zinc-400">({emp.designation})</span>
                            <span className="text-[10px] font-mono text-zinc-500">{emp.code}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.data?.type === "department_summary" &&
                    msg.data?.employees &&
                    msg.data.todayTotalCount > 0 && (
                      <div className="p-3 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-zinc-500" />
                            <div>
                              <div className="font-semibold text-xs text-zinc-950 dark:text-zinc-50">
                                {msg.data.department} Attendance
                              </div>
                              <div className="text-[11px] text-zinc-500 tabular-nums">
                                {msg.data.todayPresentCount} of {msg.data.todayTotalCount} present
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.data.employees?.map((emp: any, i: number) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  emp.todayStatus === "PRESENT" ? "bg-emerald-500" : "bg-zinc-400"
                                }`}
                              />
                              <span className="font-medium">{emp.name}</span>
                              <span className="text-[10px] text-zinc-500 tabular-nums">
                                {emp.todayStatus === "PRESENT" ? emp.todayPunchIn : "Absent"}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                  {summaryData && (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[11px] text-zinc-500">Present</div>
                          <div className="text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {summaryData.present}{" "}
                            <span className="text-xs font-normal text-zinc-400">
                              / {summaryData.totalExpected}
                            </span>
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[11px] text-zinc-500">Absent</div>
                          <div className="text-base font-semibold tabular-nums text-red-600 dark:text-red-400 mt-0.5">
                            {summaryData.absent}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[11px] text-zinc-500">Late Arrivals</div>
                          <div className="text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                            {summaryData.late}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[11px] text-zinc-500">Open Shifts</div>
                          <div className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {summaryData.incompleteCheckout}
                          </div>
                        </div>
                      </div>

                      {summaryData.presentEmployees?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-1.5">
                          <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Present ({summaryData.presentEmployees.length})</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {summaryData.presentEmployees.map((emp: any, i: number) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-zinc-900 text-[11px] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                              >
                                <span className="font-medium">{emp.name}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {summaryData.absentEmployees?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-red-50/60 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 space-y-1.5">
                          <div className="text-[11px] font-medium text-red-700 dark:text-red-400 flex items-center gap-1.5">
                            <UserX className="w-3.5 h-3.5" />
                            <span>Absent ({summaryData.absentEmployees.length})</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {summaryData.absentEmployees.map((emp: any, i: number) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-zinc-900 text-[11px] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                              >
                                <span className="font-medium">{emp.name}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {summaryData.lateEmployees?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 space-y-1.5">
                          <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Late ({summaryData.lateEmployees.length})</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {summaryData.lateEmployees.map((emp: any, i: number) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white dark:bg-zinc-900 text-[11px] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                              >
                                <span className="font-medium">{emp.name}</span>
                                <span className="text-[10px] font-mono tabular-nums text-amber-600 dark:text-amber-400">
                                  {emp.punchIn}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {salesData && salesData.topPerson && (
                    <div className="p-3 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2">
                        <div className="flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <div>
                            <div className="font-semibold text-xs text-zinc-950 dark:text-zinc-50">
                              {salesData.topPerson.name}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {salesData.topPerson.designation}
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/20">
                          Top Performer
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[10px] text-zinc-500">Won Revenue</div>
                          <div className="font-semibold text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
                            ₹{(salesData.topPerson.wonValue || 0).toLocaleString("en-IN")}
                          </div>
                        </div>
                        <div className="p-2 rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                          <div className="text-[10px] text-zinc-500">Active Pipeline</div>
                          <div className="font-semibold text-sm tabular-nums text-zinc-900 dark:text-zinc-100">
                            ₹{(salesData.topPerson.pipelineValue || 0).toLocaleString("en-IN")}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="w-7 h-7 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex gap-2.5 justify-start items-center">
              <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              </div>
              <div className="bg-zinc-50 dark:bg-zinc-900 rounded-lg px-3.5 py-2.5 text-xs text-zinc-500 border border-zinc-200 dark:border-zinc-800">
                Querying database records...
              </div>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
          {quickPrompts.map((q, idx) => (
            <button
              type="button"
              key={idx}
              disabled={loading}
              onClick={() => handleSend(q)}
              className="text-[11px] px-2.5 py-1 rounded-md whitespace-nowrap bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors font-medium"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask about attendance, staff, or sales..."
            className="flex-1 h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 placeholder:text-zinc-400"
          />
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            aria-label="Send query"
            className="h-9 px-3.5 bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 disabled:opacity-40 text-white dark:text-zinc-900 rounded-lg inline-flex items-center justify-center transition-opacity"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
