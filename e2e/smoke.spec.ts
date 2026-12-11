import { test, expect } from "@playwright/test";

test.describe("AI Co-Founder Platform Smoke & Auth Gate", () => {
  test("renders landing page and navigation to login/register", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();
    await page.goto("/login");
    await expect(page.getByText("Welcome back, Founder")).toBeVisible();
    await page.goto("/register");
    await expect(page.getByText("Create your founder account")).toBeVisible();
  });

  test("enforces workspace auth gate on protected pages", async ({ page }) => {
    for (const route of ["/dashboard", "/agents", "/planner", "/finance", "/approvals"]) {
      await page.goto(route);
      await expect(page.getByText("Sign in to access your Startup Workspace")).toBeVisible();
    }
  });
});
