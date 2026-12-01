# ESS OS — 04 Decisions & Anti-Loophole Fix Log

## Architecture Decision Records (ADRs)

### ADR-001: Canonical `basePath` = `/crmtesting`
- **Decision:** Standardize every frontend fetch, NextAuth redirect, Nginx proxy location, Vercel cron path, and Playwright spec on `/crmtesting` via `src/lib/config.ts` (`BASE_PATH`, `apiUrl()`).
- **Rationale:** Mixed `/crmtesting`, `/ess-crm`, `/ess-os`, and root `/api/...` paths caused silent 404s across E2E tests, cron jobs, and sub-pages.

### ADR-002: Harden SQLite In-Place with Baseline Migrations
- **Decision:** Retain SQLite for single-VPS operational simplicity while enforcing `PRAGMA journal_mode=WAL`, `PRAGMA busy_timeout=5000`, `PRAGMA foreign_keys=ON`, formal `prisma/migrations/0001_init/migration.sql`, unique `(employeeId, dateKey)`, and verified online backups (`scripts/backup.sh` + `PRAGMA integrity_check`).
- **Rationale:** Eliminates `SQLITE_BUSY` write failures, duplicate daily attendance rows, and unsafe `db push --accept-data-loss` mutations.

### ADR-003: Replace Legacy `xlsx` with `exceljs` and Upgrade Next.js to `15.5.29`
- **Decision:** Upgraded `next` / `eslint-config-next` to `15.5.29`, `zod` to `4.6.7`, replaced vulnerable `xlsx@0.18.5` with `exceljs@^4.4.0`, and removed `pnpm-lock.yaml`.
- **Rationale:** Resolves Critical/High CVEs (Next.js middleware bypass / RCE advisories, SheetJS prototype pollution & ReDoS).

### ADR-004: Zero-Trust Private Uploads & AES-256-GCM KYC PII Encryption
- **Decision:** Move all uploads out of `public/` into `prisma/data/uploads/kyc/`, enforce magic-byte verification (JPEG/PNG/WEBP/PDF only), authorize reads by owner/role in `/api/uploads/[...path]`, encrypt Aadhaar/PAN/Bank Account/IFSC via `src/lib/crypto.ts`, and mask PII by default unless Owner explicitly toggles `?unmask=true`.
- **Rationale:** Prevents unauthenticated KYC document exposure, stored XSS via SVG/HTML uploads, and plaintext PII leakage on disk.

### ADR-005: Precision Neutral Enterprise UI & Native `Geist` Typography
- **Decision:** Replaced external Google Fonts `@import` (`Outfit` + `Plus Jakarta Sans` + `JetBrains Mono`) with zero-CLS `next/font/google` (`Geist` + `Geist_Mono`), switched to Light-mode default with pre-hydration zero-FOUC theme script, standardized on pure neutral zinc (`#FAFAFA` / `#09090B`) + Charcoal Ink (`#18181B`) CTAs + restrained Cobalt (`#2563EB`) accents, moved the AI Assistant into the 56px header, and eliminated all `backdrop-blur`, `rounded-3xl`, heavy resting `shadow-xl`/`2xl`, indigo/violet gradients, `Sparkles` icon spam, and UI chrome emojis across all pages.
- **Rationale:** Eliminates generic "AI template" visual noise and floating button overlap while preserving 100% of CRUD, search, filter, pagination, and RBAC functionality.

---

## Anti-Loophole Bug & Root-Cause Ledger
| Date | Symptom / Defect | True Root Cause | Permanent Fix & Guardrail |
| --- | --- | --- | --- |
| 2026-12-01 | Password printed to browser console on login | Debug `console.log` inside `src/app/login/page.tsx` | Removed console log; added `aria-label` password toggle and honest admin-reset notice |
| 2026-12-01 | Stored/DOM XSS in `public/widget.js` & `javascript:` URLs in CRM tables | Raw `innerHTML` concatenation and unvalidated `<a href>` | Replaced `innerHTML` with DOM node construction (`createTextNode`/`createElement`) + `sanitizeExternalUrl()` protocol allowlist |
| 2026-12-01 | Duplicate daily attendance rows & double leave deductions under concurrent clicks | Non-unique attendance date + read-then-write leave approval | Added `@@unique([employeeId, dateKey])` + transactional `updateMany({ where: { id, status: "PENDING" } })` |
| 2026-12-01 | Double punch-out API calls & React StrictMode break state bug | Calling `confirmPunchOutAnyway()` alongside `punchOut()` and side-effects inside `setState` updater | Separated confirmation return flag from execution; moved side effects out of state updaters with rollback on failure |
| 2026-12-01 | Dead `"Attendance AI"` button on `/attendance` | `AttendanceAiAssistant` imported & state toggled, never rendered in JSX | Mounted `<AttendanceAiAssistant isOpen={...} onClose={...} />` in both Team and Personal views |
| 2026-12-01 | Playwright `global.setup.ts` wiped `production.db` with `db push --accept-data-loss` | Hardcoded `file:./production-data/production.db` in test setup | Isolated to `file:./test-e2e.db` + explicit guard refusing `production.db` |
| 2026-12-01 | Fake/mock CRM modules (`Finance`, `Quotes`, `Audit`, `Docs`, `Settings`, `Employee Desk`, `Client Portal`) | Hardcoded arrays and no-op submit handlers | Replaced all with real Prisma DB APIs and full CRUD UIs |
| 2026-12-01 | Infinite spinner on `/attendance/leave` for Owner accounts | `useEffect` only cleared `isLoading` when `employeeId` was truthy | Cleared loading state when authenticated without `employeeId` and rendered link to `/leave-requests` |
| 2026-12-01 | Next.js 15 Client dynamic routes receiving Promise `params` | Legacy `{ params }: { params: { id: string } }` prop typing | Migrated `[id]/page.tsx` client pages (`clients`, `leads`, `projects`, `employees`) to `useParams<{ id: string }>()` |
