"use client";

import React, { useState } from "react";
import { Send, Bot, RefreshCw } from "lucide-react";
import { apiUrl } from "@/lib/config";

export function AIOwnerAssistant() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);

  const prompts = [
    "Morning Brief",
    "Overdue Payments",
    "Sales Pipeline",
    "Team Attendance & Leave",
  ];

  const handleAsk = async (userQuery: string) => {
    if (!userQuery.trim() || loading) return;
    setLoading(true);
    setResponse(null);

    try {
      const res = await fetch(apiUrl("/api/ai/query"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: userQuery.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResponse(json.error || "Unable to fetch insights.");
      } else {
        setResponse(
          json.data?.reply || json.data?.answer || json.reply || json.answer || "No insights found."
        );
      }
    } catch {
      setResponse("Could not reach ESS AI service. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#111113] rounded-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Executive Brief
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ask anything about revenue, sales pipeline, projects, or team attendance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {prompts.map((p, idx) => (
            <button
              type="button"
              key={idx}
              disabled={loading}
              onClick={() => {
                setQuery(p);
                void handleAsk(p);
              }}
              className="text-xs font-medium px-2.5 py-1 rounded-md bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors border border-zinc-200 dark:border-zinc-800"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {response && (
          <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
            <div className="font-semibold text-zinc-950 dark:text-zinc-50 mb-1.5 flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-zinc-500" />
              <span>Executive Summary</span>
            </div>
            {response}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(query);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about morning brief, overdue invoices, sales pipeline, or attendance..."
            className="flex-1 h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
