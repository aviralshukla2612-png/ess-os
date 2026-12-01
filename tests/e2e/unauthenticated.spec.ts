import { test, expect } from "@playwright/test";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "/crmtesting";

test.describe("Unauthenticated Access Controls", () => {
  const protectedRoutes = [
    `${BASE_PATH}/owner`,
    `${BASE_PATH}/finance`,
    `${BASE_PATH}/attendance`,
    `${BASE_PATH}/leads`,
    `${BASE_PATH}/clients`,
    `${BASE_PATH}/projects`,
    `${BASE_PATH}/employees`,
  ];

  test("Anonymous user is redirected to login for protected routes", async ({ page }) => {
    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/.*\/login/);
    }
  });

  test("Anonymous user is allowed to access valid client portal token route", async ({ page }) => {
    await page.goto(`${BASE_PATH}/portal/test-portal-token-123`);
    await expect(page).not.toHaveURL(/.*\/login/);
    await expect(page.locator("text=ESS CLIENT PORTAL")).toBeVisible();
    await expect(page.locator("text=Test Project")).toBeVisible();
  });

  test("Anonymous user receives 404 for invalid client portal token", async ({ page }) => {
    const res = await page.goto(`${BASE_PATH}/portal/invalid-token-456`);
    expect(res?.status()).toBe(404);
  });
});
