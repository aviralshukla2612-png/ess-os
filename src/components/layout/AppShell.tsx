"use client";

import React, { useState, useEffect } from "react";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { GlobalSearchModal } from "@/components/layout/GlobalSearchModal";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { TopLoadingBar } from "@/components/ui/TopLoadingBar";
import { RoleContext } from "@/lib/auth";
import { TimeReminders } from "@/components/ui/TimeReminders";
import { NotificationListener } from "@/components/ui/NotificationListener";
import { KycReminderPopup } from "@/components/ui/KycReminderPopup";
import { AttendanceAiAssistant } from "@/components/attendance/AttendanceAiAssistant";
import { BASE_PATH } from "@/lib/config";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Company Owner",
  SUB_ADMIN: "Operations Admin",
  SALES: "Sales Executive",
  EMPLOYEE: "Team Member",
  CLIENT: "Client Portal",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Render full-viewport standalone views without internal CRM chrome
  const isStandalone =
    pathname === "/login" ||
    pathname.startsWith("/portal") ||
    pathname === "/privacy" ||
    pathname === "/terms";

  if (isStandalone) {
    return <main className="min-h-screen bg-background text-foreground">{children}</main>;
  }

  const currentRole = (session?.user?.role || "EMPLOYEE") as RoleContext;
  const isPrivileged = currentRole === "OWNER" || currentRole === "SUB_ADMIN";

  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 h-screen overflow-hidden flex flex-col font-sans relative">
      <TimeReminders />
      <NotificationListener />
      <KycReminderPopup />
      <TopLoadingBar />

      {/* Standard 56px Top Header */}
      <Header
        currentUser={{
          email: session?.user?.email || "",
          name: session?.user?.name || "User",
          role: currentRole,
          designation: ROLE_LABELS[currentRole] || "Team Member",
          employeeId: session?.user?.employeeId || undefined,
          icon: null,
        }}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenAiAssistant={isPrivileged ? () => setIsAiAssistantOpen((prev) => !prev) : undefined}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        onLogout={() => signOut({ callbackUrl: `${BASE_PATH}/login` })}
      />

      {/* Global Search Modal */}
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />

      {/* Mobile Sidebar */}
      {isMobileMenuOpen && (
        <Sidebar
          role={currentRole}
          isMobileOpen={true}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Body Layout: Desktop Fixed Sidebar + Main Scrollable Workspace */}
      <div className="flex flex-1 overflow-hidden relative w-full">
        <Sidebar
          role={currentRole}
          isMobileOpen={false}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 max-w-[1400px] mx-auto w-full pb-10">
          {children}
        </main>
      </div>

      {/* CRM AI Assistant Drawer (Triggered cleanly from Header for Owner & Sub-Admin) */}
      {isPrivileged && (
        <AttendanceAiAssistant
          isOpen={isAiAssistantOpen}
          onClose={() => setIsAiAssistantOpen(false)}
        />
      )}
    </div>
  );
}
