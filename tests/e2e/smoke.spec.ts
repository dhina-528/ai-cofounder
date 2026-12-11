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
    await drawer.getByRole("link", { name: linkName, exact: true }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("link", { name: linkName, exact: true })
      .click();
  }
  await expect(page).toHaveURL(new RegExp(`${expectedPath}$`));
}

test.describe("AI Co-Founder smoke suite", () => {
  test("landing page navigates to onboarding wizard and creates a startup workspace", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /turn your raw startup idea into/i })
    ).toBeVisible();

    await page.getByRole("link", { name: /build my 90-day plan/i }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    // Step 1: Core Hypothesis
    await page.getByLabel(/startup or project name/i).fill("PulseOps AI");
    await page
      .getByLabel(/one-line value proposition/i)
      .fill("Automated incident postmortems for engineering teams");
    await page
      .getByLabel(/the painful problem you are solving/i)
      .fill("Teams waste hours stitching Slack threads and metrics after outages.");
    await page.getByRole("button", { name: /continue to target market/i }).click();

    // Step 2: Target Audience & Stage
    await page
      .getByLabel(/ideal customer profile/i)
      .fill("Engineering managers at Series A SaaS startups");
    await page.getByLabel(/current execution stage/i).selectOption("validation");
    await page.getByRole("button", { name: /continue to goals/i }).click();

    // Step 3: Commercial Model & 90-Day Target
    await page
      .getByLabel(/90-day north star metric/i)
      .fill("Onboard 5 paying pilot engineering teams");
    await page
      .getByLabel(/biggest known bottleneck/i)
      .fill("Booking 15-minute discovery calls with VPs of Engineering");
    await page.getByRole("button", { name: /synthesize 90-day plan/i }).click();

    // Step 4: Preview & Redirect to Dashboard
    await expect(
      page.getByRole("heading", { name: /90-day execution matrix synthesized/i })
    ).toBeVisible();
    await expect(page.getByText("PulseOps AI")).toBeVisible();

    await page.getByRole("link", { name: /go to founder dashboard/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "PulseOps AI" })).toBeVisible();
  });

  test("dashboard supports task creation, task toggle, and metric increment", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Synthetix AI" })).toBeVisible();

    // Add a new task
    const newTaskTitle = "Interview 3 engineering leads about QA bottlenecks";
    await page.getByRole("button", { name: /add task/i }).click();
    await page.getByLabel(/new task title/i).fill(newTaskTitle);
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(newTaskTitle)).toBeVisible();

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

  test("navigation across planner, agents, artifacts, knowledge, chat, and login", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/dashboard");

    await navigateViaNavbar(page, isMobile, "Roadmap", "/planner");
    await expect(
      page.getByRole("heading", { name: /startup execution roadmap/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Agents", "/agents");
    await expect(
      page.getByRole("heading", { name: /autonomous co-founder squad/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Artifacts", "/artifacts");
    await expect(
      page.getByRole("heading", { name: /generated deliverables & artifacts/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Knowledge", "/knowledge");
    await expect(
      page.getByRole("heading", { name: /knowledge base & founder clone/i })
    ).toBeVisible();

    await navigateViaNavbar(page, isMobile, "Chat", "/chat");
    await expect(page.getByLabel(/message to ai co-founder/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /clear chat/i })).toBeVisible();

    await page.goto("/login");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: /sign in to ai co-founder/i })
    ).toBeVisible();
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
    await expect(drawer.getByText("Core Workspace")).toBeVisible();

    await drawer
      .getByRole("button", { name: /close workspace sidebar/i })
      .click();
    await expect(drawer).toBeHidden();
  });
});
