import { describe, it, expect } from "vitest";
import { computeFinancialMetrics } from "@/lib/finance/analytics";

describe("Financial Analytics", () => {
  it("excludes estimates from actual cash, burn rate, and runway", () => {
    const summary = computeFinancialMetrics(
      [
        {
          type: "EXPENSE",
          category: "Cloud",
          amount: 1000,
          occurredAt: new Date("2026-01-10"),
          isRecurring: true,
          isEstimate: false,
        },
        {
          type: "INCOME",
          category: "SaaS MRR",
          amount: 250,
          occurredAt: new Date("2026-01-15"),
          isRecurring: true,
          isEstimate: false,
        },
        {
          type: "INCOME",
          category: "Projected Deal",
          amount: 50000,
          occurredAt: new Date("2026-01-20"),
          isRecurring: false,
          isEstimate: true,
        },
      ],
      10000
    );

    expect(summary.totalActualIncome).toBe(250);
    expect(summary.totalActualExpenses).toBe(1000);
    expect(summary.netActualCashBalance).toBe(9250);
    expect(summary.monthlyBurnRate).toBe(750);
    expect(summary.estimatedRunwayMonths).toBe(12.3);
    expect(summary.mrr).toBe(250);
    expect(summary.arr).toBe(3000);
    expect(summary.hasEstimateData).toBe(true);
  });

  it("returns null burn and runway when no expense data exists", () => {
    const summary = computeFinancialMetrics([], 5000);
    expect(summary.hasActualData).toBe(false);
    expect(summary.monthlyBurnRate).toBeNull();
    expect(summary.estimatedRunwayMonths).toBeNull();
  });
});
