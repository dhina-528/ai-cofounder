import { describe, it, expect } from "vitest";
import { computeStartupHealth } from "@/lib/workspace-data/health";

describe("Startup Health Score", () => {
  it("flags missing data instead of fabricating confirmed scores", () => {
    const health = computeStartupHealth({
      onboardingCompleted: false,
      hasProblemStatement: false,
      hasTargetCustomers: false,
      hasBusinessModel: false,
      totalTasks: 0,
      completedTasks: 0,
      blockedTasks: 0,
      overdueTasks: 0,
      milestonesCount: 0,
      completedMilestones: 0,
      intelligenceReportsCount: 0,
      competitorsCount: 0,
      financialRecordsCount: 0,
      leadsCount: 0,
      feedbackCount: 0,
      campaignsCount: 0,
      teamMembersCount: 1,
    });

    const marketDim = health.dimensions.find((d) => d.key === "market_understanding");
    expect(marketDim?.score).toBeNull();
    expect(marketDim?.confidence).toBe("missing");
    expect(health.dataCompletenessPercent).toBeLessThan(30);
  });
});
