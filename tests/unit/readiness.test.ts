import { describe, expect, it } from "vitest";
import { computeEvidenceReadiness, computeRunwayDiagnosis } from "@/lib/readiness";
import { workspaceUpdateSchema } from "@/lib/validation";
import type { StartupProject } from "@/types/startup";
import type { Task } from "@/types/task";

function sampleProject(overrides?: Partial<StartupProject>): StartupProject {
  return {
    id: "sp-1",
    name: "Acme",
    tagline: "AI Workflow",
    targetMarket: "B2B",
    stage: "validation",
    progressPercent: 50,
    readinessScore: 60,
    currentWeeklyGoal: "Run calls",
    createdAt: "2026-10-01",
    updatedAt: "2026-10-10",
    founder: { name: "Alex", role: "Founder" },
    metrics: {
      interviewsCompleted: 12,
      waitlistCount: 200,
      mvpProgress: 60,
      tasksRemainingThisWeek: 2,
    },
    financials: {
      cashOnHand: 60000,
      monthlyBurn: 5000,
      monthlyRevenue: 1500,
      monthlyGrowthPercent: 15,
    },
    blockers: [],
    ...overrides,
  };
}

describe("Evidence Readiness & RunwayCard Modeling", () => {
  it("computes 5-pillar evidence readiness accurately", () => {
    const tasks: Task[] = [
      {
        id: "t1",
        title: "Ship MVP",
        status: "completed",
        priority: "high",
        category: "product",
        dueDate: "Today",
      },
      {
        id: "t2",
        title: "Interview customer",
        status: "todo",
        priority: "medium",
        category: "validation",
        dueDate: "Tomorrow",
      },
    ];
    const report = computeEvidenceReadiness(sampleProject(), tasks, []);
    expect(report.totalScore).toBeGreaterThanOrEqual(60);
    expect(report.confidenceLabel).toBe("Validated Wedge");
    expect(report.pillars).toHaveLength(5);
  });

  it("diagnoses Default Alive when revenue growth reaches breakeven before cash runs out", () => {
    const diag = computeRunwayDiagnosis({
      cashOnHand: 60000,
      monthlyBurn: 5000,
      monthlyRevenue: 2000,
      monthlyGrowthPercent: 20,
    });
    expect(diag.netMonthlyBurn).toBe(3000);
    expect(diag.runwayMonths).toBe(20);
    expect(diag.status).toBe("Default Alive");
    expect(diag.monthsToBreakeven).toBeGreaterThan(0);
  });

  it("validates workspaceUpdateSchema financials payload", () => {
    const ok = workspaceUpdateSchema.safeParse({
      financials: {
        cashOnHand: 50000,
        monthlyBurn: 4000,
        monthlyRevenue: 500,
        monthlyGrowthPercent: 10,
      },
    });
    expect(ok.success).toBe(true);

    const bad = workspaceUpdateSchema.safeParse({
      financials: {
        cashOnHand: -100,
        monthlyBurn: 4000,
        monthlyRevenue: 500,
        monthlyGrowthPercent: 10,
      },
    });
    expect(bad.success).toBe(false);
  });
});
