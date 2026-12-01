# ESS OS — 03 Design, Information Architecture & Trust Standards

## 1. Visual System: Precision Neutral (Linear / Attio / Vercel Standard)
- **Typography (`next/font/google`, zero-CLS, zero `@import`):**
  - **Primary UI & Headings:** `Geist` (`--font-geist-sans`, OpenType `cv02`/`cv03`/`cv04`/`cv11`, weights `400/500/600/700`).
  - **Monospace (IDs, Shortcuts & Timers Only):** `Geist Mono` (`--font-geist-mono`) strictly for record codes (`INV-2026-002`, `EMP-001`, `PRJ-`), `⌘K`, and live stopwatches. Never apply `font-mono` to INR currency totals or section headings—use proportional `Geist` with `tabular-nums`.
- **Default Theme:** **Light Mode** default on first visit (zero-FOUC pre-hydration script in `src/app/layout.tsx` honoring `ess-theme` in `localStorage`, with Light / Dark / System selectable via `ThemeToggle`).
- **Surface & Border Ladder:**
  - **Light:** Canvas `#FAFAFA`, Surface `#FFFFFF`, Subtle `#F4F4F5`, Hairline Border `#E4E4E7`, Primary Text `#09090B`, Secondary `#52525B`, Muted `#71717A`.
  - **Dark:** Canvas `#09090B`, Surface `#111113`, Subtle `#18181B`, Hairline Border `#27272A`, Primary Text `#FAFAFA`, Secondary `#A1A1AA`.
- **Primary & Semantic Palette:**
  - **Primary Action:** High-contrast Charcoal Ink (`#18181B` in light / `#FAFAFA` in dark).
  - **Interactive Accent:** Restrained Cobalt Blue (`#2563EB` / `#3B82F6`) for links, focus rings, and interactive highlights.
  - **Semantic Status:** Quiet dot + `1px` tinted pill — Emerald (Active/Paid/Approved), Amber (Pending/Due Soon), Red (Overdue/Blocked/Destructive).
- **Shape & Elevation Discipline:**
  - Standard `8px` (`rounded-lg`) cards/inputs/buttons and `12px` (`rounded-xl`) modals/drawers.
  - Flat `1px` borders on resting cards (zero `backdrop-blur`, zero `shadow-xl`/`shadow-2xl`, zero radial gradient blobs, zero decorative `Sparkles`, zero raw UI emojis).
  - Shared primitives exported from `src/components/ui/primitives.tsx` (`Card`, `Button`, `Badge`, `cn`).

## 2. Shell & Sidebar Information Architecture (Role-Adaptive)
- **Header (`h-14` / `56px`):** Solid surface with `1px` bottom border, clean `ESS OS` wordmark, `Search... ⌘K`, quiet `Assistant` drawer trigger (replacing the legacy floating violet bubble), compact Work Clock, Notifications, Theme Toggle, and Profile Menu.
- **Sidebar (`w-60` / `240px`):** Quiet 4-zone frequency hierarchy (`Core`, `Commercial`, `Workforce`, `Insights`, `System`) with a minimal 1-line `Privacy · Terms` footer (no promo card).
  1. **Core:** Overview (`/owner`), Sales & Leads (`/leads`), Clients (`/clients`), Projects (`/projects`), Daily Updates (`/daily-updates`).
  2. **Commercial:** Proposals & Quotes (`/quotes`), Finance (`/finance`), Client Websites (`/client-websites`).
  3. **Workforce:** Team (`/employees`), Attendance (`/attendance`), Punch Out Requests (`/attendance-requests`), Leave Applications (`/leave-requests`), Employee KYC (`/admin/kyc`).
  4. **Insights:** Attendance Insights (`/attendance-assistant`), Living Docs (`/docs`).
  5. **System:** Audit Log (`/audit`), Settings (`/settings`).

## 3. Command-Center Dashboard & CRUD Discipline
- **Clickable KPIs:** Owner Command Center (`/owner`) shows a flat 5-card KPI strip (`Active Pipeline`, `Pending Collections`, `Overdue Payments`, `Active Projects`, `Team Present`) linked directly to their destination modules, followed by a 2-column desktop split (`Needs Attention` + `Team Presence`) and `Executive Brief`.
- **Screen Container Sizing:** Dedicated pages for directories & 360° detail tabs; `BottomSheet` slide-overs for create/edit forms; `ConfirmModal` for every destructive or bulk workforce mutation (zero native `window.confirm` or `window.alert`).
- **Four Mandatory UI States:** Every data module implements Loading skeletons, Empty (with CTA), Error (with Retry), and Populated states plus submit-lock buttons.

## 4. Privacy, Cookie Consent & Device Permissions Standard
- **First-Visit Cookie Consent (`src/components/ui/CookieConsentBanner.tsx`):** Non-blocking banner offering equal-prominence `Accept All`, `Essential Only`, and `Preferences` with granular toggles persisted under `ess_cookie_consent_v1`.
- **Legal Transparency:** Public `/crmtesting/privacy` and `/crmtesting/terms` pages linked from the login screen, sidebar footer, client portal, and cookie banner.
- **Just-in-Time Browser Permissions:** Push notifications, Geolocation, and KYC Camera permissions are triggered strictly on explicit user clicks with graceful fallbacks.
