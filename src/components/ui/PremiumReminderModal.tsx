import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Coffee,
  LogOut,
  X,
  FolderKanban,
  LogIn,
  Play,
  AlertCircle,
  Bell,
  CheckCircle2,
  XCircle,
  Calendar,
  Utensils,
  Briefcase,
} from "lucide-react";
import { BASE_PATH } from "@/lib/config";

export type ReminderType =
  | "LUNCH"
  | "PUNCH_OUT"
  | "PROJECT_ASSIGNMENT"
  | "PUNCH_IN"
  | "BREAK_START"
  | "BREAK_END"
  | "PUNCH_OUT_REQUEST"
  | "PUNCH_OUT_APPROVED"
  | "PUNCH_OUT_REJECTED"
  | "LEAVE_REQUEST"
  | "LEAVE_APPROVED"
  | "LEAVE_REJECTED"
  | "MASS_LUNCH"
  | "MASS_RESUME"
  | "LEAD_CREATED"
  | "GENERAL";

interface PremiumReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  type?: ReminderType | string;
  title: string;
  message: string;
}

export function PremiumReminderModal({
  isOpen,
  onClose,
  type = "GENERAL",
  title,
  message,
}: PremiumReminderModalProps) {
  const getTheme = () => {
    switch (type) {
      case "PUNCH_IN":
        return {
          iconBox:
            "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400",
          btnLabel: "Acknowledge Punch-In",
          icon: <LogIn className="w-5 h-5" />,
        };
      case "BREAK_START":
      case "LUNCH":
        return {
          iconBox:
            "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-400",
          btnLabel: "Acknowledge Break",
          icon: <Coffee className="w-5 h-5" />,
        };
      case "BREAK_END":
        return {
          iconBox:
            "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20 text-blue-600 dark:text-blue-400",
          btnLabel: "View Activity",
          icon: <Play className="w-5 h-5 ml-0.5" />,
        };
      case "PUNCH_OUT":
        return {
          iconBox:
            "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400",
          btnLabel: "Dismiss",
          icon: <LogOut className="w-5 h-5" />,
        };
      case "PUNCH_OUT_REQUEST":
        return {
          iconBox:
            "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-400",
          btnLabel: "Review Request",
          icon: <AlertCircle className="w-5 h-5" />,
        };
      case "PUNCH_OUT_APPROVED":
      case "LEAVE_APPROVED":
        return {
          iconBox:
            "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400",
          btnLabel: "Done",
          icon: <CheckCircle2 className="w-5 h-5" />,
        };
      case "PUNCH_OUT_REJECTED":
      case "LEAVE_REJECTED":
        return {
          iconBox:
            "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400",
          btnLabel: "Understood",
          icon: <XCircle className="w-5 h-5" />,
        };
      case "LEAVE_REQUEST":
        return {
          iconBox:
            "bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300",
          btnLabel: "Review Leave Request",
          icon: <Calendar className="w-5 h-5" />,
        };
      case "MASS_LUNCH":
        return {
          iconBox:
            "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-400",
          btnLabel: "Acknowledge",
          icon: <Utensils className="w-5 h-5" />,
        };
      case "MASS_RESUME":
        return {
          iconBox:
            "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20 text-blue-600 dark:text-blue-400",
          btnLabel: "Resume Work",
          icon: <Briefcase className="w-5 h-5" />,
        };
      case "PROJECT_ASSIGNMENT":
        return {
          iconBox:
            "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20 text-blue-600 dark:text-blue-400",
          btnLabel: "Open Workspace",
          icon: <FolderKanban className="w-5 h-5" />,
        };
      case "LEAD_CREATED":
        return {
          iconBox:
            "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400",
          btnLabel: "View Pipeline",
          icon: <Bell className="w-5 h-5" />,
        };
      default:
        return {
          iconBox:
            "bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300",
          btnLabel: "Got it",
          icon: <Bell className="w-5 h-5" />,
        };
    }
  };

  const theme = getTheme();

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="absolute inset-0 bg-zinc-950/50"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-md bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-elevated p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${theme.iconBox}`}
                >
                  {theme.icon}
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <img
                      src={`${BASE_PATH}/ess-logo.png`}
                      alt="ESS OS"
                      className="w-3.5 h-3.5 object-contain"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                    <span>ESS OS Alert</span>
                  </div>
                  <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5">
                    {title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close alert"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {message}
            </p>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-medium text-xs transition-colors"
              >
                {theme.btnLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
