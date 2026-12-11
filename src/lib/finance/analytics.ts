export interface FinancialEntry {
  type: "INCOME" | "EXPENSE";
  category: string;
  amount: number;
  occurredAt: Date;
  isRecurring: boolean;
  isEstimate: boolean;
}

export interface FinancialMetricsSummary {
  totalActualIncome: number;
  totalActualExpenses: number;
  netActualCashBalance: number;
  monthlyBurnRate: number | null;
  estimatedRunwayMonths: number | null;
  mrr: number | null;
  arr: number | null;
  hasActualData: boolean;
  hasEstimateData: boolean;
  projections: {
    conservativeMonthlyNet: number | null;
    baseMonthlyNet: number | null;
    optimisticMonthlyNet: number | null;
    isEstimate: true;
  };
}

export function computeFinancialMetrics(
  records: FinancialEntry[],
  startingCash = 0
): FinancialMetricsSummary {
  const actuals = records.filter((r) => !r.isEstimate);
  const estimates = records.filter((r) => r.isEstimate);

  const totalActualIncome = actuals
    .filter((r) => r.type === "INCOME")
    .reduce((s, r) => s + r.amount, 0);

  const totalActualExpenses = actuals
    .filter((r) => r.type === "EXPENSE")
    .reduce((s, r) => s + r.amount, 0);

  const netActualCashBalance = startingCash + totalActualIncome - totalActualExpenses;

  const recurringIncome = actuals
    .filter((r) => r.type === "INCOME" && r.isRecurring)
    .reduce((s, r) => s + r.amount, 0);

  const recurringExpenses = actuals
    .filter((r) => r.type === "EXPENSE" && r.isRecurring)
    .reduce((s, r) => s + r.amount, 0);

  // Use recurring expenses if recorded, otherwise average actual expenses across distinct months
  let monthlyBurnRate: number | null = null;
  if (recurringExpenses > 0) {
    monthlyBurnRate = Math.max(0, recurringExpenses - recurringIncome);
  } else if (totalActualExpenses > 0) {
    const months = new Set(actuals.map((r) => r.occurredAt.toISOString().slice(0, 7)));
    const monthCount = Math.max(1, months.size);
    monthlyBurnRate = Math.max(0, (totalActualExpenses - totalActualIncome) / monthCount);
  }

  const estimatedRunwayMonths =
    monthlyBurnRate !== null && monthlyBurnRate > 0 && netActualCashBalance > 0
      ? Number((netActualCashBalance / monthlyBurnRate).toFixed(1))
      : null;

  const mrr = recurringIncome > 0 ? recurringIncome : null;
  const arr = mrr !== null ? mrr * 12 : null;

  const baseMonthlyNet =
    monthlyBurnRate !== null ? Number((-monthlyBurnRate).toFixed(2)) : null;

  return {
    totalActualIncome: Number(totalActualIncome.toFixed(2)),
    totalActualExpenses: Number(totalActualExpenses.toFixed(2)),
    netActualCashBalance: Number(netActualCashBalance.toFixed(2)),
    monthlyBurnRate: monthlyBurnRate !== null ? Number(monthlyBurnRate.toFixed(2)) : null,
    estimatedRunwayMonths,
    mrr,
    arr,
    hasActualData: actuals.length > 0,
    hasEstimateData: estimates.length > 0,
    projections: {
      conservativeMonthlyNet:
        baseMonthlyNet !== null ? Number((baseMonthlyNet * 1.2).toFixed(2)) : null,
      baseMonthlyNet,
      optimisticMonthlyNet:
        baseMonthlyNet !== null ? Number((baseMonthlyNet * 0.75).toFixed(2)) : null,
      isEstimate: true,
    },
  };
}
