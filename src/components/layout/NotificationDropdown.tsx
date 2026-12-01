"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Bell,
  CheckCheck,
  LogIn,
  Coffee,
  Play,
  LogOut,
  AlertCircle,
  FolderKanban,
  Info,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Calendar,
  Utensils,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { requestForToken } from "@/lib/firebase";
import { apiUrl, BASE_PATH } from "@/lib/config";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  urgency?: string;
  isRead: boolean;
  createdAt: string;
}

export function NotificationDropdown() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [permissionStatus, setPermissionStatus] = useState<string>("default");
  const [hasPushPermission, setHasPushPermission] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [permissionMessage, setPermissionMessage] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermissionStatus(Notification.permission);
      setHasPushPermission(Notification.permission === "granted");
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const res = await fetch(apiUrl("/api/notifications"));
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) {
        const list = Array.isArray(json.data) ? json.data : [];
        setNotifications(list);
        setUnreadCount(
          json.unreadCount ?? list.filter((n: NotificationItem) => !n.isRead).length
        );
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const handleEnablePush = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPermissionMessage(null);

    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermissionMessage("Notifications are not supported in this browser.");
      return;
    }

    if (Notification.permission === "denied") {
      setPermissionMessage(
        "Notifications are blocked in your browser settings. Open Site Settings in the address bar, set Notifications to Allow, and refresh."
      );
      return;
    }

    try {
      setIsEnabling(true);
      const permission = await Notification.requestPermission();
      setPermissionStatus(permission);

      if (permission === "granted") {
        setHasPushPermission(true);
        setPermissionMessage(null);
        try {
          const token = await requestForToken();
          if (token) {
            await fetch(apiUrl("/api/users/fcm-token"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token }),
            });
          }
        } catch {
          // ignore if Firebase keys not configured in dev
        }
      } else if (permission === "denied") {
        setPermissionMessage(
          "Permission was denied. Open Site Settings next to the URL, allow Notifications, and reload."
        );
      }
    } catch (err: unknown) {
      setPermissionMessage(
        err instanceof Error ? err.message : "Could not trigger permission prompt."
      );
    } finally {
      setIsEnabling(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setIsLoading(true);
      await fetch(apiUrl("/api/notifications/mark-read"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  };

  const handleItemClick = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      try {
        await fetch(apiUrl("/api/notifications/mark-read"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationIds: [notif.id] }),
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }

    setIsOpen(false);
    if (notif.linkUrl) {
      const cleanPath = notif.linkUrl.startsWith(BASE_PATH)
        ? notif.linkUrl.slice(BASE_PATH.length) || "/attendance"
        : notif.linkUrl;
      router.push(cleanPath);
    }
  };

  const formatTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  };

  const getNotificationIcon = (title: string) => {
    const t = title.toLowerCase();
    const box = "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border";
    if (t.includes("punch-in") || t.includes("approved")) {
      return (
        <div className={`${box} bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20`}>
          {t.includes("approved") ? <CheckCircle2 className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
        </div>
      );
    }
    if (t.includes("break start") || t.includes("coffee")) {
      return (
        <div className={`${box} bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/20`}>
          <Coffee className="w-3.5 h-3.5" />
        </div>
      );
    }
    if (t.includes("lunch")) {
      return (
        <div className={`${box} bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/20`}>
          <Utensils className="w-3.5 h-3.5" />
        </div>
      );
    }
    if (t.includes("work resumed") || t.includes("break end")) {
      return (
        <div className={`${box} bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200/70 dark:border-blue-500/20`}>
          <Play className="w-3.5 h-3.5 ml-0.5" />
        </div>
      );
    }
    if (t.includes("declined") || t.includes("rejected") || t.includes("punch-out")) {
      return (
        <div className={`${box} bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border-red-200/70 dark:border-red-500/20`}>
          {t.includes("punch-out request") ? (
            <AlertCircle className="w-3.5 h-3.5" />
          ) : t.includes("punch-out") ? (
            <LogOut className="w-3.5 h-3.5" />
          ) : (
            <XCircle className="w-3.5 h-3.5" />
          )}
        </div>
      );
    }
    if (t.includes("leave")) {
      return (
        <div className={`${box} bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700`}>
          <Calendar className="w-3.5 h-3.5" />
        </div>
      );
    }
    if (t.includes("project") || t.includes("task")) {
      return (
        <div className={`${box} bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200/70 dark:border-blue-500/20`}>
          <FolderKanban className="w-3.5 h-3.5" />
        </div>
      );
    }
    return (
      <div className={`${box} bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700`}>
        <Info className="w-3.5 h-3.5" />
      </div>
    );
  };

  return (
    <div className="relative shrink-0" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications();
        }}
        aria-label="Notifications"
        title="Notifications"
        className={`relative h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors ${
          isOpen
            ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-zinc-700"
            : "bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800"
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex items-center justify-center rounded-full h-4 min-w-[16px] px-1 bg-red-600 text-[10px] font-semibold tabular-nums text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-80 sm:w-96 max-w-[90vw] bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-elevated z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-zinc-950 dark:text-zinc-50">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={isLoading}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {!hasPushPermission && (
            <div className="px-4 py-2.5 bg-amber-50/70 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/20 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-[11px] font-medium text-amber-900 dark:text-amber-300 truncate">
                    {permissionStatus === "denied"
                      ? "Desktop alerts blocked"
                      : "Enable desktop alerts"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={isEnabling}
                  className="px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 disabled:opacity-50 text-white dark:text-zinc-900 text-[11px] font-medium shrink-0 transition-opacity cursor-pointer"
                >
                  {isEnabling
                    ? "Requesting..."
                    : permissionStatus === "denied"
                    ? "How to Allow"
                    : "Enable"}
                </button>
              </div>

              {permissionMessage && (
                <div className="text-[11px] text-amber-900 dark:text-amber-200 bg-white/80 dark:bg-zinc-900/60 border border-amber-200 dark:border-amber-500/20 rounded-lg p-2 leading-relaxed">
                  {permissionMessage}
                </div>
              )}
            </div>
          )}

          <div className="max-h-[360px] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {notifications.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  All caught up
                </div>
                <div className="text-[11px] text-zinc-400">No new notifications right now.</div>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleItemClick(notif)}
                  className={`p-3.5 flex items-start gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 cursor-pointer transition-colors ${
                    !notif.isRead ? "bg-blue-50/40 dark:bg-blue-500/5" : ""
                  }`}
                >
                  {getNotificationIcon(notif.title)}
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4
                        className={`text-xs truncate ${
                          !notif.isRead
                            ? "font-semibold text-zinc-950 dark:text-zinc-50"
                            : "font-medium text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {notif.title}
                      </h4>
                      <span className="text-[10px] text-zinc-400 shrink-0 tabular-nums">
                        {formatTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {notif.message}
                    </p>
                  </div>
                  {!notif.isRead && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0 mt-1.5" />
                  )}
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push("/attendance");
              }}
              className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors inline-flex items-center gap-1"
            >
              <span>View Attendance Log</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
