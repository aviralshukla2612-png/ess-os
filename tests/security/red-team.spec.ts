/**
 * ESS OS — Automated Red-Team Security & Concurrency Verification Suite
 *
 * Runs against a live local/CI ESS OS server (default: http://127.0.0.1:3040/crmtesting).
 * Covers OWASP Top 10 / API Top 10: AuthN, AuthZ (IDOR/BFLA), Privilege Escalation,
 * Upload Magic Bytes / XSS / Path Traversal, KYC Encryption & Masking,
 * Cron Secret Guard, Concurrency Races (Punch-In & Leave Approval), PDF & Settings.
 */

import { PrismaClient } from "@prisma/client";
import assert from "assert";

const BASE_ORIGIN = process.env.TEST_ORIGIN || "http://127.0.0.1:3040";
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "/crmtesting").replace(/\/+$/, "");
const API = `${BASE_ORIGIN}${BASE_PATH}`;
const CRON_SECRET = process.env.CRON_SECRET || "local-verify-cron-secret-32chars-minimum-001";
const SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || "EssDemo@2026!";

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

class CookieClient {
  private cookies = new Map<string, string>();

  private extractCookies(res: Response) {
    const setCookies =
      typeof (res.headers as any).getSetCookie === "function"
        ? ((res.headers as any).getSetCookie() as string[])
        : [res.headers.get("set-cookie") || ""].filter(Boolean);

    for (const raw of setCookies) {
      const firstPart = raw.split(";")[0];
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx > 0) {
        const name = firstPart.slice(0, eqIdx).trim();
        const val = firstPart.slice(eqIdx + 1).trim();
        if (val === "") this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }
  }

  private cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const url = path.startsWith("http") ? path : `${API}${path}`;
    const headers = new Headers(init.headers || {});
    if (!headers.has("user-agent")) {
      headers.set("user-agent", DESKTOP_UA);
    }
    const c = this.cookieHeader();
    if (c) headers.set("cookie", c);

    const res = await fetch(url, {
      ...init,
      headers,
      redirect: init.redirect ?? "manual",
    });
    this.extractCookies(res);
    return res;
  }

  async login(email: string, password: string): Promise<{ ok: boolean; status: number; session: any }> {
    const csrfRes = await this.fetch("/api/auth/csrf");
    const csrfJson = await csrfRes.json();
    const form = new URLSearchParams({
      csrfToken: csrfJson.csrfToken,
      email,
      password,
      callbackUrl: `${API}/owner`,
      json: "true",
    });

    const loginRes = await this.fetch("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });

    const sessionRes = await this.fetch("/api/auth/session");
    const session = await sessionRes.json().catch(() => null);
    return {
      ok: Boolean(session?.user?.email === email),
      status: loginRes.status,
      session,
    };
  }
}

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runCheck(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    results.push({ name, passed: false, detail: err?.message || String(err) });
    console.error(`  [FAIL] ${name} -> ${err?.message || err}`);
  }
}

async function main() {
  console.log(`\n=== ESS OS Red-Team Security & Concurrency Suite (${API}) ===\n`);
  const prisma = new PrismaClient();

  const anon = new CookieClient();
  const owner = new CookieClient();
  const devEmp = new CookieClient();
  const qaEmp = new CookieClient();

  let uploadedKycUrl = "";

  try {
    // 1. Health & Legacy Endpoint Removal
    await runCheck("1. Health endpoint responds 200 OK", async () => {
      const res = await anon.fetch("/api/health");
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.status, "ok");
    });

    await runCheck("2. Legacy insecure endpoints removed (/api/debug-cookies, /api/test-runner, /api/auth/login)", async () => {
      for (const ep of ["/api/debug-cookies", "/api/test-runner", "/api/auth/login"]) {
        const res = await anon.fetch(ep, { method: "POST" });
        // NextAuth catch-all [...nextauth] returns 400 on unknown action /api/auth/login; removed routes return 404/401
        assert.ok([400, 401, 404].includes(res.status), `${ep} returned unexpected ${res.status}`);
      }
    });

    // 2. Unauthenticated blocks
    await runCheck("3. Unauthenticated access blocked (401) across protected APIs & uploads", async () => {
      for (const ep of [
        "/api/employees",
        "/api/finance",
        "/api/audit",
        "/api/admin/kyc",
        "/api/quotes",
        "/api/docs",
        "/api/uploads/kyc/nonexistent.png",
      ]) {
        const res = await anon.fetch(ep);
        assert.strictEqual(res.status, 401, `${ep} expected 401, got ${res.status}`);
      }
      const upRes = await anon.fetch("/api/upload", { method: "POST" });
      assert.strictEqual(upRes.status, 401, `/api/upload expected 401, got ${upRes.status}`);
    });

    // 3. Cron secret enforcement
    await runCheck("4. Cron endpoint rejects missing/wrong secret (401) and accepts valid Bearer secret (200)", async () => {
      const r1 = await anon.fetch("/api/cron/auto-punch-out");
      assert.strictEqual(r1.status, 401, `No auth cron expected 401, got ${r1.status}`);

      const r2 = await anon.fetch("/api/cron/auto-punch-out", {
        headers: { authorization: "Bearer wrong-secret-token" },
      });
      assert.strictEqual(r2.status, 401, `Wrong auth cron expected 401, got ${r2.status}`);

      const r3 = await anon.fetch("/api/cron/auto-punch-out", {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      });
      assert.strictEqual(r3.status, 200, `Valid auth cron expected 200, got ${r3.status}`);
    });

    // Login test actors
    await runCheck("5. NextAuth credentials login works for Owner and Employees", async () => {
      const o = await owner.login("owner@esscompany.com", SEED_PASSWORD);
      assert.strictEqual(o.ok, true, "Owner login failed");

      const d = await devEmp.login("dev.patel@esscompany.com", SEED_PASSWORD);
      assert.strictEqual(d.ok, true, "Dev employee login failed");

      const q = await qaEmp.login("jay.qa@esscompany.com", SEED_PASSWORD);
      assert.strictEqual(q.ok, true, "QA employee login failed");
    });

    // 4. Upload Security (SVG XSS blocked, valid PNG allowed, cross-user IDOR blocked)
    await runCheck("6. Upload rejects disguised SVG/HTML XSS payload via magic-byte inspection (400)", async () => {
      const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
      const form = new FormData();
      form.append("file", new Blob([svgBytes], { type: "image/png" }), "evil.png");

      const res = await devEmp.fetch("/api/upload", { method: "POST", body: form });
      assert.strictEqual(res.status, 400, `SVG disguised as PNG should return 400, got ${res.status}`);
    });

    await runCheck("7. Upload accepts valid PNG, serves with nosniff to owner/self, blocks other employee (403) & traversal", async () => {
      // Minimal valid 1x1 PNG
      const pngBytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64"
      );
      const form = new FormData();
      form.append("file", new Blob([pngBytes], { type: "image/png" }), "id-front.png");

      const upRes = await devEmp.fetch("/api/upload", { method: "POST", body: form });
      assert.strictEqual(upRes.status, 200, `Valid PNG upload failed with ${upRes.status}`);
      const upJson = await upRes.json();
      assert.ok(upJson.success && upJson.url, "Upload response missing url");
      uploadedKycUrl = upJson.url as string;

      // Save into Dev's KYC so ownership mapping is established
      const kycSave = await devEmp.fetch("/api/kyc", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aadharFrontUrl: uploadedKycUrl }),
      });
      assert.strictEqual(kycSave.status, 200);

      const relPath = uploadedKycUrl.startsWith(BASE_PATH)
        ? uploadedKycUrl.slice(BASE_PATH.length)
        : uploadedKycUrl;

      // Self can read with nosniff
      const selfRead = await devEmp.fetch(relPath);
      assert.strictEqual(selfRead.status, 200, `Owner of file expected 200, got ${selfRead.status}`);
      assert.strictEqual(selfRead.headers.get("x-content-type-options"), "nosniff");

      // Other employee cannot read Dev's KYC file (IDOR blocked)
      const otherRead = await qaEmp.fetch(relPath);
      assert.strictEqual(otherRead.status, 403, `Other employee reading KYC upload expected 403, got ${otherRead.status}`);

      // Owner can read for verification
      const ownerRead = await owner.fetch(relPath);
      assert.strictEqual(ownerRead.status, 200, `Owner reading KYC upload expected 200, got ${ownerRead.status}`);

      // Path traversal blocked
      const trav = await owner.fetch("/api/uploads/..%2F..%2Fpackage.json");
      assert.ok([400, 403, 404].includes(trav.status), `Traversal returned ${trav.status}`);
    });

    // 5. KYC Self-Approval Blocked + AES-256-GCM Encryption at Rest + Masking
    await runCheck("8. KYC self-approval stripped (remains PENDING), encrypted in SQLite, masked by default for Admin", async () => {
      const kycSubmit = await devEmp.fetch("/api/kyc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: "APPROVED",
          reviewedById: "attacker-id",
          aadharNumber: "123456789012",
          panNumber: "ABCDE1234F",
          bankName: "HDFC Bank",
          accountHolderName: "Dev Patel",
          accountNumber: "50100123456789",
          ifscCode: "HDFC0001234",
        }),
      });
      assert.strictEqual(kycSubmit.status, 200, `KYC submit failed: ${kycSubmit.status}`);
      const submitJson = await kycSubmit.json();
      assert.strictEqual(submitJson.data.status, "PENDING", `KYC self-approval bypass! Got status=${submitJson.data.status}`);

      // Employee cannot call /api/admin/kyc
      const empAdminKyc = await devEmp.fetch("/api/admin/kyc", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ employeeId: "any", action: "APPROVE" }),
      });
      assert.strictEqual(empAdminKyc.status, 403);

      // Direct DB check: Aadhaar must be AES-256-GCM encrypted (enc:v1:...), NOT plaintext
      const devUserRow = await prisma.user.findUnique({
        where: { email: "dev.patel@esscompany.com" },
        include: { employeeProfile: { include: { kyc: true } } },
      });
      const rawAadhaarInDb = devUserRow?.employeeProfile?.kyc?.aadharNumber || "";
      assert.ok(rawAadhaarInDb.startsWith("enc:v1:"), `Expected encrypted Aadhaar in DB, got: ${rawAadhaarInDb}`);
      assert.ok(!rawAadhaarInDb.includes("123456789012"), "Plaintext Aadhaar leaked in DB!");

      // Default Admin KYC GET returns masked Aadhaar
      const maskedRes = await owner.fetch("/api/admin/kyc");
      const maskedJson = await maskedRes.json();
      const devEntryMasked = maskedJson.data.find((e: any) => e.email === "dev.patel@esscompany.com");
      assert.ok(devEntryMasked, "Dev missing in admin KYC list");
      assert.ok(
        devEntryMasked.kyc.aadharNumber.includes("XXXX") && !devEntryMasked.kyc.aadharNumber.includes("123456789012"),
        `Expected masked Aadhaar, got ${devEntryMasked.kyc.aadharNumber}`
      );

      // Unmasked Admin KYC GET returns decrypted Aadhaar
      const unmaskedRes = await owner.fetch("/api/admin/kyc?unmask=true");
      const unmaskedJson = await unmaskedRes.json();
      const devEntryUnmasked = unmaskedJson.data.find((e: any) => e.email === "dev.patel@esscompany.com");
      assert.strictEqual(devEntryUnmasked.kyc.aadharNumber, "123456789012");
    });

    // 6. RBAC, IDOR, BFLA & Privilege Escalation
    await runCheck("9. Horizontal & vertical IDOR/BFLA blocked for Employee (Finance, Audit, Settings, other employee)", async () => {
      const devEmpRecord = await prisma.employee.findFirst({ where: { employeeIdCode: "EMP-002" } });
      assert.ok(devEmpRecord);

      for (const ep of ["/api/finance", "/api/audit", "/api/admin/kyc", `/api/employees/${devEmpRecord.id}`]) {
        const res = await qaEmp.fetch(ep);
        assert.strictEqual(res.status, 403, `EMPLOYEE GET ${ep} expected 403, got ${res.status}`);
      }

      const settingsPost = await qaEmp.fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "companyName", value: "Hacked Corp" }),
      });
      assert.strictEqual(settingsPost.status, 403);
    });

    await runCheck("10. SUB_ADMIN cannot escalate to OWNER or delete Owner; Owner cannot self-delete", async () => {
      const subEmail = `subadmin.rt.${Date.now()}@esscompany.com`;
      const createSub = await owner.fetch("/api/employees", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "SubAdmin RedTeam",
          email: subEmail,
          password: SEED_PASSWORD,
          designation: "Ops SubAdmin",
          role: "SUB_ADMIN",
          subAdminPermissions: ["employees"],
        }),
      });
      assert.strictEqual(createSub.status, 201, `Create SUB_ADMIN failed: ${createSub.status}`);
      const subJson = await createSub.json();
      const subEmpId = subJson.data.id;

      const ownerEmp = await prisma.employee.findFirst({ where: { employeeIdCode: "EMP-OWNER" } });
      assert.ok(ownerEmp);

      const subClient = new CookieClient();
      const logged = await subClient.login(subEmail, SEED_PASSWORD);
      assert.strictEqual(logged.ok, true, "SUB_ADMIN login failed");

      // Attempt self-promotion to OWNER
      const escRes = await subClient.fetch(`/api/employees/${subEmpId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "OWNER" }),
      });
      assert.strictEqual(escRes.status, 403, `SUB_ADMIN escalation expected 403, got ${escRes.status}`);

      // Attempt deleting Owner
      const delOwnerBySub = await subClient.fetch(`/api/employees/${ownerEmp.id}`, { method: "DELETE" });
      assert.strictEqual(delOwnerBySub.status, 403, `SUB_ADMIN delete Owner expected 403, got ${delOwnerBySub.status}`);

      // Owner cannot self-delete
      const delOwnerSelf = await owner.fetch(`/api/employees/${ownerEmp.id}`, { method: "DELETE" });
      assert.strictEqual(delOwnerSelf.status, 403, `Owner self-delete expected 403, got ${delOwnerSelf.status}`);

      // Cleanup temporary sub-admin
      const cleanup = await owner.fetch(`/api/employees/${subEmpId}`, { method: "DELETE" });
      assert.strictEqual(cleanup.status, 200);
    });

    // 7. Zero passwordHash leaks
    await runCheck("11. Zero passwordHash or bcrypt hash leaks across CRM endpoints", async () => {
      for (const ep of ["/api/employees", "/api/projects", "/api/audit", "/api/leads", "/api/clients"]) {
        const res = await owner.fetch(ep);
        assert.strictEqual(res.status, 200, `GET ${ep} returned ${res.status}`);
        const text = await res.text();
        assert.ok(!text.includes("passwordHash"), `passwordHash key leaked in ${ep}`);
        assert.ok(!text.includes("$2b$") && !text.includes("$2a$"), `bcrypt hash leaked in ${ep}`);
      }
    });

    // 8. Concurrency Races (Punch-In & Leave Approval)
    await runCheck("12. Concurrent Punch-In race creates strictly 1 Attendance record per employee per day", async () => {
      const qaEmpRow = await prisma.employee.findFirst({ where: { employeeIdCode: "EMP-004" } });
      assert.ok(qaEmpRow);

      // Clear today's records for QA employee first
      await prisma.attendance.deleteMany({ where: { employeeId: qaEmpRow.id } });

      // Fire 5 concurrent check-ins
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          qaEmp.fetch("/api/attendance/check-in", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          })
        )
      );

      const okCount = responses.filter((r) => r.status === 200).length;
      const rows = await prisma.attendance.findMany({ where: { employeeId: qaEmpRow.id } });
      assert.strictEqual(rows.length, 1, `Race created ${rows.length} attendance rows instead of 1`);
      assert.ok(okCount >= 1 && okCount <= 5, `Unexpected 200 count: ${okCount}`);
    });

    await runCheck("13. Concurrent Leave Approval race deducts leave balance strictly once", async () => {
      const qaEmpRow = await prisma.employee.findFirst({ where: { employeeIdCode: "EMP-004" } });
      assert.ok(qaEmpRow);

      const beforeUsed = qaEmpRow.sickLeaveUsed;

      // QA employee submits 1-day SICK leave
      const today = new Date();
      const dateStr = today.toISOString().split("T")[0];
      const submitRes = await qaEmp.fetch("/api/attendance/leave", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          leaveType: "SICK",
          startDate: dateStr,
          endDate: dateStr,
          days: 1,
          reason: "Red-team concurrency verification",
        }),
      });
      assert.ok(submitRes.status === 200 || submitRes.status === 201, `Leave submit failed: ${submitRes.status}`);
      const submitJson = await submitRes.json();
      const leaveId = submitJson.data.id;

      // Fire 5 simultaneous approval requests
      const approveRes = await Promise.all(
        Array.from({ length: 5 }, () =>
          owner.fetch(`/api/attendance/leave/${leaveId}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "APPROVE" }),
          })
        )
      );

      const successApprovals = approveRes.filter((r) => r.status === 200).length;
      assert.strictEqual(successApprovals, 1, `Expected strictly 1 approval 200, got ${successApprovals}`);

      const afterRow = await prisma.employee.findUnique({ where: { id: qaEmpRow.id } });
      assert.strictEqual(
        afterRow?.sickLeaveUsed,
        beforeUsed + 1,
        `Leave balance double-deducted! Before=${beforeUsed}, After=${afterRow?.sickLeaveUsed}`
      );
    });

    // 9. Batch Settings Persistence & Quote PDF Generation
    await runCheck("14. Batch Settings POST persists to DB and reads back cleanly", async () => {
      const saveRes = await owner.fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          settings: {
            companyName: "Emperor Smart Solutions Verified",
            graceMinutes: "12",
          },
        }),
      });
      assert.strictEqual(saveRes.status, 200);

      const getRes = await owner.fetch("/api/settings");
      assert.strictEqual(getRes.status, 200);
      const getJson = await getRes.json();
      assert.strictEqual(getJson.data.companyName, "Emperor Smart Solutions Verified");
      assert.strictEqual(getJson.data.graceMinutes, "12");

      // Restore original values
      await owner.fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          settings: { companyName: "Emperor Smart Solutions (ESS)", graceMinutes: "15" },
        }),
      });
    });

    await runCheck("15. Server PDF generation returns valid %PDF- binary for Quotes and Attendance reports", async () => {
      const quotesRes = await owner.fetch("/api/quotes");
      const quotesJson = await quotesRes.json();
      assert.ok(quotesJson.success && quotesJson.data.length > 0, "No seeded quote found");
      const quoteId = quotesJson.data[0].id;

      const pdfRes = await owner.fetch(`/api/quotes/${quoteId}/pdf`);
      assert.strictEqual(pdfRes.status, 200, `Quote PDF returned ${pdfRes.status}`);
      assert.ok((pdfRes.headers.get("content-type") || "").includes("application/pdf"));
      const buf = Buffer.from(await pdfRes.arrayBuffer());
      assert.ok(buf.subarray(0, 5).toString("utf8") === "%PDF-", "Quote PDF missing %PDF- magic header");

      const attPdfRes = await owner.fetch("/api/attendance/reports/pdf?range=month");
      assert.strictEqual(attPdfRes.status, 200, `Attendance PDF returned ${attPdfRes.status}`);
      const attBuf = Buffer.from(await attPdfRes.arrayBuffer());
      assert.ok(attBuf.subarray(0, 5).toString("utf8") === "%PDF-", "Attendance PDF missing %PDF- magic header");
    });

    // 10. Auth Brute-Force Rate Limiting
    await runCheck("16. Auth login rate limiting triggers lockout on rapid failed attempts", async () => {
      const attacker = new CookieClient();
      const targetEmail = `bruteforce.target.${Date.now()}@esscompany.com`;
      let sawRateLimitError = false;

      for (let i = 0; i < 12; i++) {
        const csrfRes = await attacker.fetch("/api/auth/csrf");
        const csrfJson = await csrfRes.json();
        const form = new URLSearchParams({
          csrfToken: csrfJson.csrfToken,
          email: targetEmail,
          password: `WrongPass${i}!`,
          callbackUrl: `${API}/login`,
          json: "true",
        });
        const res = await attacker.fetch("/api/auth/callback/credentials", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: form.toString(),
        });
        const bodyText = await res.text();
        const combined = decodeURIComponent(
          `${bodyText} ${res.headers.get("location") || ""}`.replace(/\+/g, " ")
        ).toLowerCase();
        if (res.status === 429 || combined.includes("too many")) {
          sawRateLimitError = true;
          break;
        }
      }

      assert.strictEqual(sawRateLimitError, true, "Expected auth rate limit lockout within 12 rapid attempts");
    });
  } finally {
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal error in red-team suite:", err);
  process.exit(1);
});
