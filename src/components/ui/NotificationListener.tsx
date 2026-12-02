"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { requestForToken, onMessageListener } from "@/lib/firebase";
import { apiUrl, BASE_PATH } from "@/lib/config";
import { motion, AnimatePresence } from "framer-motion";
import {
  Coffee,
  Play,
  LogIn,
  LogOut,
  Clock,
  Calendar,
  Utensils,
  X,
  ExternalLink,
  Bell,
} from "lucide-react";

function playNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Autoplay policies may block audio before interaction
  }
}

function showDesktopAlert(title: string, message: string, linkUrl?: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const iconUrl = `${window.location.origin}${BASE_PATH}/ess-logo.png`;
  const resolvedLink = linkUrl
    ? linkUrl.startsWith(BASE_PATH)
      ? linkUrl
      : `${BASE_PATH}${linkUrl.startsWith("/") ? "" : "/"}${linkUrl}`
    : `${BASE_PATH}/attendance`;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready
      .then((registration) => {
        registration.showNotification(title, {
          body: message,
          icon: iconUrl,
          badge: iconUrl,
          tag: `ess-alert-${Date.now()}`,
          data: { url: resolvedLink },
        } as NotificationOptions);
      })
      .catch(() => fallbackWindowNotification());
  } else {
    fallbackWindowNotification();
  }

  function fallbackWindowNotification() {
    try {
      const notif = new Notification(title, {
        body: message,
        icon: iconUrl,
        badge: iconUrl,
        tag: `ess-alert-${Date.now()}`,
      });
      notif.onclick = () => {
        window.focus();
        window.location.href = resolvedLink;
      };
    } catch {
      // ignore
    }
  }
}

function getActionLabel(linkUrl?: string): string {
  if (!linkUrl) return "View Details";
  if (linkUrl.includes("leave")) return "View Leave Request";
  if (linkUrl.includes("kyc")) return "Review KYC";
  if (linkUrl.includes("lead")) return "View Lead";
  if (linkUrl.includes("project")) return "View Project";
  if (linkUrl.includes("finance") || linkUrl.includes("invoice")) return "View Finance";
  if (linkUrl.includes("attendance")) return "View Attendance";
  return "Open Notification";
}

interface LiveToastNotification {
  id: string;
  title: string;
  message: string;
  linkUrl?: string;
  type?: string;
}

export function NotificationListener() {
  const { data: session } = useSession();
  const router = useRouter();

  const [liveToast, setLiveToast] = useState<LiveToastNotification | null>(null);
  const toastQueueRef = useRef<LiveToastNotification[]>([]);
  const registeredTokenRef = useRef<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isInitialMountRef = useRef<boolean>(true);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNextInQueue = useCallback(() => {
    const next = toastQueueRef.current.shift();
    if (!next) {
      setLiveToast(null);
      return;
    }
    playNotificationChime();
    showDesktopAlert(next.title, next.message, next.linkUrl);
    setLiveToast(next);
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = setTimeout(() => {
      showNextInQueue();
    }, 6500);
  }, []);

  const triggerLiveAlert = useCallback(
    (notif: LiveToastNotification) => {
      toastQueueRef.current.push(notif);
      setLiveToast((current) => {
        if (!current) {
          const head = toastQueueRef.current.shift()!;
          playNotificationChime();
          showDesktopAlert(head.title, head.message, head.linkUrl);
          if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
          dismissTimerRef.current = setTimeout(() => {
            showNextInQueue();
          }, 6500);
          return head;
        }
        return current;
      });
    },
    [showNextInQueue]
  );

  // Register FCM token ONLY if Notification permission was already explicitly granted
  useEffect(() => {
    if (!session?.user?.id) return;

    let unsubscribe: (() => void) | undefined;

    const setupGrantedFCM = async () => {
      if (
        typeof window === "undefined" ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        return;
      }

      try {
        const token = await requestForToken();
        if (token && token !== registeredTokenRef.current) {
          registeredTokenRef.current = token;
          try {
            localStorage.setItem("ess_fcm_token", token);
          } catch {
            // ignore storage errors
          }
          await fetch(apiUrl("/api/users/fcm-token"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
          });
        }
      } catch (err) {
        console.debug("FCM setup skipped:", err);
      }

      unsubscribe = onMessageListener((payload: any) => {
        if (payload?.notification || payload?.data) {
          const title = payload.notification?.title || payload.data?.title || "ESS OS Notification";
          const message = payload.notification?.body || payload.data?.message || "";
          const linkUrl = payload.data?.linkUrl || "/attendance";
          const type = payload.data?.type || "";
          const id = payload.messageId || Date.now().toString();

          if (!seenIdsRef.current.has(id)) {
            seenIdsRef.current.add(id);
            triggerLiveAlert({ id, title, message, linkUrl, type });
          }
        }
      });
    };

    setupGrantedFCM();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [session?.user?.id, triggerLiveAlert]);

  // Poll unread notifications every 30s (pauses when tab is hidden, syncs on focus)
  useEffect(() => {
    if (!session?.user?.id) return;

    const checkNotifications = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(apiUrl("/api/notifications/unread"));
        if (!res.ok) return;
        const json = await res.json();

        if (json.success && Array.isArray(json.data)) {
          const unreadList = json.data as Array<{
            id: string;
            title: string;
            message: string;
            linkUrl?: string;
            urgency?: string;
          }>;

          if (isInitialMountRef.current) {
            unreadList.forEach((n) => seenIdsRef.current.add(n.id));
            isInitialMountRef.current = false;
            return;
          }

          const brandNew = unreadList.filter((n) => !seenIdsRef.current.has(n.id));
          if (brandNew.length > 0) {
            brandNew.forEach((n) => {
              seenIdsRef.current.add(n.id);
              triggerLiveAlert({
                id: n.id,
                title: n.title,
                message: n.message,
                linkUrl: n.linkUrl,
                type: n.urgency || "INFO",
              });
            });
          }
        }
      } catch {
        // ignore transient network errors
      }
    };

    checkNotifications();
    const interval = setInterval(checkNotifications, 30_000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkNotifications();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [session?.user?.id, triggerLiveAlert]);

  const dismissToast = async (markRead = true) => {
    if (!liveToast) return;
    const target = liveToast;
    setLiveToast(null);

    if (markRead) {
      try {
        await fetch(apiUrl("/api/notifications/mark-read"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationIds: [target.id] }),
        });
      } catch {
        // ignore
      }
    }
  };

  const handleToastClick = async () => {
    if (!liveToast) return;
    const linkUrl = liveToast.linkUrl;
    await dismissToast(true);

    if (linkUrl) {
      const cleanPath = linkUrl.startsWith(BASE_PATH)
        ? linkUrl.slice(BASE_PATH.length) || "/attendance"
        : linkUrl;
      router.push(cleanPath);
    }
  };

  const getThemeAndIcon = (notif: LiveToastNotification) => {
    const text = (notif.title + " " + notif.message).toLowerCase();

    if (text.includes("break start") || text.includes("coffee")) {
      return {
        icon: <Coffee className="w-5 h-5 text-amber-400" />,
        badgeBg: "bg-amber-500/20 border-amber-500/40 text-amber-300",
        barColor: "bg-amber-500",
        label: "Break Started",
      };
    }
    if (text.includes("lunch")) {
      return {
        icon: <Utensils className="w-5 h-5 text-orange-400" />,
        badgeBg: "bg-orange-500/20 border-orange-500/40 text-orange-300",
        barColor: "bg-orange-500",
        label: "Lunch Break",
      };
    }
    if (text.includes("work resumed") || text.includes("break end")) {
      return {
        icon: <Play className="w-5 h-5 text-emerald-400" />,
        badgeBg: "bg-emerald-500/20 border-emerald-500/40 text-emerald-300",
        barColor: "bg-emerald-500",
        label: "Work Resumed",
      };
    }
    if (text.includes("punch-in") || text.includes("punched in")) {
      return {
        icon: <LogIn className="w-5 h-5 text-emerald-400" />,
        badgeBg: "bg-emerald-500/20 border-emerald-500/40 text-emerald-300",
        barColor: "bg-emerald-500",
        label: "Punch In",
      };
    }
    if (text.includes("punch-out request")) {
      return {
        icon: <Clock className="w-5 h-5 text-zinc-400" />,
        badgeBg: "bg-zinc-500/20 border-zinc-500/40 text-zinc-300",
        barColor: "bg-zinc-500",
        label: "Early Punch-Out Request",
      };
    }
    if (text.includes("punch-out")) {
      return {
        icon: <LogOut className="w-5 h-5 text-rose-400" />,
        badgeBg: "bg-rose-500/20 border-rose-500/40 text-rose-300",
        barColor: "bg-rose-500",
        label: "Punch Out",
      };
    }
    if (text.includes("leave")) {
      return {
        icon: <Calendar className="w-5 h-5 text-sky-400" />,
        badgeBg: "bg-sky-500/20 border-sky-500/40 text-sky-300",
        barColor: "bg-sky-500",
        label: "Leave Application",
      };
    }
    if (text.includes("lead")) {
      return {
        icon: <Bell className="w-5 h-5 text-blue-400" />,
        badgeBg: "bg-blue-500/20 border-blue-500/40 text-blue-300",
        barColor: "bg-blue-500",
        label: "New Lead",
      };
    }

    return {
      icon: <Bell className="w-5 h-5 text-blue-400" />,
      badgeBg: "bg-blue-500/20 border-blue-500/40 text-blue-300",
      barColor: "bg-blue-500",
      label: "Activity Alert",
    };
  };

  return (
    <AnimatePresence>
      {liveToast && (
        <motion.div
          initial={{ opacity: 0, y: -25, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed top-5 right-4 z-[9999] max-w-sm w-[calc(100vw-2rem)] sm:w-96 pointer-events-auto"
        >
          {(() => {
            const { icon, badgeBg, barColor, label } = getThemeAndIcon(liveToast);
            return (
              <div className="relative overflow-hidden rounded-lg bg-zinc-900/95 dark:bg-zinc-950/95 border border-zinc-700/80 shadow-zinc-950/40 text-zinc-100 p-4 space-y-3">
                <div className={`absolute top-0 left-0 right-0 h-1 ${barColor}`} />

                <div className="flex items-start justify-between gap-2.5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-zinc-800/80 border border-zinc-700/60 shrink-0">
                      {icon}
                    </div>
                    <div>
                      <span
                        className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded-full border ${badgeBg}`}
                      >
                        {label}
                      </span>
                      <h4 className="text-xs font-bold text-white tracking-tight mt-1 line-clamp-1">
                        {liveToast.title}
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => dismissToast(true)}
                    aria-label="Dismiss notification"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                    title="Dismiss"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed font-normal">
                  {liveToast.message}
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80 text-[11px]">
                  <span className="text-zinc-400 font-mono text-[10px]">Just now</span>
                  <button
                    type="button"
                    onClick={handleToastClick}
                    className="inline-flex items-center gap-1 font-bold text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    <span>{getActionLabel(liveToast.linkUrl)}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
