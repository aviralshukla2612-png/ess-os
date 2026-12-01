# ESS OS — 02 Architecture & Data Model

## 1. High-Level System Architecture
```mermaid
flowchart LR
    Browser["Browser (Next.js App Router UI)"] -->|"HTTPS /crmtesting/*"| Nginx["Nginx Reverse Proxy"]
    Nginx -->|"HTTP :3040/crmtesting"| Middleware["Next.js Edge Middleware (JWT + RBAC + Headers)"]
    Middleware --> Pages["Server & Client Pages"]
    Middleware --> API["App Router API Handlers (Zod + RBAC + Rate Limit)"]
    API --> Prisma["Prisma ORM (WAL + busy_timeout=5000 + FK=ON)"]
    Prisma --> SQLite[("SQLite production.db")]
    API --> Storage[("Private Uploads: prisma/data/uploads/kyc")]
    API --> Crypto["AES-256-GCM PII Cipher (src/lib/crypto.ts)"]
    API --> OptionalAI["Optional Local Ollama / Deterministic Analytics"]
    API --> OptionalFCM["Optional Firebase Admin Push"]
```

## 2. Authentication & Session Security
- **Session Strategy:** NextAuth JWT signed with `NEXTAUTH_SECRET` (mandatory; server refuses insecure defaults in production).
- **Instant Revocation:** Every user carries `tokenVersion` and `isActive`. Password/email changes, deactivation, role changes, and Sub-Admin permission edits increment `tokenVersion`, immediately invalidating previously issued JWTs on the next server verification.
- **Password Storage:** `bcryptjs` with cost factor `12` (`$2a$` / `$2b$` verification only — zero plaintext fallback).
- **Rate Limiting:** Sliding-window enforcement (`src/lib/rateLimit.ts`) on login, credential changes, uploads, AI queries, and public widgets using safe proxy IP resolution.

## 3. Data Integrity & Concurrency Controls
- **SQLite Pragmas (`ensureDbReady()`):**
  - `PRAGMA journal_mode = WAL;` (concurrent readers during writes)
  - `PRAGMA busy_timeout = 5000;` (prevents transient `SQLITE_BUSY` errors)
  - `PRAGMA foreign_keys = ON;` (enforces referential integrity)
  - `PRAGMA synchronous = NORMAL;` (safe WAL durability with fast commits)
- **Idempotency & Race Prevention:**
  - `Attendance`: `@@unique([employeeId, dateKey])` guarantees at most one attendance row per employee per IST calendar day (`YYYY-MM-DD`) even under concurrent double punch-in clicks.
  - `LeaveRequest` approval: interactive `prisma.$transaction` with conditional `updateMany({ where: { id, status: "PENDING" } })` prevents double balance deductions under concurrent admin clicks.
  - `Lead` conversion: links `Lead.convertedClientId` atomically inside a transaction so duplicate clients/projects are never created.
- **Schema Indexing:** Performance indexes added across `Attendance(employeeId, date)`, `EmployeeStatusEvent(employeeId, startedAt)`, `Task(projectId, status)`, `Invoice(clientId, status, dueDate)`, `Lead(status, assignedSalespersonId)`, `Quote(status, clientId)`, `ClientNote(clientId, createdAt)`, `ActivityEvent(createdAt, entityType)`, `Notification(recipientId, isRead)`.

## 4. Private File Upload Architecture
- Files uploaded via `POST /crmtesting/api/upload` are validated by **magic bytes** (JPEG, PNG, WEBP, PDF only — SVG/HTML/JS strictly blocked), capped at 10 MB, assigned CSPRNG filenames, and stored outside `public/` under `prisma/data/uploads/kyc/`.
- Reads flow exclusively through `GET /crmtesting/api/uploads/[...path]`, which requires authentication, canonicalizes paths against traversal (`path.resolve`), verifies KYC ownership (`OWNER` or file owner), and responds with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
