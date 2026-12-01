"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { RoleContext } from "@/lib/auth";
import {
  LayoutDashboard,
  Target,
  Users,
  FolderKanban,
  UserCheck,
  Clock,
  IndianRupee,
  ShieldAlert,
  Settings,
  BookOpen,
  PhoneCall,
  FileText,
  BarChart3,
  MessageSquare,
  FileCheck,
  ShieldCheck,
  Globe,
  X,
  CalendarClock,
  CalendarOff,
} from "lucide-react";

interface Props {
  role: RoleContext;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavItem {
  id?: string;
  title: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
  sectionHeader?: string;
}

function SidebarContent({ role, isMobileOpen = false, onCloseMobile }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const searchStr = searchParams.toString() ? `?${searchParams.toString()}` : "";

  const getNavItems = (): NavItem[] => {
    const ownerItems: NavItem[] = [
      // Core Daily Ops
      { id: "overview", title: "Overview", href: "/owner", icon: <LayoutDashboard className="w-4 h-4" />, sectionHeader: "Core" },
      { id: "leads", title: "Sales & Leads", href: "/leads", icon: <Target className="w-4 h-4" /> },
      { id: "clients", title: "Clients", href: "/clients", icon: <Users className="w-4 h-4" /> },
      { id: "projects", title: "Projects", href: "/projects", icon: <FolderKanban className="w-4 h-4" /> },
      { id: "daily-updates", title: "Daily Updates", href: "/daily-updates", icon: <MessageSquare className="w-4 h-4" /> },

      // Commercial
      { id: "quotes", title: "Proposals & Quotes", href: "/quotes", icon: <FileText className="w-4 h-4" />, sectionHeader: "Commercial" },
      { id: "finance", title: "Finance", href: "/finance", icon: <IndianRupee className="w-4 h-4" /> },
      { id: "client-websites", title: "Client Websites", href: "/client-websites", icon: <Globe className="w-4 h-4" /> },

      // Workforce & HR
      { id: "employees", title: "Team", href: "/employees", icon: <UserCheck className="w-4 h-4" />, sectionHeader: "Workforce" },
      { id: "attendance", title: "Attendance", href: "/attendance", icon: <Clock className="w-4 h-4" /> },
      { id: "attendance-requests", title: "Punch Out Requests", href: "/attendance-requests", icon: <CalendarClock className="w-4 h-4" /> },
      { id: "leave-requests", title: "Leave Applications", href: "/leave-requests", icon: <CalendarOff className="w-4 h-4" /> },
      { id: "kyc", title: "Employee KYC", href: "/admin/kyc", icon: <FileCheck className="w-4 h-4" /> },

      // Insights & Docs
      { id: "attendance-assistant", title: "Attendance Insights", href: "/attendance-assistant", icon: <BarChart3 className="w-4 h-4" />, sectionHeader: "Insights" },
      { id: "docs", title: "Living Docs", href: "/docs", icon: <BookOpen className="w-4 h-4" /> },

      // System
      { id: "audit", title: "Audit Log", href: "/audit", icon: <ShieldAlert className="w-4 h-4" />, sectionHeader: "System" },
      { id: "settings", title: "Settings", href: "/settings", icon: <Settings className="w-4 h-4" /> },
    ];

    switch (role) {
      case "OWNER":
        return ownerItems;

      case "SUB_ADMIN": {
        const userPerms = (session?.user?.permissions as string[]) || [];

        const delegatedAdminPerms: NavItem[] = [
          { id: "overview", title: "Overview", href: "/owner", icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: "leads", title: "Sales & Leads", href: "/leads", icon: <Target className="w-4 h-4" /> },
          { id: "client-websites", title: "Client Websites", href: "/client-websites", icon: <Globe className="w-4 h-4" /> },
          { id: "quotes", title: "Proposals & Quotes", href: "/quotes", icon: <FileText className="w-4 h-4" /> },
          { id: "clients", title: "Clients", href: "/clients", icon: <Users className="w-4 h-4" /> },
          { id: "projects", title: "Projects", href: "/projects", icon: <FolderKanban className="w-4 h-4" /> },
          { id: "daily-updates", title: "Daily Updates", href: "/daily-updates", icon: <MessageSquare className="w-4 h-4" /> },
          { id: "employees", title: "Team", href: "/employees", icon: <UserCheck className="w-4 h-4" /> },
          { id: "attendance", title: "Team Attendance", href: "/attendance?view=team", icon: <Clock className="w-4 h-4" /> },
          { id: "attendance-assistant", title: "Attendance Insights", href: "/attendance-assistant", icon: <BarChart3 className="w-4 h-4" /> },
          { id: "attendance-requests", title: "Punch Out Requests", href: "/attendance-requests", icon: <CalendarClock className="w-4 h-4" /> },
          { id: "leave-requests", title: "Leave Approvals", href: "/leave-requests", icon: <CalendarOff className="w-4 h-4" /> },
          { id: "finance", title: "Finance", href: "/finance", icon: <IndianRupee className="w-4 h-4" /> },
          { id: "audit", title: "Audit Log", href: "/audit", icon: <ShieldAlert className="w-4 h-4" /> },
        ];

        const grantedAdminItems = delegatedAdminPerms.filter(
          (item) => item.id && userPerms.includes(item.id)
        );

        const adminSection: NavItem[] = grantedAdminItems.map((item, idx) => ({
          ...item,
          sectionHeader: idx === 0 ? "Delegated Admin" : undefined,
        }));

        const personalItems: NavItem[] = [
          {
            title: "My Desk",
            href: "/employee",
            icon: <LayoutDashboard className="w-4 h-4" />,
            sectionHeader: grantedAdminItems.length > 0 ? "Workspace" : undefined,
          },
          { title: "My Projects", href: "/projects", icon: <FolderKanban className="w-4 h-4" /> },
          { title: "Daily Updates", href: "/daily-updates", icon: <MessageSquare className="w-4 h-4" /> },
          { title: "Living Docs", href: "/docs", icon: <BookOpen className="w-4 h-4" /> },
          { title: "My Attendance", href: "/attendance?view=personal", icon: <Clock className="w-4 h-4" /> },
          { title: "Leave Applications", href: "/attendance/leave", icon: <CalendarOff className="w-4 h-4" /> },
          { title: "My KYC", href: "/kyc", icon: <ShieldCheck className="w-4 h-4" /> },
          { title: "Settings", href: "/settings", icon: <Settings className="w-4 h-4" /> },
        ];

        return [...adminSection, ...personalItems];
      }

      case "SALES":
        return [
          { title: "Sales Overview", href: "/sales", icon: <LayoutDashboard className="w-4 h-4" />, sectionHeader: "Sales" },
          { title: "Lead Pipeline", href: "/leads", icon: <Target className="w-4 h-4" /> },
          { title: "Follow-ups", href: "/sales/followups", icon: <PhoneCall className="w-4 h-4" /> },
          { title: "Proposals & Quotes", href: "/quotes", icon: <FileText className="w-4 h-4" /> },
          { title: "Clients", href: "/clients", icon: <Users className="w-4 h-4" /> },
          { title: "Client Websites", href: "/client-websites", icon: <Globe className="w-4 h-4" /> },
          { title: "Daily Updates", href: "/daily-updates", icon: <MessageSquare className="w-4 h-4" />, sectionHeader: "Workspace" },
          { title: "My Attendance", href: "/attendance", icon: <Clock className="w-4 h-4" /> },
          { title: "Attendance Insights", href: "/attendance-assistant", icon: <BarChart3 className="w-4 h-4" /> },
          { title: "Leave Applications", href: "/attendance/leave", icon: <CalendarOff className="w-4 h-4" /> },
          { title: "My KYC", href: "/kyc", icon: <ShieldCheck className="w-4 h-4" /> },
          { title: "Settings", href: "/settings", icon: <Settings className="w-4 h-4" /> },
        ];

      case "EMPLOYEE":
        return [
          { title: "My Desk", href: "/employee", icon: <LayoutDashboard className="w-4 h-4" />, sectionHeader: "Workspace" },
          { title: "My Projects", href: "/projects", icon: <FolderKanban className="w-4 h-4" /> },
          { title: "Daily Updates", href: "/daily-updates", icon: <MessageSquare className="w-4 h-4" /> },
          { title: "Living Docs", href: "/docs", icon: <BookOpen className="w-4 h-4" /> },
          { title: "My Attendance", href: "/attendance", icon: <Clock className="w-4 h-4" />, sectionHeader: "Attendance & HR" },
          { title: "Leave Applications", href: "/attendance/leave", icon: <CalendarOff className="w-4 h-4" /> },
          { title: "My KYC", href: "/kyc", icon: <ShieldCheck className="w-4 h-4" /> },
          { title: "Settings", href: "/settings", icon: <Settings className="w-4 h-4" />, sectionHeader: "System" },
        ];

      case "CLIENT":
        return [
          { title: "Account Settings", href: "/settings", icon: <Settings className="w-4 h-4" /> },
        ];

      default:
        return [];
    }
  };

  const navItems = getNavItems();

  const activeItem = navItems.reduce((best, item) => {
    const [itemPath, itemQuery] = item.href.split("?");
    const isPathMatch =
      pathname === itemPath ||
      (itemPath !== "/" && itemPath !== "/owner" && pathname.startsWith(itemPath + "/"));

    if (isPathMatch) {
      if (itemQuery) {
        if (searchStr.includes(itemQuery)) return item;
      } else if (!best) {
        return item;
      }
    }
    return best;
  }, null as NavItem | null);

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-zinc-950/50 z-40 md:hidden"
        />
      )}

      <aside
        className={`w-60 bg-white dark:bg-[#111113] border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-between px-3 py-3 select-none shrink-0 h-full overflow-y-auto ${
          isMobileOpen
            ? "fixed inset-y-0 left-0 shadow-elevated z-50 flex md:hidden"
            : "hidden md:flex z-30"
        }`}
      >
        <div>
          {isMobileOpen && (
            <div className="px-2 pb-3 mb-2 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 md:hidden">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Navigation
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <nav className="space-y-0.5">
            {navItems.map((item, index) => {
              const isActive = activeItem?.href === item.href;

              return (
                <React.Fragment key={item.href + index}>
                  {item.sectionHeader && (
                    <div className={`${index === 0 ? "pt-1" : "pt-4"} pb-1 px-2.5`}>
                      <div className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                        {item.sectionHeader}
                      </div>
                    </div>
                  )}
                  <Link
                    href={item.href}
                    onClick={() => {
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors relative ${
                      isActive
                        ? "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-950 dark:text-zinc-50 font-medium"
                        : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100 font-normal"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          isActive
                            ? "text-zinc-900 dark:text-zinc-50 shrink-0"
                            : "text-zinc-400 dark:text-zinc-500 shrink-0"
                        }
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.title}</span>
                    </div>
                    {item.badge && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* Quiet 1-Line Legal Footer */}
        <div className="mt-6 pt-3 px-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
          <span>ESS OS</span>
          <div className="flex items-center gap-2">
            <Link href="/privacy" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors">
              Privacy
            </Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors">
              Terms
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}

export function Sidebar(props: Props) {
  return (
    <Suspense fallback={null}>
      <SidebarContent {...props} />
    </Suspense>
  );
}
