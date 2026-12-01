# ESS OS — 01 Scope & Standard Operating Procedure (SOP)

## 1. Product Scope
ESS OS is Emperor Smart Solutions' unified internal business operating system covering:
1. **Sales CRM:** Lead intake, multi-stage Kanban pipeline, activity notes, scheduled follow-ups, one-click conversion into active Clients + Projects, and formal Quotations with server-generated PDFs.
2. **Client Delivery:** Client 360° directory, multi-member Project Workspaces, task stacks with synchronized progress tracking, daily progress reports, Living Documentation with version history, client website & hosting renewal tracking, and token-gated external Client Portals.
3. **Finance Operations:** Invoice register, payment milestones, paid/pending/overdue billing analytics, and audit-logged financial mutations.
4. **Workforce, Attendance & Compliance:** Desktop/geofenced work clock, break tracking, early punch-out approvals, atomic leave balance management, holiday calendar, Owner AI & Attendance AI analytics with multi-page PDF reports, and encrypted Employee KYC verification.
5. **Governance & Trust:** Role-Based Access Control (`OWNER`, `SUB_ADMIN` with granular module allowlists, `SALES`, `EMPLOYEE`, `CLIENT`), immutable audit logs, persistent tenant settings, and public Privacy/Terms + Cookie Consent governance.

## 2. Explicit Non-Goals
- Multi-tenant public SaaS billing (ESS OS is single-organization internal operations software).
- Direct external payment gateway processing inside the Client Portal (invoices track payment references recorded by Finance).
- Anonymous file hosting (all uploads are private, magic-byte validated, and authorization-checked).

## 3. User Roles & Privilege Boundaries
- **`OWNER`:** Full visibility and administrative control across all modules, KYC PII verification, Sub-Admin permission grants, employee termination, and global system settings. Cannot be modified or deleted by non-Owners.
- **`SUB_ADMIN`:** Granted explicit modules from `SUB_ADMIN_MODULES` (`overview`, `sales`, `leads`, `clients`, `projects`, `finance`, `employees`, `attendance`, `audit`, `settings`). Strictly blocked from KYC admin, deleting employees, or promoting to `OWNER`/`SUB_ADMIN`.
- **`SALES`:** Access to Sales pipeline, Leads, Follow-ups, Clients, Client Websites, Quotes, Projects, and personal Attendance/KYC. Blocked from Finance ledger mutations, HR employee creation/deletion, and Admin KYC.
- **`EMPLOYEE`:** Access to Employee Desk, assigned Projects, Daily Updates, Living Docs, personal Attendance/Leave/KYC, and own profile. Strictly blocked from other employees' profiles/attendance, Finance, Audit, and Admin endpoints.
- **`CLIENT`:** External read-only access strictly scoped to valid, unexpired `ClientPortalToken` pages (`/crmtesting/portal/[token]`).

## 4. Release Acceptance Criteria
1. `npm audit --omit=dev` reports **0 Critical** vulnerabilities.
2. `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` succeed with 0 errors (`ignoreBuildErrors` and `ignoreDuringBuilds` disabled).
3. All Red-Team security tests pass against a live production build.
4. Desktop (`1440px`) and Mobile (`375px`) visual QA confirm zero console/network errors, accessible auth/CRUD controls, and working navigation.
