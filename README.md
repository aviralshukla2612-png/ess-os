# ESS OS — End-to-End Business CRM, HR, Attendance & Finance OS

Emperor Smart Solutions' internal operations platform built with **Next.js 15 (App Router)**, **TypeScript**, **Prisma ORM + Hardened SQLite (WAL)**, and **NextAuth v4**.

Canonical base path: **`/crmtesting`**

---

## Core Modules
- **Owner Command Center (`/crmtesting/owner`):** Clickable KPI metrics, real-time team status, urgent action queue, CSV executive brief, and Owner AI Assistant.
- **Sales & Lead Pipeline (`/crmtesting/sales`, `/crmtesting/leads`, `/crmtesting/sales/followups`):** Multi-stage Kanban board, lead notes, scheduled follow-ups, and transactional Lead→Client conversion.
- **Quotations (`/crmtesting/quotes`):** Real-DB proposal builder with itemized GST totals and server-generated PDF downloads.
- **Clients & Client Portal (`/crmtesting/clients`, `/crmtesting/client-websites`, `/crmtesting/portal/[token]`):** Client 360° profiles, invoices, notes, website/hosting renewal tracking, and expiring CSPRNG token-gated Client Portals.
- **Project Workspaces & Living Docs (`/crmtesting/projects`, `/crmtesting/daily-updates`, `/crmtesting/docs`):** 5-stage Kanban, synchronized task progress, team allocation with immutable removal logs, daily reports, and versioned technical documentation.
- **Finance Operations (`/crmtesting/finance`):** Real-DB invoice register, payment milestones, and collection tracking.
- **HR, Attendance, Leave & Encrypted KYC (`/crmtesting/employees`, `/crmtesting/attendance`, `/crmtesting/leave-requests`, `/crmtesting/attendance-requests`, `/crmtesting/kyc`, `/crmtesting/admin/kyc`):** Desktop/geofenced work clock, break tracking, early punch-out approvals, atomic leave balances, Attendance AI + multi-page PDF reports, and AES-256-GCM encrypted employee KYC verification.
- **Governance & Compliance (`/crmtesting/audit`, `/crmtesting/settings`, `/crmtesting/privacy`, `/crmtesting/terms`):** Immutable audit trail, DB-persisted tenant settings, first-visit cookie consent banner, and DPDP privacy disclosures.

---

## Quick Start (Local Development)

### 1. Configure Environment Variables
Copy `.env.example` to `.env` and populate strong secrets:
```bash
cp .env.example .env
```
Required variables:
- `DATABASE_URL` (e.g. `file:./dev.db` locally; `file:/app/prisma/data/production.db` in Docker)
- `NEXTAUTH_URL` (e.g. `http://127.0.0.1:3040/crmtesting`)
- `NEXTAUTH_SECRET` (minimum 32-char CSPRNG secret)
- `CRON_SECRET` (minimum 32-char CSPRNG secret for `/crmtesting/api/cron/auto-punch-out`)
- `KYC_ENCRYPTION_KEY` (64-hex-char 32-byte key for AES-256-GCM KYC PII encryption)

### 2. Install, Migrate & Seed (Dev Only)
```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed.ts
```

### 3. Run Locally
```bash
npm run dev
# App runs at http://localhost:3040/crmtesting
```

---

## Production Deployment (Docker)
```bash
# 1. Take verified backup before upgrading
./scripts/backup.sh

# 2. Build & start container
docker compose up -d --build

# 3. Apply pending migrations safely inside container
docker exec ess-os-app npx prisma migrate deploy
```

Health endpoint: `GET /crmtesting/api/health`

---

## Verification & Testing
```bash
npm audit --omit=dev
npx prisma validate
npx tsc --noEmit
npm run lint
npm run build

# Red-Team security suite (requires server running on :3040)
npx tsx tests/security/red-team.spec.ts

# Playwright E2E suite (uses isolated test-e2e.db)
npx playwright test
```

## Documentation Map
- [AGENTS.md](./AGENTS.md) — Engineering protocol & local boundaries
- [docs/00-MEMORY-MAP.md](./docs/00-MEMORY-MAP.md) — Master module, route, API, and DB index
- [docs/01-SCOPE-AND-SOP.md](./docs/01-SCOPE-AND-SOP.md) — Scope, RBAC boundaries, release criteria
- [docs/02-ARCHITECTURE-AND-DATA.md](./docs/02-ARCHITECTURE-AND-DATA.md) — Architecture, concurrency & security model
- [docs/03-DESIGN-AND-GEOMETRY.md](./docs/03-DESIGN-AND-GEOMETRY.md) — UI/IA & privacy/consent standards
- [docs/04-DECISIONS-AND-FIX-LOG.md](./docs/04-DECISIONS-AND-FIX-LOG.md) — ADRs & root-cause bug ledger
- [docs/audits/](./docs/audits/) — Security, Database & Production Readiness audit reports
