# ESS OS — Security Audit & Remediation Report

**Audit Standard:** OWASP Top 10 (2021), OWASP API Security Top 10 (2023), OWASP ASVS, ESS Security Fortress Standards.

## 1. Critical & High Vulnerabilities Remediated
| Severity | Finding | Remediation Implemented |
| --- | --- | --- |
| **CRITICAL** | Leaked archive `mdz-os.zip`, plaintext scripts, and exposed `.env`/credentials in workspace | Deleted `mdz-os.zip`, `fix-nginx.sh`, `fix-owner-employee.ts`, `verify-infra.js`, `test-breaks.js`, 22 ad-hoc PII/DB scripts, `debug-cookies`, `test-runner`, legacy `/api/auth/login`. Hardened `.gitignore`, `.dockerignore`, `deploy.ps1`. *(Manual action required: rotate previously exposed credentials and purge `mdz-os.zip` from Git history via `git filter-repo`.)* |
| **CRITICAL** | Unauthenticated file upload (`POST /api/upload`), public KYC exposure (`GET /api/uploads/[...path]`), and stored XSS via SVG/HTML | Required auth + rate limiting on uploads; enforced magic-byte validation (JPEG/PNG/WEBP/PDF only); moved storage to private `prisma/data/uploads/kyc/`; added strict path-traversal canonicalization + KYC ownership/Owner authorization + `X-Content-Type-Options: nosniff`. |
| **CRITICAL** | KYC self-approval privilege escalation & plaintext Aadhaar/PAN/Bank storage | Stripped client-supplied `status`/`reviewedAt`/`reviewedById` in `POST/PATCH /api/kyc`; encrypted sensitive KYC identifiers at rest with AES-256-GCM (`src/lib/crypto.ts`); masked PII by default in `GET /api/admin/kyc` unless Owner passes `?unmask=true`. |
| **CRITICAL** | `SUB_ADMIN` → `OWNER` escalation & `OWNER` account deletion/deactivation | Blocked non-Owners from assigning `OWNER`/`SUB_ADMIN` roles or modifying Owner/Sub-Admin profiles; restricted `DELETE /api/employees/[id]` strictly to `OWNER` with self/Owner protection; incremented `tokenVersion` on role/permission/status changes. |
| **CRITICAL** | Next.js 14/15 CVEs & vulnerable `xlsx@0.18.5` | Upgraded `next` to `15.5.29`, `zod` to `4.6.7`, replaced `xlsx` with `exceljs@^4.4.0`; `npm audit --omit=dev` verified 0 Critical vulnerabilities. |
| **HIGH** | Plaintext password fallback & `passwordHash` leaks across employee/project/AI responses | Removed plaintext password fallback in NextAuth; standardized `bcryptjs` cost 12; enforced explicit `SAFE_USER_SELECT` excluding `passwordHash` everywhere; removed password `console.log` in login page. |
| **HIGH** | Unprotected cron endpoint `/api/cron/auto-punch-out` & weak token validation | Enforced constant-time (`crypto.timingSafeEqual`) Bearer `CRON_SECRET` authentication (refuses to run if `CRON_SECRET` is unset). |
| **HIGH** | IDOR & BFLA across `/api/employees/[id]`, `/api/attendance/*`, `/api/finance`, `/api/leads`, `/api/projects`, `/api/ai/query` | Enforced server-side `requireAuth()` / `requireRole()` / `hasSubAdminModule()` and row-level ownership filtering across all API routes. |
| **HIGH** | Stored/DOM XSS in `public/widget.js`, CSV formula injection, and `javascript:` URL links | Eliminated `innerHTML` in `public/widget.js`; applied `sanitizeExternalUrl()` on all user-supplied external links; neutralized `= + - @` spreadsheet formulas in CSV exports. |
| **HIGH** | Container `chmod -R 777` & unauthenticated debug/test routes | Removed `chmod 777` in `Dockerfile` (scoped `750` owned by `nextjs:nodejs`); deleted `/api/debug-cookies`, `/api/test-runner`, `/api/auth/login`. |

## 2. Automated Security Verification
See `tests/security/red-team.spec.ts` and `docs/audits/production-readiness.md` for live Red-Team exploit test coverage and observed results.
