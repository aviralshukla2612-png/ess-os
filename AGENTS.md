# ESS OS — Repository Agent & Engineering Guide

## Project Overview
`ess-os` is Emperor Smart Solutions' internal End-to-End CRM, HR, Attendance, KYC, Client Portal, Quotes, Living Docs, and Finance Operations System.

- **Framework:** Next.js `15.5.29` (App Router, `output: "standalone"`)
- **Language:** TypeScript (strict), React `18`, Tailwind CSS `v4`
- **Database:** SQLite hardened in-place (`WAL` journal mode, `busy_timeout=5000`, `foreign_keys=ON`) via Prisma `5.22.0`
- **Auth & Sessions:** NextAuth v4 (`JWT` strategy with DB `tokenVersion` + `isActive` instant revocation, bcrypt cost 12, `HttpOnly`/`SameSite=Lax`)
- **Canonical Base Path:** `/crmtesting` (single source of truth in `src/lib/config.ts` → `BASE_PATH` & `apiUrl()`)

## Exact Commands
```bash
# Dependencies
npm ci

# Database (isolated local/test SQLite)
DATABASE_URL="file:./dev.db" npx prisma validate
DATABASE_URL="file:./dev.db" npx prisma generate
DATABASE_URL="file:./dev.db" npx prisma migrate deploy
DATABASE_URL="file:./dev.db" npx tsx prisma/seed.ts

# Quality Gates
npx tsc --noEmit
npm run lint
npm run build

# Security & E2E Tests (against running server on http://127.0.0.1:3040)
npx tsx tests/security/red-team.spec.ts
npx playwright test

# Backups (Production SQLite)
./scripts/backup.sh        # Linux / VPS
.\scripts\backup.ps1       # Windows
```

## Non-Negotiable Local Boundaries
1. **Single-Source Base Path:** Never hardcode `/ess-crm`, `/ess-os`, or bare `/api/...` in client fetches. Always use `apiUrl("/api/...")` from `src/lib/config.ts` and Next.js `<Link href="/...">`.
2. **Default-Deny Auth & RBAC:** Every `/api/**` handler (except `/api/health`, `/api/auth/[...nextauth]`, and token-validated public routes) MUST enforce `requireAuth()` / `requireRole()` and resource/ownership checks in the DB query layer. Never leak `passwordHash` or raw PII.
3. **Private Uploads Only:** Never save user uploads under `public/uploads/`. Store under `prisma/data/uploads/kyc/` and stream only via authenticated + authorized `/api/uploads/[...path]` with magic-byte validation and `X-Content-Type-Options: nosniff`.
4. **KYC Encryption at Rest:** Encrypt `aadharNumber`, `panNumber`, `accountNumber`, and `ifscCode` via `src/lib/crypto.ts` (AES-256-GCM using `KYC_ENCRYPTION_KEY`) and return masked values by default unless Owner passes `?unmask=true`.
5. **Production Seed & E2E Safety:** Never run `prisma/seed.ts` or Playwright `global.setup.ts` against `production.db`. Both refuse to mutate production data without explicit opt-in flags.
6. **Memory Map Maintenance:** Read `docs/00-MEMORY-MAP.md` and `docs/04-DECISIONS-AND-FIX-LOG.md` before major edits, and update them in the same task when adding routes, models, or security policies.
7. **Plain Human UI Copy Only (Zero Engineering Jargon):** Never expose technical terms (`AES-256`, `RBAC`, `HttpOnly`, `CSRF`, `Prisma`, `SQLite`, `v1.1 Enterprise`, `Live Database`, etc.) in user-facing screens, banners, or login copy — keep all UI text natural, minimal, and product-focused.
