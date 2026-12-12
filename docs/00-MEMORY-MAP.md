# ESS OS — 00 Memory Map (Single Source of Truth)

> Read first before making structural changes. Update in the same turn whenever routes, modules, DB models, or shared constants change.

## 1. Core Single-Source Files
| Concern | File | Exports / Guarantees |
| --- | --- | --- |
| Canonical Base Path & URL Sanitizer | `src/lib/config.ts` | `BASE_PATH` (`/crmtesting`), `apiUrl()`, `isSafeHttpUrl()`, `sanitizeExternalUrl()` |
| Prisma Client & SQLite WAL | `src/lib/prisma.ts` | `prisma`, `ensureDbReady()` (`WAL`, `busy_timeout=5000`, `foreign_keys=ON`) |
| Auth & Session Revocation | `src/lib/auth-options.ts`, `src/lib/auth.ts` | NextAuth JWT (`tokenVersion` & `isActive` check), `requireAuth()`, `requireRole()`, `hasSubAdminModule()` |
| Sub-Admin Module Allowlist | `src/lib/subAdminModules.ts` | Canonical `SUB_ADMIN_MODULES` + route-to-module mapping |
| Edge Route Protection | `src/middleware.ts` | JWT gate for pages/APIs, role route boundaries, security headers |
| PII Encryption & Masking | `src/lib/crypto.ts` | AES-256-GCM `encryptPii()`, `decryptPii()`, `maskAadhaar()`, `maskPan()`, `maskAccountNumber()` |
| Rate Limiting | `src/lib/rateLimit.ts` | Sliding-window tiers (`AUTH_LOGIN`, `CREDENTIALS`, `UPLOAD`, `AI_QUERY`, `PUBLIC_WIDGET`, `PORTAL`) |
| Project & Portal Access Guards | `src/lib/projectAccess.ts`, `src/lib/portalAuth.ts` | Zero-Trust project governance RBAC/territory checks and rate-limited public Client Portal token validator |
| Shared Input Validation | `src/lib/validations.ts` | Zod schemas for leads (7 canonical stages, sources, lost reasons, import batch), clients, projects, invoices, quotes, docs, attendance, leaves |
| Sales Domain Helpers & Modals | `src/lib/salesHelpers.ts`, `src/components/sales/SalesModals.tsx` | Stage weights, INR formatters, WhatsApp template URL builder, Lost-Reason / Conversion Success / Follow-up Outcome / Duplicate-aware Lead sheets |
| Brand Logo & Login WebGL Shader | `src/components/ui/BrandLogo.tsx`, `src/components/login/LoginShaderStage.tsx` | Dark-default theme init, Light-mode `#09090B` Obsidian Emblem Tile, and zero-dependency WebGL GLSL liquid-silk + GPU specular brushed-chrome `E` login stage |
| Audit Event Logger | `src/lib/events.ts` | `logActivityEvent()` writing immutable `ActivityEvent` rows |
| Attendance & IST Date Engine | `src/lib/attendance/dateUtils.ts`, `attendanceService.ts`, `src/lib/workClockContext.tsx` | Deterministic `Asia/Kolkata` (`YYYY-MM-DD`) date keys, dynamic `SystemSetting` shift window, `PUNCH_OUT_PENDING` clock-freeze & cancel workflow, `CLIENT_CALL`/`MEETING` non-penalty break classification |
| PDF Report & Governance Engines | `src/lib/attendance/pdfReportGenerator.ts`, `src/lib/pdf/invoicePdf.ts`, `src/lib/pdf/quotePdf.ts`, `src/lib/pdf/governancePdf.ts` | Multi-page `pdf-lib` attendance reports + `pdfkit` GST Tax Invoices, Commercial Quotes, and Dispute-Proof Project Governance & Sign-Off Dossiers |

## 2. Dashboard Modules & Sidebar Hierarchy
| Group | Route | Purpose | Roles |
| --- | --- | --- | --- |
| **CORE** | `/owner` | Command Center KPIs, Live Team, Urgent Queue, Owner AI | `OWNER`, `SUB_ADMIN` (overview) |
| **CORE** | `/sales` | Sales Command Center (Weighted Forecast, Priority Queue, Stale Deals, Sources ROI, Manager-Only Leaderboard) | `OWNER`, `SALES`, `SUB_ADMIN` (leads) |
| **CORE** | `/leads`, `/leads/[id]` | Lead Kanban & Paginated Table, Duplicate Checks, CSV Import, Lead 360° (Linked Quotes, Notes, Follow-ups, Conversion) | `OWNER`, `SALES`, `SUB_ADMIN` (leads) |
| **CORE** | `/sales/followups` | Follow-Up Queue (Overdue / Today / Upcoming / Completed + Outcome & Next-Step Auto-Scheduling) | `OWNER`, `SALES`, `SUB_ADMIN` (leads) |
| **CORE** | `/projects`, `/projects/[id]` | 5-Stage Kanban + Project Workspace (Tasks, Updates, Team, Docs, CRs) | All internal (scoped for `EMPLOYEE` & `SALES`) |
| **CORE** | `/daily-updates` | Daily Progress Reports & Blocker Feed | All internal |
| **CORE** | `/employee` | Employee Desk (Active Tasks, Assigned Projects, Shift Clock) | `EMPLOYEE`, `OWNER`, `SUB_ADMIN` |
| **MANAGEMENT** | `/clients`, `/clients/[id]` | Client 360° (Projects, Invoices, Notes, Portal Link Generator — territory-scoped for `SALES`) | `OWNER`, `SALES` (own), `SUB_ADMIN` (clients) |
| **MANAGEMENT** | `/client-websites` | Client Websites & Hosting Renewal Tracker + Safe CSV Export (territory-scoped for `SALES`) | `OWNER`, `SALES` (own), `SUB_ADMIN` |
| **MANAGEMENT** | `/quotes` | Real-DB Quotations CRUD + PDF Export | `OWNER`, `SALES`, `SUB_ADMIN` (finance/leads) |
| **MANAGEMENT** | `/finance` | Real-DB Invoices, Payment Milestones, Collection Metrics | `OWNER`, `SUB_ADMIN` (finance) |
| **MANAGEMENT** | `/employees`, `/employees/[id]` | Workforce Directory, Sub-Admin Permissions, Attendance Calendar & Salary Simulator | `OWNER`, `SUB_ADMIN` (employees) |
| **MANAGEMENT** | `/attendance` | Team Attendance Monitor + Personal Work Clock + Attendance AI | All internal |
| **MANAGEMENT** | `/attendance/leave`, `/leave-requests`, `/attendance-requests` | Leave Application, Approval & Early Punch-Out Review | Employee / Admin |
| **MANAGEMENT** | `/kyc`, `/admin/kyc` | Employee KYC Self-Service & Owner Encrypted KYC Verification | Employee / `OWNER` only |
| **INSIGHTS** | `/docs` | Living Docs Repository with Version History | All internal |
| **INSIGHTS** | `/audit` | Immutable System Audit Log Viewer | `OWNER`, `SUB_ADMIN` (audit) |
| **SYSTEM** | `/settings` | Account Credentials (Email/Password), DB System Settings, Mass Actions | All internal (`OWNER` for company config) |
| **PUBLIC** | `/login`, `/portal/[token]`, `/privacy`, `/terms` | Auth, Token-Gated Client Portal, Legal & Consent Policies | Public |

## 3. Database Models (`prisma/schema.prisma`)
`Role`, `User`, `UserRole`, `Employee`, `EmployeeKyc`, `Lead`, `LeadActivity`, `LeadFollowup`, `Client`, `ClientContact`, `ClientNote`, `ClientWebsite`, `ProjectType`, `Project`, `ProjectMembership`, `ProjectStage`, `ProjectChecklist`, `Task`, `ProjectDocument`, `DocumentVersion`, `ProjectNote`, `ClientDiscussion`, `ChangeRequest`, `Attendance`, `EmployeeStatusEvent`, `WorkSession`, `Holiday`, `LeaveRequest`, `PaymentMilestone`, `Invoice`, `Quote`, `ClientPortalToken`, `ClientApproval`, `ClientUpdate`, `Notification`, `ActivityEvent`, `SystemSetting`.
- Migrations: `0001_init` (baseline) + `0002_portal_governance` (additive governance sign-off fields, `ClientApproval` immutable ledger, invoice payment tracking, `punchOutRejectionReason`, portal access telemetry).

## 4. Key API Contract Families (`/crmtesting/api/...`)
- **Auth & Health:** `/api/health`, `/api/auth/[...nextauth]`, `/api/auth/update-credentials`
- **Workforce & KYC:** `/api/employees`, `/api/employees/[id]`, `/api/employee/desk`, `/api/kyc`, `/api/admin/kyc`, `/api/admin/kyc/broadcast-reminder`, `/api/upload`, `/api/uploads/[...path]`
- **Sales & Clients:** `/api/sales/overview`, `/api/sales/followups`, `/api/leads`, `/api/leads/import`, `/api/leads/[id]`, `/api/leads/[id]/convert`, `/api/leads/[id]/notes`, `/api/leads/[id]/followups`, `/api/clients`, `/api/clients/[id]`, `/api/clients/[id]/contacts`, `/api/clients/[id]/notes`, `/api/clients/[id]/portal-token` (`GET`/`POST`/`DELETE`), `/api/client-websites`, `/api/client-websites/[id]`
- **Delivery, Governance & Docs:** `/api/projects`, `/api/projects/[id]`, `/api/projects/[id]/stages`, `/api/projects/[id]/stages/[stageId]`, `/api/projects/[id]/change-requests`, `/api/projects/[id]/change-requests/[crId]`, `/api/projects/[id]/discussions`, `/api/projects/[id]/milestones`, `/api/projects/[id]/milestones/[milestoneId]`, `/api/projects/[id]/governance-pdf`, `/api/projects/[id]/tasks`, `/api/projects/[id]/tasks/[taskId]`, `/api/projects/[id]/members`, `/api/projects/[id]/updates`, `/api/daily-updates`, `/api/docs`, `/api/docs/[id]`
- **Public Token-Gated Client Portal:** `/portal/[token]`, `/api/portal/[token]/approvals`, `/api/portal/[token]/change-requests`, `/api/portal/[token]/payment-proof`, `/api/portal/[token]/invoices/[invoiceId]/pdf`, `/api/portal/[token]/quotes/[quoteId]/pdf`
- **Finance & Quotes:** `/api/finance`, `/api/finance/[id]`, `/api/finance/[id]/pdf`, `/api/quotes`, `/api/quotes/[id]`, `/api/quotes/[id]/pdf`
- **Attendance & AI:** `/api/attendance/*` (`punch-out-request` `POST`/`DELETE`, `admin/approve-punch-out`, `status`, `breaks`, `leave`, `reports/pdf`), `/api/cron/auto-punch-out`, `/api/holidays`, `/api/ai/query`
- **Governance:** `/api/audit`, `/api/settings`, `/api/exceptions`, `/api/notifications/*`, `/api/users/fcm-token`
- **Owner Quick-Action & Inspector Components:** `src/components/owner/EmployeeInspectorDrawer.tsx` (1-click slide-over profile, breaks, 90-day log, inline punch-out & leave approvals, projects, quick edit), `src/components/owner/NeedsAttentionQueue.tsx` (category-filtered exception queue with inline `Approve`/`Decline`/`Renew +1y`), and `src/lib/attendance/dateUtils.ts` (strict IST `Asia/Kolkata` helpers, `10:10 AM` IST late cutoff, `2:00 PM` IST 2nd-half `HALF_DAY` cutoff).
