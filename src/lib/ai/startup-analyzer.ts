import { z } from "zod";
import type { ByokKeyOverrides } from "@/lib/ai/byok";
import {
  generateStructuredWithRouting,
  getProviderStatus,
} from "@/lib/ai/providers";
import { taskCategoryEnum, taskPriorityEnum } from "@/lib/validation";
import type {
  OnboardingFormValues,
  StartupStage,
  TailoredStartupAnalysis,
  TailoredTaskPlan,
} from "@/types/startup";

export const tailoredMilestoneSchema = z.object({
  month: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  monthName: z.string().trim().min(3).max(120),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(1000),
  metricTarget: z.string().trim().min(3).max(300),
  keyDeliverables: z.array(z.string().trim().min(3).max(250)).min(2).max(5),
});

export const tailoredTaskSchema = z.object({
  tempId: z.string().trim().min(1).max(40),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(1200).default(""),
  priority: taskPriorityEnum.default("high"),
  category: taskCategoryEnum.default("validation"),
  milestoneMonth: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  dueDate: z.string().trim().min(1).max(60).default("This Week"),
  estimatedHours: z.number().min(0.5).max(80).default(2),
  dependsOnTempIds: z.array(z.string().trim().min(1).max(40)).max(5).default([]),
  aiCoFounderTip: z.string().trim().max(500).default(""),
});

export const tailoredBlockerSchema = z.object({
  title: z.string().trim().min(3).max(180),
  severity: z.enum(["low", "medium", "high"]).default("medium"),
  suggestedAction: z.string().trim().min(5).max(500),
});

export const tailoredPricingTierSchema = z.object({
  name: z.string().trim().min(1).max(80),
  price: z.string().trim().min(1).max(80),
  features: z.string().trim().min(3).max(400),
});

export const tailoredOrgKnowledgeSchema = z.object({
  companyIdentity: z.string().trim().min(5).max(600),
  brandVoice: z.string().trim().min(3).max(400),
  valueProposition: z.string().trim().min(5).max(600),
  targetICP: z.string().trim().min(5).max(600),
  elevatorPitch: z.string().trim().min(10).max(800),
  pricingTiers: z.array(tailoredPricingTierSchema).min(1).max(4),
});

export const tailoredCompetitorHypothesisSchema = z.object({
  name: z.string().trim().min(1).max(120),
  weakness: z.string().trim().min(3).max(400),
  ourAdvantage: z.string().trim().min(3).max(400),
});

export const startupAnalysisOutputSchema = z.object({
  executiveDiagnosis: z.string().trim().min(20).max(1800),
  calibratedReadinessScore: z.number().min(15).max(85),
  recommendedStageAssessment: z.string().trim().min(3).max(400),
  strengths: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  keyRisks: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  unverifiedAssumptions: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  evidenceGaps: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  weeklyGoal: z.string().trim().min(5).max(300),
  milestones: z.array(tailoredMilestoneSchema).length(3),
  tasks: z.array(tailoredTaskSchema).min(6).max(8),
  blockers: z.array(tailoredBlockerSchema).min(1).max(3),
  orgKnowledge: tailoredOrgKnowledgeSchema,
  competitorHypotheses: z.array(tailoredCompetitorHypothesisSchema).min(1).max(5),
});

export type StartupAnalysisLlmOutput = z.infer<typeof startupAnalysisOutputSchema>;

function clampReadinessScore(score: number): number {
  return Math.round(Math.min(85, Math.max(15, score)));
}

function hasMeaningfulTraction(traction?: string): boolean {
  if (!traction) return false;
  const normalized = traction.trim().toLowerCase();
  if (!normalized) return false;
  if (/^(none|n\/a|na|zero|0|nothing|pre-revenue|prelaunch|pre-launch|not yet)$/.test(normalized)) {
    return false;
  }
  return normalized.length >= 4;
}

function sanitizeTaskDependencies(tasks: TailoredTaskPlan[]): TailoredTaskPlan[] {
  const byId = new Map(tasks.map((t) => [t.tempId, t]));
  const sanitized = tasks.map((t) => ({
    ...t,
    dependsOnTempIds: t.dependsOnTempIds.filter(
      (dep) => dep !== t.tempId && byId.has(dep)
    ),
  }));

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: TailoredTaskPlan[] = [];
  const taskMap = new Map(sanitized.map((t) => [t.tempId, t]));

  function visit(task: TailoredTaskPlan) {
    if (visited.has(task.tempId)) return;
    if (visiting.has(task.tempId)) return;
    visiting.add(task.tempId);
    for (const depId of task.dependsOnTempIds) {
      const dep = taskMap.get(depId);
      if (dep) visit(dep);
    }
    visiting.delete(task.tempId);
    visited.add(task.tempId);
    ordered.push(task);
  }

  for (const task of sanitized) {
    visit(task);
  }

  return ordered;
}

function baseScoreForStage(stage: StartupStage): number {
  switch (stage) {
    case "ideation":
      return 24;
    case "validation":
      return 36;
    case "mvp":
      return 48;
    case "launch":
      return 62;
    case "growth":
      return 72;
  }
}

export function buildHeuristicStartupAnalysis(
  input: OnboardingFormValues
): TailoredStartupAnalysis {
  const name = input.name.trim() || "Untitled Startup";
  const tagline = input.tagline.trim() || "Core value proposition";
  const description = input.description.trim();
  const targetAudience = input.targetAudience.trim() || "target buyers";
  const monetization = input.monetization.trim();
  const primaryGoal90Days =
    input.primaryGoal90Days.trim() || "Validate core customer demand and close early adopters";
  const biggestChallenge =
    input.biggestChallenge.trim() || "Converting initial interest into verified customer usage";
  const proposedSolution = input.proposedSolution?.trim();
  const industry = input.industry?.trim();
  const geographicMarket = input.geographicMarket?.trim();
  const currentTraction = input.currentTraction?.trim();
  const founderBackground = input.founderBackground?.trim();
  const founderSkills = (input.founderSkills ?? []).map((s) => s.trim()).filter(Boolean);
  const teamSize = input.teamSize;
  const availableHours = input.availableHoursPerWeek;
  const availableBudget = input.availableBudget;
  const supportAreas = input.supportAreas?.trim();

  const tractionPresent = hasMeaningfulTraction(currentTraction);

  let score = baseScoreForStage(input.currentStage);
  if (tractionPresent) score += 6;
  else score -= 4;
  if (proposedSolution) score += 4;
  if (monetization) score += 3;
  if (founderBackground || founderSkills.length > 0) score += 3;
  if (availableHours !== undefined && availableHours < 15) score -= 4;
  if (availableBudget !== undefined && availableBudget > 0) score += 2;
  const calibratedReadinessScore = clampReadinessScore(score);

  const stageNote =
    (input.currentStage === "mvp" || input.currentStage === "launch" || input.currentStage === "growth") &&
    !tractionPresent
      ? `${input.currentStage} (validation checkpoint advised — no verified traction signal was provided yet)`
      : `${input.currentStage} — aligned with stated inputs, subject to direct buyer evidence`;

  const marketScope = [industry, geographicMarket].filter(Boolean).join(" in ");
  const fullAudience = geographicMarket
    ? `${targetAudience} (${geographicMarket})`
    : targetAudience;

  const executiveDiagnosisParts = [
    `${name} is positioned at the ${input.currentStage} stage targeting ${fullAudience} with "${tagline}".`,
    proposedSolution
      ? `The proposed solution focuses on ${proposedSolution}.`
      : description
      ? `Core problem/product context centers on ${description.slice(0, 180)}.`
      : "No detailed solution workflow was specified yet, making problem-solution clarity a priority.",
    tractionPresent
      ? `Reported traction (${currentTraction}) provides an initial execution signal, while external demand scalability remains to be verified.`
      : "No verified external traction or customer interview metrics were supplied yet, so demand and willingness-to-pay remain unvalidated hypotheses.",
    availableHours !== undefined
      ? `Execution cadence should respect the ${availableHours} hrs/week capacity constraint.`
      : "",
  ];

  const strengths: string[] = [
    `Clear initial target audience focus on ${fullAudience}.`,
    `Defined 90-day objective: ${primaryGoal90Days}.`,
  ];
  if (proposedSolution) {
    strengths.push(`Concrete solution hypothesis articulated: ${proposedSolution.slice(0, 140)}.`);
  }
  if (founderBackground || founderSkills.length > 0) {
    const skillLabel = founderSkills.length ? ` (${founderSkills.slice(0, 4).join(", ")})` : "";
    strengths.push(
      `Founder capability baseline${skillLabel}${founderBackground ? `: ${founderBackground.slice(0, 120)}` : ""}.`
    );
  }
  if (tractionPresent && currentTraction) {
    strengths.push(`Early traction signal reported: ${currentTraction.slice(0, 140)}.`);
  }

  const keyRisks: string[] = [
    `Primary stated bottleneck: ${biggestChallenge}.`,
    monetization
      ? `Monetization hypothesis (${monetization}) is untested against actual buyer budget authority.`
      : "No monetization model specified yet; revenue viability is undefined.",
  ];
  if (availableHours !== undefined && availableHours < 20) {
    keyRisks.push(
      `Limited weekly bandwidth (${availableHours} hrs/week) creates high risk of scope creep if non-essential features are built early.`
    );
  }
  if (teamSize === 1) {
    keyRisks.push("Solo-founder execution requires tight sequencing between discovery, build, and distribution.");
  }
  if (availableBudget !== undefined && availableBudget < 1000) {
    keyRisks.push(
      `Lean available budget ($${availableBudget}) rules out paid acquisition experiments; growth must rely on direct outbound and founder-led channels.`
    );
  }

  const unverifiedAssumptions: string[] = [
    `${fullAudience} experience this problem frequently enough to prioritize switching from current workarounds.`,
    monetization
      ? `Buyers will accept the proposed pricing structure (${monetization}) within a short sales cycle.`
      : `Target buyers have budget authority and willingness-to-pay for ${name}.`,
    `Founder-led outreach can reliably reach decision-makers in ${marketScope || "the target segment"} without paid ads.`,
  ];

  const evidenceGaps: string[] = [
    tractionPresent
      ? "Retention, repeat usage, and referral/conversion rates from early users are not yet quantified."
      : "Zero documented customer discovery interviews or signed pilot commitments provided.",
    "Willingness-to-pay and procurement objections have not been tested with concrete pricing offers.",
    "Direct competitive switching triggers vs. status-quo workflows remain unverified.",
  ];

  const hourScale = availableHours !== undefined && availableHours < 15 ? 0.65 : 1;
  const hrs = (base: number) => Math.max(1, Math.round(base * hourScale));

  const weeklyGoal =
    input.currentStage === "ideation" || input.currentStage === "validation" || !tractionPresent
      ? `Complete 5 problem-discovery conversations with ${targetAudience} and validate willingness-to-pay before building new scope.`
      : `Convert 3 active prospects from ${targetAudience} into structured pilot commitments addressing "${biggestChallenge.slice(0, 90)}".`;

  const milestones: TailoredStartupAnalysis["milestones"] = [
    {
      month: 1,
      monthName: "Month 1: Evidence & Problem Validation",
      title: `Validate Core Pain & ICP for ${name}`,
      description: `Test core problem urgency with ${fullAudience} and isolate the smallest workflow solving "${biggestChallenge}".`,
      metricTarget: "10+ structured buyer interviews and 3+ explicit pilot or LOI commitments",
      keyDeliverables: [
        `ICP teardown & interview script for ${targetAudience}`,
        `Landing page / value test for "${tagline}"`,
        "Evidence log separating verified buyer quotes from assumptions",
      ],
    },
    {
      month: 2,
      monthName: "Month 2: Focused MVP & Design Partner Loop",
      title: `Deliver Core Workflow for ${name}`,
      description: `${
        proposedSolution
          ? `Ship focused v1 of ${proposedSolution.slice(0, 120)}`
          : `Build minimal viable workflow for ${targetAudience}`
      } with weekly feedback loops.`,
      metricTarget: "3-5 active design partners using the core workflow weekly",
      keyDeliverables: [
        "Scoped v1 workflow addressing the #1 validated pain point",
        "Onboarding checklist and weekly usage check-in cadence",
        "Pricing hypothesis test with design partner accounts",
      ],
    },
    {
      month: 3,
      monthName: "Month 3: Commercial Conversion & Repeatability",
      title: `Advance 90-Day Goal: ${primaryGoal90Days.slice(0, 90)}`,
      description: `Convert pilot usage into ${monetization || "initial paid plans"} and document a repeatable acquisition channel.`,
      metricTarget: primaryGoal90Days,
      keyDeliverables: [
        `Repeatable outreach playbook for ${fullAudience}`,
        `Commercial packaging aligned to ${monetization || "validated buyer ROI"}`,
        "90-day traction review & next-quarter prioritization memo",
      ],
    },
  ];

  const supportNote = supportAreas
    ? ` Align execution with your requested support focus (${supportAreas.slice(0, 100)}).`
    : "";

  const tasks: TailoredTaskPlan[] = [
    {
      tempId: "t1",
      title: `Define narrow ICP & 10-question discovery script for ${targetAudience}`,
      description: `List 25 specific prospects in ${fullAudience} and write non-leading questions around how they currently solve the problem.${supportNote}`,
      priority: "urgent",
      category: "validation",
      milestoneMonth: 1,
      dueDate: "Day 3",
      estimatedHours: hrs(3),
      dependsOnTempIds: [],
      aiCoFounderTip: "Ask about past spending and failed workarounds—never pitch features in the first 15 minutes.",
    },
    {
      tempId: "t2",
      title: `Run 5 customer discovery interviews & log pain severity`,
      description: `Contact prospects from your list, conduct 20-minute interviews, and record exact buyer language and switching blockers.`,
      priority: "urgent",
      category: "validation",
      milestoneMonth: 1,
      dueDate: "This Week",
      estimatedHours: hrs(6),
      dependsOnTempIds: ["t1"],
      aiCoFounderTip: `Use real quotes to test whether "${biggestChallenge.slice(0, 80)}" is a top-3 budget priority.`,
    },
    {
      tempId: "t3",
      title: `Publish focused positioning page & value-prop test for ${name}`,
      description: `Launch a single-page offer testing "${tagline}" with a concrete CTA (pilot waitlist or discovery call).`,
      priority: "high",
      category: "marketing",
      milestoneMonth: 1,
      dueDate: "Week 2",
      estimatedHours: hrs(4),
      dependsOnTempIds: ["t1"],
      aiCoFounderTip: availableBudget !== undefined && availableBudget < 500
        ? "Keep spend at $0—distribute directly in niche communities and outbound DMs."
        : "Track conversion from visitor to booked call before spending on ads.",
    },
    {
      tempId: "t4",
      title: `Scope v1 product slice around top validated pain`,
      description: `${
        proposedSolution
          ? `Cut ${proposedSolution.slice(0, 120)} down to the single must-have workflow.`
          : "Specify the smallest end-to-end deliverable that proves value in under 10 minutes."
      }`,
      priority: "high",
      category: "product",
      milestoneMonth: 2,
      dueDate: "Week 4",
      estimatedHours: hrs(5),
      dependsOnTempIds: ["t2"],
      aiCoFounderTip: "Every feature not required by your first 3 design partners belongs in the backlog.",
    },
    {
      tempId: "t5",
      title: `Build & ship core v1 workflow for pilot users`,
      description: `Implement the scoped v1 workflow with basic telemetry and onboarding for 3-5 design partners.`,
      priority: "high",
      category: "tech",
      milestoneMonth: 2,
      dueDate: "Week 6",
      estimatedHours: hrs(12),
      dependsOnTempIds: ["t4"],
      aiCoFounderTip: founderSkills.length
        ? `Lean on your existing strengths (${founderSkills.slice(0, 3).join(", ")}) and use off-the-shelf tools elsewhere.`
        : "Prefer managed/no-code components over custom infrastructure during pilot validation.",
    },
    {
      tempId: "t6",
      title: `Test pricing & close initial pilot commitments`,
      description: `Present concrete ${monetization || "pilot pricing"} options to interviewed prospects and track objection patterns.`,
      priority: "high",
      category: "validation",
      milestoneMonth: 3,
      dueDate: "Week 9",
      estimatedHours: hrs(5),
      dependsOnTempIds: ["t2", "t5"],
      aiCoFounderTip: "Ask for a real commitment (paid pilot, refundable deposit, or formal success criteria) rather than verbal praise.",
    },
    {
      tempId: "t7",
      title: `Establish repeatable acquisition loop toward "${primaryGoal90Days.slice(0, 70)}"`,
      description: `Double down on the highest-converting outreach channel from Month 1-2 and document weekly funnel metrics.`,
      priority: "medium",
      category: "marketing",
      milestoneMonth: 3,
      dueDate: "Week 11",
      estimatedHours: hrs(6),
      dependsOnTempIds: ["t3", "t6"],
      aiCoFounderTip: "Focus on one repeatable channel until you hit consistent weekly conversions.",
    },
  ];

  const blockers: TailoredStartupAnalysis["blockers"] = [
    {
      title: biggestChallenge.slice(0, 175),
      severity: "high",
      suggestedAction: `Break "${biggestChallenge.slice(0, 90)}" into a 7-day testable experiment with ${targetAudience}.`,
    },
    ...(tractionPresent
      ? [
          {
            title: "Unverified repeatability & pricing power",
            severity: "medium" as const,
            suggestedAction: `Test concrete ${monetization || "paid"} conversion with 5 prospects outside your immediate network.`,
          },
        ]
      : [
          {
            title: "Missing primary customer validation evidence",
            severity: "high" as const,
            suggestedAction: `Complete 5 discovery interviews with ${targetAudience} before committing multi-week engineering hours.`,
          },
        ]),
  ];

  const pricingLabel = monetization || "Starter Paid Pilot (Unvalidated Hypothesis)";
  const orgKnowledge: TailoredStartupAnalysis["orgKnowledge"] = {
    companyIdentity: `${name}${industry ? ` (${industry})` : ""} — ${tagline}`,
    brandVoice: "Direct, evidence-driven, practical, and customer-obsessed.",
    valueProposition: proposedSolution
      ? `${tagline}. Delivered via ${proposedSolution.slice(0, 220)}.`
      : `${tagline} built specifically for ${fullAudience}.`,
    targetICP: fullAudience,
    elevatorPitch: `${name} helps ${fullAudience} overcome ${biggestChallenge.slice(0, 140)} through ${
      proposedSolution ? proposedSolution.slice(0, 160) : tagline
    }, aiming for ${primaryGoal90Days.slice(0, 140)}.`,
    pricingTiers: [
      {
        name: "Design Partner Pilot (Hypothesis)",
        price: pricingLabel,
        features: "Core workflow access, weekly founder onboarding, and priority feedback loop.",
      },
      {
        name: "Standard Plan (Hypothesis)",
        price: monetization ? `Tiered above ${monetization}` : "TBD post-validation",
        features: "Full self-serve access, workflow automation, and team collaboration.",
      },
    ],
  };

  const competitorHypotheses: TailoredStartupAnalysis["competitorHypotheses"] = [
    {
      name: `Status-quo manual workflows / spreadsheets (Hypothesis)`,
      weakness: `Fragmented, time-consuming, and error-prone for ${targetAudience} (unverified — confirm in interviews).`,
      ourAdvantage: `Purpose-built workflow around "${tagline}" tailored to ${fullAudience}.`,
    },
    {
      name: `Generic incumbent tools in ${industry || "this category"} (Hypothesis)`,
      weakness: `Often bloated or poorly adapted to ${fullAudience} specific needs (requires buyer verification).`,
      ourAdvantage: `Focused scope solving "${biggestChallenge.slice(0, 100)}" with faster time-to-value.`,
    },
  ];

  return {
    executiveDiagnosis: executiveDiagnosisParts.filter(Boolean).join(" "),
    calibratedReadinessScore,
    recommendedStageAssessment: stageNote,
    strengths: strengths.slice(0, 6),
    keyRisks: keyRisks.slice(0, 6),
    unverifiedAssumptions: unverifiedAssumptions.slice(0, 6),
    evidenceGaps: evidenceGaps.slice(0, 6),
    weeklyGoal,
    milestones,
    tasks,
    blockers: blockers.slice(0, 3),
    orgKnowledge,
    competitorHypotheses,
    mode: "fallback",
    provider: "local_heuristic",
  };
}

function buildAnalysisPrompts(input: OnboardingFormValues): {
  system: string;
  prompt: string;
} {
  const system = [
    "You are an elite Venture Partner & Startup Co-Founder Intelligence Engine.",
    "Analyze the founder's startup onboarding submission and produce a deeply tailored, realistic, dependency-ordered 90-day diagnostic and execution plan.",
    "",
    "CRITICAL INTEGRITY RULES (MUST OBEY):",
    "1. NEVER invent or fabricate external market statistics, TAM/SAM/SOM dollar figures, growth percentages, traffic numbers, or claim external customer/market validation.",
    "2. Treat every claim not backed by concrete evidence in the founder's submission as an unverified hypothesis. Put unverified market, demand, pricing, and competitive claims explicitly into `unverifiedAssumptions` and `evidenceGaps`.",
    "3. Calibrate `calibratedReadinessScore` strictly between 15 and 85 based ONLY on verifiable internal clarity, stage-traction alignment, and constraint realism—do not inflate scores when traction or customer interviews are absent.",
    "4. Tailor milestones, tasks, constraints, and co-founder tips directly to the founder's industry, geographic market, team size, weekly hours, budget, background/skills, traction, and requested support areas when provided.",
    "5. Produce exactly 3 milestones (month 1, 2, 3) and 6 to 8 dependency-ordered tasks (`dependsOnTempIds` must form a valid acyclic DAG with discovery/validation preceding build/launch).",
    "6. Frame `competitorHypotheses` explicitly as hypotheses to verify rather than verified market intelligence.",
  ].join("\n");

  const lines = [
    `Startup Name: ${input.name}`,
    `Tagline: ${input.tagline}`,
    `Declared Stage: ${input.currentStage}`,
    `Target Audience: ${input.targetAudience}`,
    `Description / Problem Context: ${input.description || "(not provided)"}`,
    `Proposed Solution: ${input.proposedSolution || "(not provided)"}`,
    `Monetization Model: ${input.monetization || "(not provided)"}`,
    `Primary 90-Day Goal: ${input.primaryGoal90Days}`,
    `Biggest Challenge: ${input.biggestChallenge || "(not provided)"}`,
    `Industry: ${input.industry || "(not provided)"}`,
    `Geographic Market: ${input.geographicMarket || "(not provided)"}`,
    `Current Traction: ${input.currentTraction || "(not provided)"}`,
    `Team Size: ${input.teamSize ?? "(not provided)"}`,
    `Founder Background: ${input.founderBackground || "(not provided)"}`,
    `Founder Skills: ${input.founderSkills?.length ? input.founderSkills.join(", ") : "(not provided)"}`,
    `Available Hours/Week: ${input.availableHoursPerWeek ?? "(not provided)"}`,
    `Available Budget (USD): ${input.availableBudget ?? "(not provided)"}`,
    `Requested Support Areas: ${input.supportAreas || "(not provided)"}`,
    `Website URL: ${input.projectLinks?.websiteUrl || "(not provided)"}`,
    `GitHub Repo URL: ${input.projectLinks?.githubRepoUrl || "(not provided)"}`,
    `Demo / Product URL: ${input.projectLinks?.demoUrl || "(not provided)"}`,
    `Docs / Pitch Deck URL: ${input.projectLinks?.docsUrl || "(not provided)"}`,
    `Monitoring Health Endpoint: ${input.projectLinks?.monitoringHealthEndpoint || "(not provided)"}`,
  ];

  const prompt = [
    "Produce a tailored startup analysis and 90-day plan for the following founder submission.",
    "Ensure `milestones` covers months 1, 2, and 3 in order, and `tasks` contains 6-8 concrete tasks with valid `dependsOnTempIds`.",
    "",
    ...lines,
  ].join("\n");

  return { system, prompt };
}

export async function analyzeStartupAndTailorPlan(
  input: OnboardingFormValues,
  options?: { preferredProvider?: string; byokKeys?: ByokKeyOverrides | null }
): Promise<TailoredStartupAnalysis> {
  if (options?.preferredProvider === "local_heuristic") {
    return buildHeuristicStartupAnalysis(input);
  }

  const status = getProviderStatus(options?.byokKeys);
  if (!status.anyConfigured) {
    return buildHeuristicStartupAnalysis(input);
  }

  const { system, prompt } = buildAnalysisPrompts(input);

  try {
    const result = await generateStructuredWithRouting({
      schema: startupAnalysisOutputSchema,
      preferredProvider: options?.preferredProvider ?? "auto",
      byokKeys: options?.byokKeys,
      system,
      prompt,
      temperature: 0.35,
      maxOutputTokens: 4000,
      timeoutMs: 25000,
    });

    const data = result.data;
    const sortedMilestones = [...data.milestones].sort((a, b) => a.month - b.month);
    const orderedTasks = sanitizeTaskDependencies(data.tasks);

    return {
      ...data,
      calibratedReadinessScore: clampReadinessScore(data.calibratedReadinessScore),
      milestones: sortedMilestones,
      tasks: orderedTasks,
      mode: "live",
      provider: result.legacyProviderName,
    };
  } catch {
    return buildHeuristicStartupAnalysis(input);
  }
}
