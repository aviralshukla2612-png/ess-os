import { test, expect, APIRequestContext } from "@playwright/test";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "/crmtesting";

async function loginAsOwner(request: APIRequestContext) {
  const csrfRes = await request.get(`${BASE_PATH}/api/auth/csrf`);
  expect(csrfRes.ok()).toBeTruthy();
  const { csrfToken } = await csrfRes.json();

  const loginRes = await request.post(`${BASE_PATH}/api/auth/callback/credentials`, {
    form: {
      csrfToken,
      email: "owner@test.com",
      password: "TestPassword123!",
      callbackUrl: `${BASE_PATH}/owner`,
      json: "true",
    },
  });
  expect(loginRes.ok()).toBeTruthy();

  const sessionRes = await request.get(`${BASE_PATH}/api/auth/session`);
  expect(sessionRes.ok()).toBeTruthy();
  const session = await sessionRes.json();
  expect(session?.user?.email).toBe("owner@test.com");
  expect(session?.user?.role).toBe("OWNER");
}

test.describe("ESS OS — Full-Stack NextAuth & CRM API E2E Suite", () => {
  test("1. Health check endpoint responds 200 OK", async ({ request }) => {
    const res = await request.get(`${BASE_PATH}/api/health`);
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe("ok");
  });

  test("2. Unauthenticated CRM API requests are rejected with 401", async ({ request }) => {
    for (const ep of ["/api/leads", "/api/clients", "/api/projects", "/api/employees", "/api/finance", "/api/audit"]) {
      const res = await request.get(`${BASE_PATH}${ep}`);
      expect(res.status()).toBe(401);
    }
  });

  test("3. Authenticated Owner can create & read leads, clients, quotes, docs, finance, and audit", async ({ request }) => {
    await loginAsOwner(request);

    // Create lead
    const createLeadRes = await request.post(`${BASE_PATH}/api/leads`, {
      data: {
        clientName: "Playwright Automation Corp",
        contactPerson: "E2E Bot",
        email: "e2e@playwright.dev",
        phone: "9999900000",
        projectScope: "Full-Stack Web Platform",
        leadValue: 500000,
        stage: "NEW",
      },
    });
    expect(createLeadRes.ok()).toBeTruthy();
    const createdLead = await createLeadRes.json();
    expect(createdLead.success).toBe(true);
    expect(createdLead.data.clientName).toBe("Playwright Automation Corp");

    // Verify all core read endpoints
    for (const ep of ["/api/leads", "/api/clients", "/api/projects", "/api/employees", "/api/finance", "/api/quotes", "/api/docs", "/api/audit"]) {
      const res = await request.get(`${BASE_PATH}${ep}`);
      expect(res.ok()).toBeTruthy();
      const json = await res.json();
      expect(json.success).toBe(true);
    }

    // Cleanup created lead
    await request.delete(`${BASE_PATH}/api/leads/${createdLead.data.id}`);
  });
});
