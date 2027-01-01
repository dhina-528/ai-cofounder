export interface HealthDimension {
  key: string;
  label: string;
  score: number | null;
  confidence: "high" | "medium" | "low" | "missing";
  explanation: string;
  missingDataHint?: string;
}

export interface StartupHealthResult {
  overallScore: number;
  readinessScore: number;
  dataCompletenessPercent: number;
  dimensions: HealthDimension[];
}

export function computeStartupHealth(input: {
  onboardingCompleted: boolean;
  hasProblemStatement: boolean;
  hasTargetCustomers: boolean;
  hasBusinessModel: boolean;
  totalTasks: number;
  completedTasks: number;
  blockedTasks: number;
  overdueTasks: number;
  milestonesCount: number;
  completedMilestones: number;
  intelligenceReportsCount: number;
  competitorsCount: number;
  financialRecordsCount: number;
  leadsCount: number;
  feedbackCount: number;
  campaignsCount: number;
  teamMembersCount: number;
}): StartupHealthResult {
  const dimensions: HealthDimension[] = [];

  const prodSignals = [
    input.onboardingCompleted,
    input.hasProblemStatement,
    input.milestonesCount > 0,
  ].filter(Boolean).length;
  dimensions.push({
    key: "product_readiness",
    label: "Product Readiness",
    score:
      prodSignals === 0
        ? null
        : Math.min(
            100,
            Math.round(
              prodSignals * 20 +
                (input.totalTasks > 0
                  ? (input.completedTasks / input.totalTasks) * 40
                  : 0)
            )
          ),
    confidence: prodSignals >= 2 ? "medium" : prodSignals === 1 ? "low" : "missing",
    explanation:
      prodSignals > 0
        ? `Based on ${prodSignals}/3 foundational product definitions and ${input.completedTasks}/${input.totalTasks} completed tasks.`
        : "Insufficient product definition data.",
    missingDataHint: !input.hasProblemStatement
      ? "Complete problem statement in onboarding"
      : undefined,
  });

  const valSignals = input.feedbackCount + input.leadsCount;
  dimensions.push({
    key: "customer_validation",
    label: "Customer Validation",
    score:
      valSignals === 0 && !input.hasTargetCustomers
        ? null
        : Math.min(100, (input.hasTargetCustomers ? 25 : 0) + Math.min(75, valSignals * 10)),
    confidence:
      valSignals >= 5 ? "high" : valSignals > 0 ? "medium" : input.hasTargetCustomers ? "low" : "missing",
    explanation:
      valSignals > 0
        ? `Backed by ${input.feedbackCount} customer feedback entries and ${input.leadsCount} CRM contacts.`
        : input.hasTargetCustomers
        ? "Target customer defined, but no recorded customer interviews or leads yet."
        : "No customer validation evidence recorded.",
    missingDataHint:
      valSignals === 0 ? "Log customer interviews or leads in CRM & Feedback" : undefined,
  });

  const mktSignals = input.intelligenceReportsCount + input.competitorsCount;
  dimensions.push({
    key: "market_understanding",
    label: "Market Understanding",
    score: mktSignals === 0 ? null : Math.min(100, mktSignals * 20),
    confidence: mktSignals >= 3 ? "high" : mktSignals > 0 ? "medium" : "missing",
    explanation:
      mktSignals > 0
        ? `Supported by ${input.intelligenceReportsCount} intelligence reports and ${input.competitorsCount} tracked competitors.`
        : "No market or competitor research reports generated yet.",
    missingDataHint:
      mktSignals === 0 ? "Run SCOUT Market & Competitor Research" : undefined,
  });

  const execScore =
    input.totalTasks === 0
      ? null
      : Math.max(
          0,
          Math.min(
            100,
            Math.round((input.completedTasks / input.totalTasks) * 100) -
              input.blockedTasks * 8 -
              input.overdueTasks * 5
          )
        );
  dimensions.push({
    key: "execution_progress",
    label: "Execution Progress",
    score: execScore,
    confidence: input.totalTasks >= 5 ? "high" : input.totalTasks > 0 ? "medium" : "missing",
    explanation:
      input.totalTasks > 0
        ? `${input.completedTasks}/${input.totalTasks} tasks done, ${input.blockedTasks} blocked, ${input.overdueTasks} overdue.`
        : "No roadmap tasks created yet.",
    missingDataHint: input.totalTasks === 0 ? "Create tasks or generate a 90-day roadmap" : undefined,
  });

  dimensions.push({
    key: "financial_health",
    label: "Financial Health",
    score:
      input.financialRecordsCount === 0 && !input.hasBusinessModel
        ? null
        : Math.min(
            100,
            (input.hasBusinessModel ? 30 : 0) +
              Math.min(70, input.financialRecordsCount * 15)
          ),
    confidence:
      input.financialRecordsCount >= 3
        ? "high"
        : input.financialRecordsCount > 0
        ? "medium"
        : "missing",
    explanation:
      input.financialRecordsCount > 0
        ? `Based on ${input.financialRecordsCount} recorded financial entries.`
        : "No actual income, expense, or budget records entered yet.",
    missingDataHint:
      input.financialRecordsCount === 0
        ? "Record budget, expenses, or revenue in Finance"
        : undefined,
  });

  dimensions.push({
    key: "marketing_readiness",
    label: "Marketing Readiness",
    score: input.campaignsCount === 0 ? null : Math.min(100, 35 + input.campaignsCount * 20),
    confidence: input.campaignsCount >= 2 ? "medium" : input.campaignsCount === 1 ? "low" : "missing",
    explanation:
      input.campaignsCount > 0
        ? `${input.campaignsCount} marketing campaigns configured.`
        : "No marketing campaigns or content plans created yet.",
    missingDataHint:
      input.campaignsCount === 0 ? "Create a GTM or content campaign in Marketing" : undefined,
  });

  dimensions.push({
    key: "team_readiness",
    label: "Team Readiness",
    score:
      input.teamMembersCount <= 1 && !input.onboardingCompleted
        ? null
        : Math.min(100, 40 + Math.min(60, input.teamMembersCount * 20)),
    confidence:
      input.teamMembersCount > 1
        ? "high"
        : input.onboardingCompleted
        ? "low"
        : "missing",
    explanation: `${input.teamMembersCount} workspace member(s) active.`,
    missingDataHint:
      input.teamMembersCount <= 1
        ? "Invite co-founders or collaborators in Settings"
        : undefined,
  });

  const scored = dimensions.filter((d) => d.score !== null);
  const overallScore =
    scored.length > 0
      ? Math.round(scored.reduce((sum, d) => sum + (d.score ?? 0), 0) / scored.length)
      : 0;
  const dataCompletenessPercent = Math.round((scored.length / dimensions.length) * 100);
  const readinessScore = Math.round(overallScore * 0.7 + dataCompletenessPercent * 0.3);

  return {
    overallScore,
    readinessScore,
    dataCompletenessPercent,
    dimensions,
  };
}
