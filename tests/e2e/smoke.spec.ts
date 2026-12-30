import { test, expect, Page } from "@playwright/test";

async function navigateViaNavbar(
  page: Page,
  isMobile: boolean,
  linkName: string,
  expectedPath: string
) {
  if (isMobile) {
    await page.getByRole("button", { name: "Toggle navigation menu" }).click();
    const drawer = page.locator("#mobile-nav-drawer");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: new RegExp(`^${linkName}\\b`, "i") }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("link", { name: linkName, exact: true })
      .click();
  }
  await expect(page).toHaveURL(new RegExp(`${expectedPath}$`));
}

test.describe("AI Co-Founder full-stack & 3D smoke suite", () => {
  test("3D landing page supports cofounder selection, voice preview, assistant takeover, and onboarding flow", async ({
    page,
  }) => {
    test.slow();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /your dream cofounder is ready when you are/i })
    ).toBeVisible();

    // Verify 3D canvas backdrop is mounted
    await expect(page.locator("canvas").first()).toBeVisible();

    // Switch cofounder in Hero card
    await page.getByRole("button", { name: /next cofounder/i }).click();
    await expect(
      page.getByRole("heading", { name: "Layla Qur" })
    ).toBeVisible();

    // Click voice preview button
    const hearBtn = page.getByRole("button", { name: /hear layla/i });
    await hearBtn.click();

    // Click an assistant AI in Hero card to trigger site-wide 3D takeover
    const heroCard = page.locator("aside[aria-label='Choose your AI cofounder']");
    await heroCard.getByRole("button", { name: /select kavin assistant/i }).click();
    const heroTakeover = page.getByTestId("assistant-takeover-stage").first();
    await expect(heroTakeover).toBeVisible();
    await expect(heroTakeover).toHaveAttribute("data-active-assistant", "SCOUT");

    // Scroll to #ai-squad-3d and verify project AI assignment + per-assistant animations
    const squadSection = page.locator("#ai-squad-3d");
    await squadSection.scrollIntoViewIfNeeded();
    await expect(
      squadSection.getByRole("heading", { name: /assign your ai team/i })
    ).toBeVisible();

    await squadSection.getByRole("button", { name: /select nila assistant/i }).click();
    await expect(
      squadSection.getByTestId("assistant-takeover-stage")
    ).toHaveAttribute("data-active-assistant", "FINN");

    // Navigate to onboarding with chosen cofounder
    await heroCard.getByRole("link", { name: /choose layla/i }).click();
    await expect(page).toHaveURL(/\/onboarding\?cofounder=layla$/);

    // Step 1: Core Idea & Venture
    await page.getByLabel(/startup or project name/i).fill("PulseOps AI");
    await page
      .getByLabel(/one-line value proposition/i)
      .fill("Automated incident postmortems for engineering teams");
    await page
      .getByLabel(/the painful problem you are solving/i)
      .fill("Teams waste hours stitching Slack threads and metrics after outages.");
    await page.getByRole("button", { name: /continue to target market/i }).click();

    // Step 2: Market, Stage & Business Model
    await page
      .getByLabel(/ideal customer profile/i)
      .fill("Engineering managers at Series A SaaS startups");
    await page.getByLabel(/current execution stage/i).selectOption("validation");
    await page.getByRole("button", { name: /continue to goals/i }).click();

    // Step 3: Founder Profile, AI Assignment & 90-Day Goal
    await page
      .getByLabel(/90-day north star metric/i)
      .fill("Onboard 5 paying pilot engineering teams");
    await page
      .getByLabel(/biggest known bottleneck/i)
      .fill("Booking 15-minute discovery calls with VPs of Engineering");
    await page.getByRole("button", { name: /synthesize 90-day plan/i }).click();

    // Step 4: Synthesized Matrix + Post-Assignment 3D Squad Stage + Redirect to Dashboard
    await expect(
      page.getByRole("heading", { name: /90-day execution matrix synthesized/i })
    ).toBeVisible({ timeout: 45000 });
    await expect(page.getByText("PulseOps AI").first()).toBeVisible();
    await expect(page.getByTestId("squad-assignment-stage")).toBeVisible();

    await page.getByRole("link", { name: /go to founder dashboard/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("h1", { hasText: "PulseOps AI" })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("dashboard supports task creation, task toggle, and metric increment", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page.locator("h1", { hasText: "Synthetix AI" })).toBeVisible();

    // Add a new task
    const newTaskTitle = "Interview 3 engineering leads about QA bottlenecks";
    await page.getByRole("button", { name: /add task/i }).click();
    await page.getByLabel(/new task title/i).fill(newTaskTitle);
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(newTaskTitle).first()).toBeVisible();

    // Toggle task completion
    const markCompleteButtons = page.getByRole("button", {
      name: "Mark task as complete",
    });
    const beforeCompleteCount = await markCompleteButtons.count();
    await markCompleteButtons.first().click();
    await expect(
      page.getByRole("button", { name: "Mark task as complete" })
    ).toHaveCount(beforeCompleteCount - 1);

    // Increment interviews metric
    const interviewButton = page.getByRole("button", {
      name: /increment customer interviews by 1/i,
    });
    const interviewsCount = page.getByTestId("interviews-count");
    await expect(interviewsCount).toHaveText("14");
    await interviewButton.click();
    await expect(interviewsCount).toHaveText("15");
  });

  test("navigation across planner, agents 3D office, artifacts, knowledge, chat, login, and register", async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/dashboard");

    await navigateViaNavbar(page, isMobile, "Roadmap", "/planner");
    await expect(
      page.getByRole("heading", { name: /startup execution roadmap/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Agents", "/agents");
    await expect(
      page.getByRole("heading", { name: /autonomous co-founder squad/i })
    ).toBeVisible();
    await expect(page.getByTestId("assistant-3d-alex").first()).toBeVisible();

    // Open inline AI Assignment stage inside Virtual Office
    await page.getByRole("button", { name: /assign ai co-founders/i }).click();
    await expect(page.getByTestId("squad-assignment-stage")).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Artifacts", "/artifacts");
    await expect(
      page.getByRole("heading", { name: /generated deliverables & artifacts/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Knowledge", "/knowledge");
    await expect(
      page.getByRole("heading", { name: /knowledge base & founder clone/i })
    ).toBeVisible();

    // Expand BYOK & Existing AI Project Importer inside Knowledge
    await page.getByRole("button", { name: /import ai project/i }).first().click();
    await expect(page.getByLabel(/previous ai project notes/i)).toBeVisible();

    await page.goto("/integrations");
    await expect(page).toHaveURL(/\/integrations$/);
    await expect(page.getByLabel("Google Gemini API Key")).toBeVisible();
    await expect(page.getByLabel("OpenAI API Key")).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Chat", "/chat");
    await expect(page.getByLabel(/message to ai co-founder/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /clear chat/i })).toBeVisible();

    await page.goto("/login");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: /sign in to ai co-founder/i })
    ).toBeVisible();

    await page.goto("/register");
    await expect(page).toHaveURL(/\/register$/);
    await expect(
      page.getByRole("heading", { name: /create your founder account/i })
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("launch film section and modal play 5-minute video, seek chapters, show story, and switch to Genie 4 tab", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");

    const launchSection = page.locator("#launch-film");
    await launchSection.scrollIntoViewIfNeeded();
    await expect(
      launchSection.getByRole("heading", { name: /your ai cofounder is here/i })
    ).toBeVisible();

    await launchSection.getByRole("button", { name: /play the 5-minute launch film/i }).click();

    const dialog = page.getByRole("dialog", { name: /the launch film & story/i });
    await expect(dialog).toBeVisible();

    const video = dialog.getByLabel("CoFounder.AI 5-minute launch film");
    await expect(video).toHaveAttribute("src", "/videos/launch-film.mp4");
    await expect(video).toHaveAttribute("poster", "/videos/launch-film-poster.png");
    await expect(video.locator("track")).toHaveAttribute("src", "/videos/launch-film.vtt");

    // Verify full 5-minute duration metadata loads cleanly in Chromium
    await expect
      .poll(
        async () =>
          video.evaluate((el: HTMLVideoElement) =>
            Number.isFinite(el.duration) ? el.duration : 0
          ),
        { timeout: 15000 }
      )
      .toBeGreaterThan(280);

    // Jump to Act III chapter and confirm seek position updates
    await dialog.getByRole("button", { name: /act iii/i }).click();
    await expect
      .poll(
        async () => video.evaluate((el: HTMLVideoElement) => el.currentTime),
        { timeout: 10000 }
      )
      .toBeGreaterThan(95);

    // Verify Launch Story tab and Genie 4 Interactive World tab
    await dialog.getByRole("tab", { name: /launch story/i }).click();
    await expect(dialog.getByText("Zero Equity").first()).toBeVisible();

    await dialog.getByRole("tab", { name: /interactive live world/i }).click();
    await expect(dialog.locator("#launch-panel-world")).toBeVisible();

    await dialog.getByRole("button", { name: /^close$/i }).click();
    await expect(dialog).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test("standalone /launch?act=3 cinema page loads 5-minute video, seeks into Act III, and renders Story & World tabs", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/launch?act=3");

    await expect(
      page.getByRole("heading", { name: /built for momentum/i })
    ).toBeVisible();

    const video = page.getByLabel("CoFounder.AI 5-minute launch film");
    await expect(video).toHaveAttribute("src", "/videos/launch-film.mp4");
    await expect(video).toHaveAttribute("poster", "/videos/launch-film-poster.png");
    await expect(video.locator("track")).toHaveAttribute("src", "/videos/launch-film.vtt");

    // Verify full 5-minute duration metadata loads cleanly
    await expect
      .poll(
        async () =>
          video.evaluate((el: HTMLVideoElement) =>
            Number.isFinite(el.duration) ? el.duration : 0
          ),
        { timeout: 15000 }
      )
      .toBeGreaterThan(280);

    // Verify ?act=3 deep-link sought video into Act III (manifest startSec: 101.06s)
    await expect
      .poll(
        async () => video.evaluate((el: HTMLVideoElement) => el.currentTime),
        { timeout: 10000 }
      )
      .toBeGreaterThan(95);

    await expect(page.getByTestId("active-chapter-narration")).toContainText(/Act III/i);

    // Switch to Launch Story tab and verify manifesto pillars
    await page.getByRole("tab", { name: /launch story/i }).click();
    await expect(page.locator("#launch-page-panel-story")).toBeVisible();
    await expect(page.getByText("Zero Equity").first()).toBeVisible();
    await expect(page.getByText("Zero Drama").first()).toBeVisible();
    await expect(page.getByText("All Execution").first()).toBeVisible();

    // Switch to Interactive Live World (Genie 4) tab
    await page.getByRole("tab", { name: /interactive live world/i }).click();
    await expect(page.locator("#launch-page-panel-world")).toBeVisible();
    await expect(page.getByTestId("genie-world-preview")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("mobile viewport (Pixel 5) toggles workspace sidebar drawer", async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) {
      await page.setViewportSize({ width: 393, height: 851 });
    }

    await page.goto("/dashboard");

    const openTrigger = page.getByRole("button", {
      name: /open workspace sidebar/i,
    });
    await expect(openTrigger).toBeVisible();
    await openTrigger.click();

    const drawer = page.getByRole("dialog", { name: /workspace sidebar/i });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("Working Rooms")).toBeVisible();

    await drawer
      .getByRole("button", { name: /close workspace sidebar/i })
      .click();
    await expect(drawer).toBeHidden();
  });

  test("health probe reports DB telemetry and authenticated workspace falls back cleanly to Demo Mode on 503", async ({
    page,
    isMobile,
  }) => {
    const basicHealth = await page.request.get("/api/health");
    expect(basicHealth.status()).toBe(200);
    expect((await basicHealth.json()).status).toBe("ok");

    const dbHealth = await page.request.get("/api/health?check=db");
    expect(dbHealth.status()).toBe(200);
    const dbBody = await dbHealth.json();
    expect(["connected", "unavailable"]).toContain(dbBody.database);
    expect(["full-stack", "demo-fallback"]).toContain(dbBody.mode);

    const hydrationConsoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("Failed to hydrate authenticated workspace")) {
        hydrationConsoleErrors.push(msg.text());
      }
    });

    // Simulate an active NextAuth JWT session while Postgres returns 503 DATABASE_UNAVAILABLE
    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: { id: "e2e-user-1", name: "Ada Founder", email: "ada@example.com" },
          expires: "2099-01-01T00:00:00.000Z",
        }),
      });
    });

    await page.route("**/api/workspaces", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "PostgreSQL database is currently unavailable. Continuing in offline Demo fallback mode.",
          code: "DATABASE_UNAVAILABLE",
        }),
      });
    });

    await page.goto("/integrations");
    await expect(
      page.getByText(/Database Offline — Demo Mode Active/i)
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /Retry Connection/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Return to Dashboard/i })).toBeVisible();

    if (!isMobile) {
      await expect(page.getByText(/Offline Demo Fallback/i)).toBeVisible();
    }

    await page.getByRole("link", { name: /Return to Dashboard/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("h1", { hasText: "Synthetix AI" })).toBeVisible();
    expect(hydrationConsoleErrors).toEqual([]);

    // Verify /login surfaces offline DB guidance when NextAuth reports database_unavailable
    await page.goto("/login?error=CredentialsSignin&code=database_unavailable");
    await expect(
      page.getByText(/PostgreSQL database is currently offline, so account sign-in is unavailable/i)
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Continue in Live Demo/i })
    ).toBeVisible();
  });
});
