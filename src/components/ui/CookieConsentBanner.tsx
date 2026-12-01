"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Shield, SlidersHorizontal, X } from "lucide-react";

const STORAGE_KEY = "ess_cookie_consent_v1";

interface ConsentPreferences {
  essential: true;
  analytics: boolean;
  notifications: boolean;
  updatedAt: string;
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [managing, setManaging] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [notifications, setNotifications] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  const saveConsent = (prefs: { analytics: boolean; notifications: boolean }) => {
    const record: ConsentPreferences = {
      essential: true,
      analytics: prefs.analytics,
      notifications: prefs.notifications,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
      // ignore storage errors
    }
    setVisible(false);
    setManaging(false);
  };

  if (!visible) return null;

  return (
    <aside
      role="dialog"
      aria-label="Cookie and Privacy Preferences"
      className="fixed bottom-4 left-4 right-4 sm:left-5 sm:right-auto sm:max-w-md z-[90] bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-elevated p-4 text-zinc-900 dark:text-zinc-100"
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold">Cookies &amp; Privacy</h2>
            {managing && (
              <button
                type="button"
                onClick={() => setManaging(false)}
                aria-label="Close preferences"
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            ESS OS uses essential HttpOnly session cookies for authentication and security. Optional
            preferences remain off until you consent. Review our{" "}
            <Link href="/privacy" className="text-blue-600 dark:text-blue-400 font-medium hover:underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="text-blue-600 dark:text-blue-400 font-medium hover:underline">
              Terms
            </Link>
            .
          </p>

          {managing && (
            <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">
                    Essential Session &amp; Security
                  </div>
                  <div className="text-[11px] text-zinc-500">Required for sign-in and CSRF protection</div>
                </div>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Always On
                </span>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">
                    Diagnostics &amp; Performance
                  </div>
                  <div className="text-[11px] text-zinc-500">Helps monitor page reliability</div>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="w-4 h-4 accent-zinc-900 dark:accent-zinc-100 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">
                    Desktop Push Preferences
                  </div>
                  <div className="text-[11px] text-zinc-500">Remember push alert opt-in state</div>
                </div>
                <input
                  type="checkbox"
                  checked={notifications}
                  onChange={(e) => setNotifications(e.target.checked)}
                  className="w-4 h-4 accent-zinc-900 dark:accent-zinc-100 rounded"
                />
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            {managing ? (
              <button
                type="button"
                onClick={() => saveConsent({ analytics, notifications })}
                className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 text-xs font-medium transition-opacity"
              >
                Save Preferences
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => saveConsent({ analytics: true, notifications: true })}
                  className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 text-xs font-medium transition-opacity"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() => saveConsent({ analytics: false, notifications: false })}
                  className="h-8 px-3 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium transition-colors"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={() => setManaging(true)}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Preferences</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
