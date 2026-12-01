"use client";

import React from "react";
import { 
  LayoutDashboard, 
  Target, 
  FileText, 
  Users, 
  FolderKanban, 
  UserCheck, 
  Clock, 
  IndianRupee, 
  ShieldAlert, 
  Settings, 
  Check, 
  CheckSquare, 
  Square,
  Shield,
  Globe
} from "lucide-react";
import { SUB_ADMIN_MODULES, SubAdminModuleItem } from "@/lib/subAdminModules";

interface SubAdminPermissionSelectorProps {
  selectedPermissions: string[];
  onChange: (permissions: string[]) => void;
}

export function SubAdminPermissionSelector({
  selectedPermissions,
  onChange,
}: SubAdminPermissionSelectorProps) {
  const getModuleIcon = (id: string) => {
    switch (id) {
      case "overview":
        return <LayoutDashboard className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case "leads":
        return <Target className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
      case "quotes":
        return <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case "clients":
        return <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case "client-websites":
        return <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      case "projects":
        return <FolderKanban className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />;
      case "employees":
        return <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case "attendance":
        return <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
      case "attendance-requests":
        return <Clock className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />;
      case "leave-requests":
        return <UserCheck className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />;
      case "finance":
        return <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case "audit":
        return <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case "settings":
        return <Settings className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />;
      default:
        return <Shield className="w-4 h-4 text-blue-600" />;
    }
  };

  const handleToggle = (id: string) => {
    if (selectedPermissions.includes(id)) {
      onChange(selectedPermissions.filter((p) => p !== id));
    } else {
      onChange([...selectedPermissions, id]);
    }
  };

  const handleSelectAll = () => {
    onChange(SUB_ADMIN_MODULES.map((m) => m.id));
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const isAllSelected = selectedPermissions.length === SUB_ADMIN_MODULES.length;

  return (
    <div className="space-y-3 pt-2">
      {/* Header & Quick Action Toggles */}
      <div className="flex items-center justify-between bg-zinc-100/80 dark:bg-[#111113] p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <span>Admin Module Permissions</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 font-mono font-bold border border-blue-200 dark:border-blue-800">
                {selectedPermissions.length} of {SUB_ADMIN_MODULES.length} active
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Select which Admin sidebar sides & tasks this Sub-Admin can manage.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={isAllSelected ? handleClearAll : handleSelectAll}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-blue-500 text-[11px] font-bold text-blue-600 dark:text-blue-400 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            {isAllSelected ? (
              <>
                <Square className="w-3.5 h-3.5" />
                <span>Deselect All</span>
              </>
            ) : (
              <>
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Select All</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Grid of 12 Selectable Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] overflow-y-auto pr-1">
        {SUB_ADMIN_MODULES.map((mod) => {
          const isSelected = selectedPermissions.includes(mod.id);

          return (
            <div
              key={mod.id}
              onClick={() => handleToggle(mod.id)}
              className={`p-3 rounded-xl border transition-all cursor-pointer select-none flex items-start gap-3 relative ${
                isSelected
                  ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-500/50 shadow-xs ring-1 ring-blue-500/20"
                  : "bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50/50 dark:hover:bg-zinc-800/40"
              }`}
            >
              {/* Checkbox Icon */}
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center mt-0.5 shrink-0 transition-colors ${
                  isSelected
                    ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                    : "border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>

              {/* Icon & Label */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <div className="shrink-0">{getModuleIcon(mod.id)}</div>
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                    {mod.title}
                  </h4>
                </div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                  {mod.description}
                </p>
                <span className="inline-block mt-1 font-mono text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700/60">
                  {mod.href}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
