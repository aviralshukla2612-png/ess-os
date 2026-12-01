import React from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "@/app/globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { AppShell } from "@/components/layout/AppShell";
import { PrototypeStoreProvider } from "@/lib/prototypeStore";
import { WorkClockProvider } from "@/lib/workClockContext";
import { CookieConsentBanner } from "@/components/ui/CookieConsentBanner";
import { BASE_PATH } from "@/lib/config";

export const dynamic = "force-dynamic";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata = {
  title: "ESS OS — Business Operations",
  description: "Centralized CRM, Delivery, HR & Finance Operating System for ESS Company",
  icons: {
    icon: `${BASE_PATH}/ess-logo.png`,
    shortcut: `${BASE_PATH}/ess-logo.png`,
    apple: `${BASE_PATH}/ess-logo.png`,
  },
};

const themeInitScript = `
(function() {
  try {
    var mode = localStorage.getItem('ess-theme') || 'light';
    var root = document.documentElement;
    var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href={`${BASE_PATH}/ess-logo.png`} type="image/png" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans bg-background text-foreground antialiased">
        <ToastProvider>
          <NextAuthProvider>
            <PrototypeStoreProvider>
              <WorkClockProvider>
                <AppShell>{children}</AppShell>
                <CookieConsentBanner />
              </WorkClockProvider>
            </PrototypeStoreProvider>
          </NextAuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
