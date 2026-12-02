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

    // 10. Sales Territory Isolation, RBAC, WON Conversion, Duplicate Detection & Bulk Import
    await runCheck("16. SALES strict territory isolation (clients, websites, projects, private KPIs / null leaderboard)", async () => {
      const salesRep = new CookieClient();
      const sLogin = await salesRep.login("karan.sales@esscompany.com", SEED_PASSWORD);
      assert.strictEqual(sLogin.ok, true, "Sales rep login failed");

      // Owner creates a client + client website outside Karan's territory
      const ownerClientRes = await owner.fetch("/api/clients", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          companyName: "Owner Exclusive Corp",
          email: `owner.excl.${Date.now()}@corp.test`,
          phone: "9898123456",
          contactPerson: "Owner Contact",
          totalBilling: 500000,
        }),
      });
      assert.strictEqual(ownerClientRes.status, 201, `Owner create client failed: ${ownerClientRes.status}`);
      const ownerClientId = (await ownerClientRes.json()).data.id as string;

      const ownerSiteRes = await owner.fetch("/api/client-websites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientName: "Owner Exclusive Web",
          mobileNumber: "9898123456",
          websiteLink: "https://owner-exclusive.example.com",
          price: 75000,
          serverPrice: 12000,
        }),
      });
      assert.strictEqual(ownerSiteRes.status, 201, `Owner create website failed: ${ownerSiteRes.status}`);
      const ownerSiteId = (await ownerSiteRes.json()).data.id as string;

      // SALES cannot read, edit, note, or mint portal token for Owner's client (403)
      const cGet = await salesRep.fetch(`/api/clients/${ownerClientId}`);
      assert.strictEqual(cGet.status, 403, `SALES GET foreign client expected 403, got ${cGet.status}`);
      const cPatch = await salesRep.fetch(`/api/clients/${ownerClientId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes: "IDOR tamper" }),
      });
      assert.strictEqual(cPatch.status, 403, `SALES PATCH foreign client expected 403, got ${cPatch.status}`);
      const cPortal = await salesRep.fetch(`/api/clients/${ownerClientId}/portal-token`, { method: "POST" });
      assert.strictEqual(cPortal.status, 403, `SALES portal-token foreign client expected 403, got ${cPortal.status}`);

      // SALES list of clients excludes Owner Exclusive Corp
      const salesClientsList = await (await salesRep.fetch("/api/clients")).json();
      assert.ok(
        !(salesClientsList.data || []).some((c: any) => c.id === ownerClientId),
        "Foreign client leaked in SALES /api/clients list"
      );

      // SALES cannot read Owner's website (403) and list excludes it
      const wGet = await salesRep.fetch(`/api/client-websites/${ownerSiteId}`);
      assert.strictEqual(wGet.status, 403, `SALES GET foreign website expected 403, got ${wGet.status}`);
      const salesSitesList = await (await salesRep.fetch("/api/client-websites")).json();
      assert.ok(
        !(salesSitesList.data || []).some((w: any) => w.id === ownerSiteId),
        "Foreign website leaked in SALES /api/client-websites list"
      );

      // Sales overview is PERSONAL with teamLeaderboard === null for SALES, COMPANY with leaderboard for OWNER
      const salesOv = await (await salesRep.fetch("/api/sales/overview")).json();
      assert.strictEqual(salesOv.success, true);
      assert.strictEqual(salesOv.data.scope, "PERSONAL");
      assert.strictEqual(salesOv.data.teamLeaderboard, null, "SALES received teamLeaderboard!");

      const ownerOv = await (await owner.fetch("/api/sales/overview")).json();
      assert.strictEqual(ownerOv.success, true);
      assert.strictEqual(ownerOv.data.scope, "COMPANY");
      assert.ok(Array.isArray(ownerOv.data.teamLeaderboard), "OWNER missing teamLeaderboard");

      // Cleanup
      await owner.fetch(`/api/client-websites/${ownerSiteId}`, { method: "DELETE" });
      await owner.fetch(`/api/clients/${ownerClientId}`, { method: "DELETE" });
    });

    await runCheck("17. WON lead conversion succeeds atomically, links quotes, returns portalToken, and is idempotent", async () => {
      const salesRep = new CookieClient();
      assert.strictEqual((await salesRep.login("karan.sales@esscompany.com", SEED_PASSWORD)).ok, true);

      const uniquePhone = `98${String(Date.now()).slice(-8)}`;
      const createLeadRes = await salesRep.fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientName: "Kanban Won Conversion Pvt Ltd",
          contactPerson: "Aarav Mehta",
          phone: uniquePhone,
          email: `aarav.${Date.now()}@kanbanwon.test`,
          source: "REFERRAL",
          projectScope: "B2B SaaS Platform",
          leadValue: 450000,
          leadPriority: "HOT",
        }),
      });
      assert.strictEqual(createLeadRes.status, 201, `Create lead failed: ${createLeadRes.status}`);
      const leadId = (await createLeadRes.json()).data.id as string;

      // Create a linked Quote and mark it SENT (auto-advances lead to PROPOSAL), then ACCEPTED
      const qRes = await salesRep.fetch("/api/quotes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          leadId,
          clientName: "Kanban Won Conversion Pvt Ltd",
          title: "Phase 1 SaaS Proposal",
          taxRate: 18,
          items: [{ description: "Core Platform", qty: 1, rate: 400000 }],
        }),
      });
      assert.strictEqual(qRes.status, 201, `Create quote failed: ${qRes.status}`);
      const quoteId = (await qRes.json()).data.id as string;

      const sentRes = await salesRep.fetch(`/api/quotes/${quoteId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "SENT" }),
      });
      assert.strictEqual(sentRes.status, 200);

      // SALES cannot delete a non-DRAFT quote (403)
      const delSentQuote = await salesRep.fetch(`/api/quotes/${quoteId}`, { method: "DELETE" });
      assert.strictEqual(delSentQuote.status, 403, `SALES deleting SENT quote expected 403, got ${delSentQuote.status}`);

      // SALES cannot hard-delete leads (403)
      const delLeadBySales = await salesRep.fetch(`/api/leads/${leadId}`, { method: "DELETE" });
      assert.strictEqual(delLeadBySales.status, 403, `SALES hard-deleting lead expected 403, got ${delLeadBySales.status}`);

      // Drag lead to WON first (previously caused conversion to fail!)
      const moveWon = await salesRep.fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stage: "WON" }),
      });
      assert.strictEqual(moveWon.status, 200);

      // Convert WON lead -> must succeed, link quote, return portalToken
      const conv1 = await salesRep.fetch(`/api/leads/${leadId}/convert`, { method: "POST" });
      assert.strictEqual(conv1.status, 200, `WON lead conversion failed: ${conv1.status}`);
      const conv1Json = await conv1.json();
      assert.strictEqual(conv1Json.success, true);
      assert.strictEqual(conv1Json.alreadyConverted, false);
      assert.ok(conv1Json.data.client?.id, "Missing client id");
      assert.ok(conv1Json.data.project?.id, "Missing project id");
      assert.ok(conv1Json.data.portalToken, "Missing portalToken");

      // Verify quote was automatically linked to the newly created client
      const quoteDb = await prisma.quote.findUnique({ where: { id: quoteId } });
      assert.strictEqual(quoteDb?.clientId, conv1Json.data.client.id, "Quote not linked to converted client");

      // Repeat conversion must be idempotent (no duplicate client!)
      const conv2 = await salesRep.fetch(`/api/leads/${leadId}/convert`, { method: "POST" });
      assert.strictEqual(conv2.status, 200);
      const conv2Json = await conv2.json();
      assert.strictEqual(conv2Json.alreadyConverted, true);
      assert.strictEqual(conv2Json.data.client?.id, conv1Json.data.client.id);
    });

    await runCheck("18. Duplicate lead detection (409) & transactional CSV bulk import deduplication", async () => {
      const dupPhone = `97${String(Date.now()).slice(-8)}`;
      const dupEmail = `dup.${Date.now()}@ess.test`;

      const first = await owner.fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientName: "Primary Lead Co",
          contactPerson: "Nikhil Joshi",
          phone: dupPhone,
          email: dupEmail,
          projectScope: "ERP Integration",
          leadValue: 200000,
        }),
      });
      assert.strictEqual(first.status, 201);

      const second = await owner.fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientName: "Duplicate Lead Co",
          contactPerson: "Nikhil Joshi",
          phone: dupPhone,
          email: dupEmail,
          projectScope: "ERP Integration",
          leadValue: 200000,
        }),
      });
      assert.strictEqual(second.status, 409, `Expected 409 DUPLICATE_LEAD, got ${second.status}`);
      const secondJson = await second.json();
      assert.strictEqual(secondJson.code, "DUPLICATE_LEAD");

      const importPhone = `96${String(Date.now()).slice(-8)}`;
      const impRes = await owner.fetch("/api/leads/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          leads: [
            { Company: "Dup Row", "Contact Person": "Dup", Phone: dupPhone, Email: dupEmail, Value: 100000 },
            { Company: "Fresh CSV Co", "Contact Person": "Riya Shah", Phone: importPhone, Email: `riya.${Date.now()}@csv.test`, Source: "LINKEDIN", Value: 300000 },
            { Company: "IntraBatch Dup", "Contact Person": "Riya Dup", Phone: importPhone, Value: 100000 },
          ],
        }),
      });
      assert.strictEqual(impRes.status, 201, `Bulk import expected 201, got ${impRes.status}`);
      const impJson = await impRes.json();
      assert.strictEqual(impJson.data.importedCount, 1, `Expected 1 imported, got ${impJson.data.importedCount}`);
      assert.strictEqual(impJson.data.skippedDuplicates, 2, `Expected 2 skipped duplicates, got ${impJson.data.skippedDuplicates}`);
    });

    await runCheck("19. SUB_ADMIN without 'leads' module is blocked from /api/sales/overview (403) and /sales (redirect)", async () => {
      const subNoLeadsEmail = `subadmin.noleads.${Date.now()}@esscompany.com`;
      const createRes = await owner.fetch("/api/employees", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "SubAdmin NoLeads",
          email: subNoLeadsEmail,
          password: SEED_PASSWORD,
          designation: "HR Coordinator",
          role: "SUB_ADMIN",
          subAdminPermissions: ["attendance"],
        }),
      });
      assert.strictEqual(createRes.status, 201);
      const subEmpId = (await createRes.json()).data.id as string;

      const subNoLeads = new CookieClient();
      assert.strictEqual((await subNoLeads.login(subNoLeadsEmail, SEED_PASSWORD)).ok, true);

      const apiRes = await subNoLeads.fetch("/api/sales/overview");
      assert.strictEqual(apiRes.status, 403, `SUB_ADMIN without leads on /api/sales/overview expected 403, got ${apiRes.status}`);

      const pageRes = await subNoLeads.fetch("/sales");
      assert.ok([302, 307, 308].includes(pageRes.status), `SUB_ADMIN without leads on /sales expected redirect, got ${pageRes.status}`);

      await owner.fetch(`/api/employees/${subEmpId}`, { method: "DELETE" });
    });

    // 11. Early Punch-Out Freeze, Client Portal Confidentiality & Governance, Invoice Ledger & Access Guards
    await runCheck("20. Early punch-out freezes clock (PUNCH_OUT_PENDING), blocks breaks (409), supports withdraw, reject with reason & approve", async () => {
      const devEmpRow = await prisma.employee.findFirst({ where: { employeeIdCode: "EMP-002" } });
      assert.ok(devEmpRow);

      // Start fresh shift for Dev employee
      await prisma.employeeStatusEvent.deleteMany({ where: { employeeId: devEmpRow.id } });
      await prisma.attendance.deleteMany({ where: { employeeId: devEmpRow.id } });

      const ci = await devEmp.fetch("/api/attendance/check-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.strictEqual(ci.status, 200, `Dev check-in failed: ${ci.status}`);

      // Request early punch-out -> freezes clock
      const req1 = await devEmp.fetch("/api/attendance/punch-out-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Medical appointment verification" }),
      });
      assert.strictEqual(req1.status, 200, `Punch-out request failed: ${req1.status}`);
      const req1Json = await req1.json();
      const attId = req1Json.data.id as string;

      // Status must be PUNCH_OUT_PENDING and breaks must be rejected with 409
      const st1 = (await (await devEmp.fetch("/api/attendance/status")).json()).data;
      assert.strictEqual(st1.status, "PUNCH_OUT_PENDING", `Expected PUNCH_OUT_PENDING, got ${st1.status}`);
      assert.ok(st1.punchOutRequestedAt, "Missing punchOutRequestedAt");

      const brkBlocked = await devEmp.fetch("/api/attendance/breaks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "START", breakType: "TEA" }),
      });
      assert.strictEqual(brkBlocked.status, 409, `Break during pending punch-out expected 409, got ${brkBlocked.status}`);

      // Withdraw request via DELETE -> resumes WORKING
      const withdraw = await devEmp.fetch("/api/attendance/punch-out-request", { method: "DELETE" });
      assert.strictEqual(withdraw.status, 200, `Withdraw punch-out request failed: ${withdraw.status}`);
      const stAfterWithdraw = (await (await devEmp.fetch("/api/attendance/status")).json()).data;
      assert.strictEqual(stAfterWithdraw.status, "WORKING", `Expected WORKING after withdraw, got ${stAfterWithdraw.status}`);

      // Re-submit and have Owner REJECT with reason -> clears stale punchOutReason, stores rejectionReason, resumes WORKING
      const req2 = await devEmp.fetch("/api/attendance/punch-out-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Second early leave request" }),
      });
      assert.strictEqual(req2.status, 200);

      const rejRes = await owner.fetch("/api/attendance/admin/approve-punch-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attendanceId: attId,
          action: "REJECT",
          rejectionReason: "Client demo scheduled at 5:30 PM",
        }),
      });
      assert.strictEqual(rejRes.status, 200, `Reject punch-out failed: ${rejRes.status}`);

      const stAfterReject = (await (await devEmp.fetch("/api/attendance/status")).json()).data;
      assert.strictEqual(stAfterReject.status, "WORKING");
      assert.strictEqual(stAfterReject.punchOutRejectionReason, "Client demo scheduled at 5:30 PM");
      assert.strictEqual(stAfterReject.punchOutReason, null);

      // Re-submit and APPROVE -> closes shift cleanly with non-negative totalMinutes
      const req3 = await devEmp.fetch("/api/attendance/punch-out-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Approved early departure" }),
      });
      assert.strictEqual(req3.status, 200);

      const appRes = await owner.fetch("/api/attendance/admin/approve-punch-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attendanceId: attId, action: "APPROVE" }),
      });
      assert.strictEqual(appRes.status, 200, `Approve punch-out failed: ${appRes.status}`);
      const attRow = await prisma.attendance.findUnique({ where: { id: attId } });
      assert.ok(attRow?.punchOut, "Attendance punchOut not recorded on approval");
      assert.ok((attRow?.totalMinutes ?? -1) >= 0, `Invalid negative totalMinutes: ${attRow?.totalMinutes}`);
    });

    await runCheck("21. Daily updates default to INTERNAL and NEVER leak to public /portal/[token]", async () => {
      const seededProject = await prisma.project.findFirst({ where: { projectNumber: "PRJ-2026-001" } });
      assert.ok(seededProject, "Seeded project PRJ-2026-001 missing");

      const secretMarker = `INTERNAL_CONFIDENTIAL_${Date.now()}`;
      const visibleMarker = `CLIENT_SHARED_${Date.now()}`;

      // Post internal update (default visibility)
      const u1 = await devEmp.fetch("/api/daily-updates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: seededProject.id,
          title: "Internal Refactoring Note",
          content: secretMarker,
        }),
      });
      assert.strictEqual(u1.status, 201, `Internal daily update failed: ${u1.status}`);
      const u1Json = await u1.json();
      assert.strictEqual(u1Json.data.visibility, "INTERNAL", `Default visibility must be INTERNAL, got ${u1Json.data.visibility}`);

      // Post explicitly shared client update
      const u2 = await devEmp.fetch("/api/daily-updates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: seededProject.id,
          title: "Client Staging Milestone Ready",
          content: visibleMarker,
          visibility: "CLIENT_VISIBLE",
        }),
      });
      assert.strictEqual(u2.status, 201);

      const activeTok = await prisma.clientPortalToken.findFirst({
        where: { projectId: seededProject.id, isActive: true, expiresAt: { gt: new Date() } },
      });
      assert.ok(activeTok, "Active portal token for PRJ-2026-001 missing");

      const portalRes = await anon.fetch(`/portal/${activeTok.token}`);
      assert.strictEqual(portalRes.status, 200, `Portal page returned ${portalRes.status}`);
      const html = await portalRes.text();
      assert.ok(!html.includes(secretMarker), "CONFIDENTIALITY LEAK: Internal daily update appeared in Client Portal HTML!");
      assert.ok(html.includes(visibleMarker), "Expected CLIENT_VISIBLE update to appear in Client Portal HTML");
    });

    await runCheck("22. Dispute-proof digital sign-off (SOW + Change Request) writes SHA-256 ClientApproval & atomically updates contractValue", async () => {
      const seededProject = await prisma.project.findFirst({
        where: { projectNumber: "PRJ-2026-001" },
        include: { portalTokens: { where: { isActive: true }, take: 1 } },
      });
      assert.ok(seededProject && seededProject.portalTokens[0], "Seeded project or token missing");
      const tok = seededProject.portalTokens[0].token;
      const beforeContract = seededProject.contractValue;

      // Create a fresh client-visible SOW doc & a Change Request awaiting client approval
      const docRes = await owner.fetch("/api/docs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: seededProject.id,
          title: `RedTeam SOW Verification ${Date.now()}`,
          docType: "SCOPE_OF_WORK",
          visibility: "CLIENT_VISIBLE",
          approvalStatus: "PENDING_APPROVAL",
          content: "# Baseline Scope\n- Included: Core Checkout\n- Excluded: ERP Sync",
        }),
      });
      assert.strictEqual(docRes.status, 201, `Create SOW failed: ${docRes.status}`);
      const sowDocId = (await docRes.json()).data.id as string;

      const crRes = await owner.fetch(`/api/projects/${seededProject.id}/change-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          requestedBy: "Client CTO",
          source: "CLIENT",
          originalRequirement: "Standard email notifications",
          requestedChange: "Add WhatsApp Business order notifications",
          costImpactAmount: 35000,
          timelineImpactDays: 4,
          status: "PENDING_CLIENT_APPROVAL",
        }),
      });
      assert.strictEqual(crRes.status, 201, `Create CR failed: ${crRes.status}`);
      const crId = (await crRes.json()).data.id as string;

      // Sign SOW via public portal endpoint
      const sowSign = await anon.fetch(`/api/portal/${tok}/approvals`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entityType: "SOW_DOCUMENT",
          entityId: sowDocId,
          decision: "APPROVED",
          signerName: "Vikram Desai",
          signerEmail: "vikram@abcretail.example",
          confirmed: true,
        }),
      });
      assert.strictEqual(sowSign.status, 201, `SOW digital sign-off failed: ${sowSign.status}`);
      const sowSignJson = await sowSign.json();
      assert.ok(
        typeof sowSignJson.data.contentSha256 === "string" && sowSignJson.data.contentSha256.length === 64,
        "Expected 64-char SHA-256 contentSha256"
      );

      // Client-signed SOW cannot be deleted (409)
      const delSignedDoc = await owner.fetch(`/api/docs/${sowDocId}`, { method: "DELETE" });
      assert.strictEqual(delSignedDoc.status, 409, `Deleting signed SOW expected 409, got ${delSignedDoc.status}`);

      // Approve CR via public portal endpoint -> atomically increments Project.contractValue by +35000
      const crSign = await anon.fetch(`/api/portal/${tok}/approvals`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entityType: "CHANGE_REQUEST",
          entityId: crId,
          decision: "APPROVED",
          signerName: "Vikram Desai",
          signerEmail: "vikram@abcretail.example",
          confirmed: true,
        }),
      });
      assert.strictEqual(crSign.status, 201, `CR digital approval failed: ${crSign.status}`);

      const afterProj = await prisma.project.findUnique({ where: { id: seededProject.id } });
      assert.strictEqual(
        afterProj?.contractValue,
        beforeContract + 35000,
        `Contract value did not sync! Before=${beforeContract}, After=${afterProj?.contractValue}`
      );

      // Repeat CR approval must be blocked (409)
      const dupCrSign = await anon.fetch(`/api/portal/${tok}/approvals`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entityType: "CHANGE_REQUEST",
          entityId: crId,
          decision: "APPROVED",
          signerName: "Vikram Desai",
          signerEmail: "vikram@abcretail.example",
          confirmed: true,
        }),
      });
      assert.strictEqual(dupCrSign.status, 409, `Duplicate CR approval expected 409, got ${dupCrSign.status}`);
    });

    await runCheck("23. Portal token revocation invalidates access immediately; Invoice & Governance PDFs return %PDF- and block cross-client IDOR", async () => {
      const seededProject = await prisma.project.findFirst({ where: { projectNumber: "PRJ-2026-001" } });
      assert.ok(seededProject);

      // Governance Dossier PDF (internal owner)
      const govPdf = await owner.fetch(`/api/projects/${seededProject.id}/governance-pdf`);
      assert.strictEqual(govPdf.status, 200, `Governance PDF failed: ${govPdf.status}`);
      const govBuf = Buffer.from(await govPdf.arrayBuffer());
      assert.strictEqual(govBuf.subarray(0, 5).toString("utf8"), "%PDF-", "Governance PDF missing %PDF- header");

      // Invoice PDF (internal owner)
      const inv = await prisma.invoice.findFirst({ where: { projectId: seededProject.id } });
      assert.ok(inv, "Seeded invoice missing");
      const invPdf = await owner.fetch(`/api/finance/${inv.id}/pdf`);
      assert.strictEqual(invPdf.status, 200, `Invoice PDF failed: ${invPdf.status}`);
      const invBuf = Buffer.from(await invPdf.arrayBuffer());
      assert.strictEqual(invBuf.subarray(0, 5).toString("utf8"), "%PDF-", "Invoice PDF missing %PDF- header");

      // Issue a dedicated temporary portal token without revoking existing seeded token
      const mintRes = await owner.fetch(`/api/clients/${seededProject.clientId}/portal-token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: seededProject.id, revokeExisting: false, label: "Temp Test Link" }),
      });
      assert.strictEqual(mintRes.status, 201, `Mint portal token failed: ${mintRes.status}`);
      const mintJson = await mintRes.json();
      const tempToken = mintJson.data.token as string;
      const tempTokenId = mintJson.data.id as string;

      // Portal Invoice PDF works for own invoice, rejects foreign/nonexistent invoice (404)
      const pInvPdf = await anon.fetch(`/api/portal/${tempToken}/invoices/${inv.id}/pdf`);
      assert.strictEqual(pInvPdf.status, 200, `Portal invoice PDF failed: ${pInvPdf.status}`);
      const foreignInvPdf = await anon.fetch(`/api/portal/${tempToken}/invoices/nonexistent-foreign-id/pdf`);
      assert.strictEqual(foreignInvPdf.status, 404, `Foreign invoice via portal expected 404, got ${foreignInvPdf.status}`);

      // Revoke token -> immediate 404 on portal API
      const revRes = await owner.fetch(
        `/api/clients/${seededProject.clientId}/portal-token?tokenId=${encodeURIComponent(tempTokenId)}`,
        { method: "DELETE" }
      );
      assert.strictEqual(revRes.status, 200, `Revoke token failed: ${revRes.status}`);

      const revokedAccess = await anon.fetch(`/api/portal/${tempToken}/invoices/${inv.id}/pdf`);
      assert.strictEqual(revokedAccess.status, 404, `Revoked token expected 404, got ${revokedAccess.status}`);
    });

    await runCheck("24. Canonical client ledger stays exact across invoice create, partial payment & cancellation (zero drift)", async () => {
      const ledgerClientRes = await owner.fetch("/api/clients", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          companyName: `Ledger Verify Corp ${Date.now()}`,
          email: `ledger.${Date.now()}@verify.test`,
          phone: "9811223344",
          contactPerson: "Rohan Ledger",
          totalBilling: 0,
        }),
      });
      assert.strictEqual(ledgerClientRes.status, 201);
      const clientId = (await ledgerClientRes.json()).data.id as string;

      const projRes = await owner.fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Ledger Test Build",
          clientId,
          contractValue: 200000,
        }),
      });
      assert.strictEqual(projRes.status, 201);
      const projectId = (await projRes.json()).data.id as string;

      // Create ₹100,000 + 18% GST = ₹118,000 invoice
      const invRes = await owner.fetch("/api/finance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId,
          title: "Milestone 1",
          amount: 100000,
          taxRate: 18,
          dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().split("T")[0],
        }),
      });
      assert.strictEqual(invRes.status, 201);
      const invoiceId = (await invRes.json()).data.id as string;

      let cRow = await prisma.client.findUnique({ where: { id: clientId } });
      assert.strictEqual(cRow?.totalBusiness, 118000);
      assert.strictEqual(cRow?.outstandingBalance, 118000);

      // Record partial payment of ₹50,000
      const partRes = await owner.fetch(`/api/finance/${invoiceId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paidAmount: 50000, paymentMethod: "UPI", transactionReference: "UTRTEST01" }),
      });
      assert.strictEqual(partRes.status, 200);
      assert.strictEqual((await partRes.json()).data.status, "PARTIALLY_PAID");

      cRow = await prisma.client.findUnique({ where: { id: clientId } });
      assert.strictEqual(cRow?.totalBusiness, 118000);
      assert.strictEqual(cRow?.outstandingBalance, 68000);

      // Cancel invoice -> client billed & outstanding both drop cleanly to 0
      const cancRes = await owner.fetch(`/api/finance/${invoiceId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      assert.strictEqual(cancRes.status, 200);

      cRow = await prisma.client.findUnique({ where: { id: clientId } });
      assert.strictEqual(cRow?.totalBusiness, 0);
      assert.strictEqual(cRow?.outstandingBalance, 0);
    });

    await runCheck("25. SALES blocked (403) from foreign GET /api/projects/[id] and Owner-only /api/exceptions", async () => {
      const salesRep = new CookieClient();
      assert.strictEqual((await salesRep.login("karan.sales@esscompany.com", SEED_PASSWORD)).ok, true);

      const excRes = await salesRep.fetch("/api/exceptions");
      assert.strictEqual(excRes.status, 403, `SALES on /api/exceptions expected 403, got ${excRes.status}`);

      // Seeded PRJ-2026-001 belongs to Owner's client (Client ABC)
      const ownerProject = await prisma.project.findFirst({ where: { projectNumber: "PRJ-2026-001" } });
      assert.ok(ownerProject);
      const foreignProj = await salesRep.fetch(`/api/projects/${ownerProject.id}`);
      assert.strictEqual(foreignProj.status, 403, `SALES on foreign project expected 403, got ${foreignProj.status}`);
    });

    // 12. Auth Brute-Force Rate Limiting
    await runCheck("26. Auth login rate limiting triggers lockout on rapid failed attempts", async () => {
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
