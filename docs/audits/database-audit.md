# ESS OS — Database & Data Integrity Audit

**Engine:** SQLite via Prisma `5.22.0` (`prisma/schema.prisma`)

## 1. Structural & Concurrency Upgrades
1. **Formal Migration History:** Created deterministic baseline migration `prisma/migrations/0001_init/migration.sql` + `prisma/migrations/migration_lock.toml` so deployments use `npx prisma migrate deploy` instead of destructive `db push --accept-data-loss`.
2. **SQLite Engine Hardening (`src/lib/prisma.ts`):** `ensureDbReady()` applies:
   - `PRAGMA journal_mode = WAL;`
   - `PRAGMA busy_timeout = 5000;`
   - `PRAGMA foreign_keys = ON;`
   - `PRAGMA synchronous = NORMAL;`
3. **Key Schema Fixes:**
   - Fixed `SystemSetting` primary key & unique `key` constraint.
   - Added `Attendance.dateKey` (IST `YYYY-MM-DD`) with `@@unique([employeeId, dateKey])` to eliminate duplicate daily punch-in race conditions.
   - Added `User.tokenVersion` (`Int @default(0)`) for instant JWT revocation on credential/role/active-status changes.
   - Added `Lead.convertedClientId` to track idempotent Lead→Client conversion.
   - Added real relational models `Quote` and `ClientNote` (replacing hardcoded frontend mock state).
   - Added targeted query indexes across high-frequency filters (`Attendance`, `EmployeeStatusEvent`, `Task`, `Invoice`, `Lead`, `Quote`, `ClientNote`, `ActivityEvent`, `Notification`).
4. **Data-At-Rest Migration Script:** Provided `scripts/migrate-security-backfill.ts` to backfill `Attendance.dateKey`, hash any legacy plaintext passwords with bcrypt-12, and encrypt existing plaintext KYC PII using `KYC_ENCRYPTION_KEY`.

## 2. Backup & Restore Resilience
- `scripts/backup.sh` & `scripts/backup.ps1` perform online SQLite `.backup` against `./production-data/production.db`, validate every snapshot with `PRAGMA integrity_check;`, and prune snapshots older than 14 days.
- `scripts/restore.sh` & `scripts/restore.ps1` verify backup integrity before touching the live DB, create a pre-restore safety snapshot, clear stale `-wal`/`-shm` sidecars, and cleanly restart the container.
