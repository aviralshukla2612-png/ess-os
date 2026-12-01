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
| Rate Limiting | `src/lib/rateLimit.ts` | Sliding-window tiers (`AUTH_LOGIN`, `CREDENTIALS`, `UPLOAD`, `AI_QUERY`, `PUBLIC_WIDGET`) |
| Shared Input Validation | `src/lib/validations.ts` | Zod schemas for leads, clients, projects, invoices, quotes, docs, attendance, leaves |
| Audit Event Logger | `src/lib/events.ts` | `logActivityEvent()` writing immutable `ActivityEvent` rows |
| Attendance & IST Date Engine | `src/lib/attendance/dateUtils.ts`, `attendanceService.ts` | Deterministic `Asia/Kolkata` (`YYYY-MM-DD`) date keys, `checkIn`, `checkOut`, `getDailySummary` |
| PDF Report Engine | `src/lib/attendance/pdfReportGenerator.ts` | Multi-page `pdf-lib` attendance reports with pagination & wrapped text |

## 2. Dashboard Modules & Sidebar Hierarchy
| Group | Route | Purpose | Roles |
| --- | --- | --- | --- |
| **CORE** | `/owner` | Command Center KPIs, Live Team, Urgent Queue, Owner AI | `OWNER`, `SUB_ADMIN` (overview) |
| **CORE** | `/sales` | Sales Dashboard & Kanban Lead Pipeline | `OWNER`, `SALES`, `SUB_ADMIN` (sales) |
| **CORE** | `/leads`, `/leads/[id]` | Lead Directory, Notes, Follow-ups, Lead→Client Conversion | `OWNER`, `SALES`, `SUB_ADMIN` (leads) |
| **CORE** | `/sales/followups` | Follow-Up Queue (Overdue / Today / Upcoming / Completed) | `OWNER`, `SALES`, `SUB_ADMIN` (leads) |
| **CORE** | `/projects`, `/projects/[id]` | 5-Stage Kanban + Project Workspace (Tasks, Updates, Team, Docs, CRs) | All internal (scoped for `EMPLOYEE`) |
| **CORE** | `/daily-updates` | Daily Progress Reports & Blocker Feed | All internal |
| **CORE** | `/employee` | Employee Desk (Active Tasks, Assigned Projects, Shift Clock) | `EMPLOYEE`, `OWNER`, `SUB_ADMIN` |
| **MANAGEMENT** | `/clients`, `/clients/[id]` | Client 360° (Projects, Invoices, Notes, Portal Link Generator) | `OWNER`, `SALES`, `SUB_ADMIN` (clients) |
| **MANAGEMENT** | `/client-websites` | Client Websites & Hosting Renewal Tracker + Safe CSV Export | `OWNER`, `SALES`, `SUB_ADMIN` |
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
`Role`, `User`, `UserRole`, `Employee`, `EmployeeKyc`, `Lead`, `LeadActivity`, `LeadFollowup`, `Client`, `ClientContact`, `ClientNote`, `ClientWebsite`, `ProjectType`, `Project`, `ProjectMembership`, `ProjectStage`, `ProjectChecklist`, `Task`, `ProjectDocument`, `DocumentVersion`, `ProjectNote`, `ClientDiscussion`, `ChangeRequest`, `Attendance`, `EmployeeStatusEvent`, `WorkSession`, `Holiday`, `LeaveRequest`, `PaymentMilestone`, `Invoice`, `Quote`, `ClientPortalToken`, `ClientUpdate`, `Notification`, `ActivityEvent`, `SystemSetting`.

## 4. Key API Contract Families (`/crmtesting/api/...`)
- **Auth & Health:** `/api/health`, `/api/auth/[...nextauth]`, `/api/auth/update-credentials`
- **Workforce & KYC:** `/api/employees`, `/api/employees/[id]`, `/api/employee/desk`, `/api/kyc`, `/api/admin/kyc`, `/api/admin/kyc/broadcast-reminder`, `/api/upload`, `/api/uploads/[...path]`
- **Sales & Clients:** `/api/leads`, `/api/leads/[id]`, `/api/leads/[id]/notes`, `/api/leads/[id]/followups`, `/api/sales/followups`, `/api/clients`, `/api/clients/[id]`, `/api/clients/[id]/notes`, `/api/clients/[id]/portal-token`, `/api/client-websites`, `/api/client-websites/[id]`
- **Delivery & Docs:** `/api/projects`, `/api/projects/[id]`, `/api/projects/[id]/tasks`, `/api/projects/[id]/tasks/[taskId]`, `/api/projects/[id]/members`, `/api/projects/[id]/updates`, `/api/daily-updates`, `/api/docs`, `/api/docs/[id]`
- **Finance & Quotes:** `/api/finance`, `/api/finance/[id]`, `/api/quotes`, `/api/quotes/[id]`, `/api/quotes/[id]/pdf`
- **Attendance & AI:** `/api/attendance/*`, `/api/cron/auto-punch-out`, `/api/holidays`, `/api/ai/query`
- **Governance:** `/api/audit`, `/api/settings`, `/api/exceptions`, `/api/notifications/*`, `/api/users/fcm-token`
