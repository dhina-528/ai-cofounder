// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onboardingSchema } from "@/lib/validation";
import {
  analyzeStartupAndTailorPlan,
  buildHeuristicStartupAnalysis,
  startupAnalysisOutputSchema,
} from "@/lib/ai/startup-analyzer";
import * as providers from "@/lib/ai/providers";
import type { OnboardingFormValues } from "@/types/startup";

const minimalInput: OnboardingFormValues = {
  name: "PulseLedger",
  tagline: "Automated cash-flow forecasting for indie agencies",
  description: "Agencies struggle with lumpy client retainers and contractor payouts.",
  targetAudience: "5-25 person digital & creative agencies",
  monetization: "$79/month SaaS subscription",
  currentStage: "validation",
  primaryGoal90Days: "Sign 5 paid design-partner agencies",
  biggestChallenge: "Getting agency founders to share real QuickBooks/bank data",
};

const enrichedInput: OnboardingFormValues = {
  ...minimalInput,
  proposedSolution: "Read-only QuickBooks & Stripe sync with 13-week rolling cash scenarios",
  industry: "FinTech / Agency Ops",
  geographicMarket: "North America & UK",
  currentTraction: "12 discovery calls completed, 2 agencies in pilot waitlist",
  teamSize: 1,
  founderBackground: "Former agency COO and full-stack TypeScript engineer",
  founderSkills: ["TypeScript", "Next.js", "Agency Finance", "B2B Sales"],
  availableHoursPerWeek: 12,
  availableBudget: 500,
  supportAreas: "Pricing validation and cold outbound messaging",
};

describe("Enriched onboardingSchema validation", () => {
  it("keeps backward compatibility with minimal onboarding payloads", () => {
    const parsed = onboardingSchema.safeParse({
      name: minimalInput.name,
      tagline: minimalInput.tagline,
      targetAudience: minimalInput.targetAudience,
      currentStage: minimalInput.currentStage,
      primaryGoal90Days: minimalInput.primaryGoal90Days,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.description).toBe("");
      expect(parsed.data.monetization).toBe("");
      expect(parsed.data.biggestChallenge).toBe("");
      expect(parsed.data.proposedSolution).toBeUndefined();
      expect(parsed.data.founderSkills).toBeUndefined();
    }
  });

  it("validates and trims all enriched optional onboarding fields", () => {
    const parsed = onboardingSchema.safeParse({
      ...enrichedInput,
      industry: "  FinTech / Agency Ops  ",
      geographicMarket: "  North America  ",
      founderSkills: ["  TypeScript ", " B2B Sales "],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.industry).toBe("FinTech / Agency Ops");
      expect(parsed.data.geographicMarket).toBe("North America");
      expect(parsed.data.founderSkills).toEqual(["TypeScript", "B2B Sales"]);
      expect(parsed.data.teamSize).toBe(1);
      expect(parsed.data.availableHoursPerWeek).toBe(12);
      expect(parsed.data.availableBudget).toBe(500);
    }
  });

  it("rejects out-of-range numeric enriched fields", () => {
    expect(
      onboardingSchema.safeParse({ ...minimalInput, teamSize: 0 }).success
    ).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...minimalInput, availableHoursPerWeek: 200 }).success
    ).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...minimalInput, availableBudget: -10 }).success
    ).toBe(false);
  });
});

describe("buildHeuristicStartupAnalysis", () => {
  it("produces schema-compliant tailored output for minimal and enriched inputs", () => {
    const minimalResult = buildHeuristicStartupAnalysis(minimalInput);
    const enrichedResult = buildHeuristicStartupAnalysis(enrichedInput);

    for (const result of [minimalResult, enrichedResult]) {
      expect(result.mode).toBe("fallback");
      expect(result.provider).toBe("local_heuristic");
      expect(result.calibratedReadinessScore).toBeGreaterThanOrEqual(15);
      expect(result.calibratedReadinessScore).toBeLessThanOrEqual(85);
      expect(result.milestones).toHaveLength(3);
      expect(result.milestones.map((m) => m.month)).toEqual([1, 2, 3]);
      expect(result.tasks.length).toBeGreaterThanOrEqual(6);
      expect(result.tasks.length).toBeLessThanOrEqual(8);
      expect(result.blockers.length).toBeGreaterThanOrEqual(1);
      expect(result.blockers.length).toBeLessThanOrEqual(3);
      expect(result.unverifiedAssumptions.length).toBeGreaterThanOrEqual(1);
      expect(result.evidenceGaps.length).toBeGreaterThanOrEqual(1);

      const schemaCheck = startupAnalysisOutputSchema.safeParse(result);
      expect(schemaCheck.success).toBe(true);
    }

    expect(enrichedResult.calibratedReadinessScore).toBeGreaterThan(
      minimalResult.calibratedReadinessScore
    );
    expect(enrichedResult.executiveDiagnosis).toContain("12 hrs/week");
    expect(enrichedResult.orgKnowledge.targetICP).toContain("North America & UK");
  });

  it("surfaces constraint risks when budget and hours are tight", () => {
    const result = buildHeuristicStartupAnalysis(enrichedInput);
    const joinedRisks = result.keyRisks.join(" ");
    expect(joinedRisks).toContain("12 hrs/week");
    expect(joinedRisks).toContain("$500");
    expect(joinedRisks).toContain("Solo-founder");
  });
});

describe("analyzeStartupAndTailorPlan", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("falls back to buildHeuristicStartupAnalysis when no AI provider is configured", async () => {
    const spy = vi.spyOn(providers, "generateStructuredWithRouting");
    const result = await analyzeStartupAndTailorPlan(enrichedInput);

    expect(spy).not.toHaveBeenCalled();
    expect(result.mode).toBe("fallback");
    expect(result.provider).toBe("local_heuristic");
    expect(result.milestones).toHaveLength(3);
  });

  it("falls back immediately when preferredProvider is local_heuristic", async () => {
    process.env.GEMINI_API_KEY = "test-gem-key";
    const spy = vi.spyOn(providers, "generateStructuredWithRouting");

    const result = await analyzeStartupAndTailorPlan(enrichedInput, {
      preferredProvider: "local_heuristic",
    });

    expect(spy).not.toHaveBeenCalled();
    expect(result.mode).toBe("fallback");
    expect(result.provider).toBe("local_heuristic");
  });

  it("uses generateStructuredWithRouting with temperature 0.35 and timeoutMs 25000 on live path", async () => {
    process.env.GEMINI_API_KEY = "test-gem-key";

    const mockOutput = {
      executiveDiagnosis:
        "PulseLedger addresses an acute agency cash visibility pain with strong founder-market fit.",
      calibratedReadinessScore: 52,
      recommendedStageAssessment:
        "validation — 12 interviews exist, now test paid pilot commitments.",
      strengths: ["Founder has direct agency COO domain expertise"],
      keyRisks: ["Data-sharing trust barrier for financial accounts"],
      unverifiedAssumptions: ["Agencies will pay $79/mo without custom onboarding"],
      evidenceGaps: ["No paid pilot agreements signed yet"],
      weeklyGoal: "Secure 2 signed pilot agreements using read-only CSV import first.",
      milestones: [
        {
          month: 3 as const,
          monthName: "Month 3: Paid Conversion",
          title: "Convert 5 Paid Agencies",
          description: "Transition pilot users into paid monthly plans.",
          metricTarget: "5 paying agencies at $79/mo",
          keyDeliverables: ["Billing setup", "Case study memo"],
        },
        {
          month: 1 as const,
          monthName: "Month 1: Trust & Discovery",
          title: "De-risk Financial Data Onboarding",
          description: "Test CSV upload vs OAuth bank sync with 10 agency owners.",
          metricTarget: "10 pricing & trust interviews",
          keyDeliverables: ["Trust objection log", "CSV fallback prototype"],
        },
        {
          month: 2 as const,
          monthName: "Month 2: Pilot Rollout",
          title: "Run 3 Agency Pilots",
          description: "Deliver weekly 13-week cash forecast for 3 partner agencies.",
          metricTarget: "3 weekly active pilot agencies",
          keyDeliverables: ["QuickBooks sync", "Weekly forecast digest"],
        },
      ],
      tasks: [
        {
          tempId: "t2",
          title: "Run 5 trust & pricing interviews",
          description: "Probe comfort with read-only OAuth vs CSV export.",
          priority: "urgent" as const,
          category: "validation" as const,
          milestoneMonth: 1 as const,
          dueDate: "Week 1",
          estimatedHours: 4,
          dependsOnTempIds: ["t1"],
          aiCoFounderTip: "Lead with read-only security guarantees.",
        },
        {
          tempId: "t1",
          title: "Draft 15-agency outreach list",
          description: "Target 5-25 person digital agencies in North America.",
          priority: "urgent" as const,
          category: "validation" as const,
          milestoneMonth: 1 as const,
          dueDate: "Day 2",
          estimatedHours: 2,
          dependsOnTempIds: [],
          aiCoFounderTip: "Filter for agencies using QuickBooks Online.",
        },
        {
          tempId: "t3",
          title: "Build CSV cash-flow importer fallback",
          description: "Let hesitant pilots upload a QBO export without OAuth.",
          priority: "high" as const,
          category: "product" as const,
          milestoneMonth: 1 as const,
          dueDate: "Week 2",
          estimatedHours: 5,
          dependsOnTempIds: ["t2"],
          aiCoFounderTip: "Removes the biggest onboarding blocker.",
        },
        {
          tempId: "t4",
          title: "Implement 13-week rolling scenario view",
          description: "Model retainer inflows and contractor payouts.",
          priority: "high" as const,
          category: "tech" as const,
          milestoneMonth: 2 as const,
          dueDate: "Week 4",
          estimatedHours: 8,
          dependsOnTempIds: ["t3"],
          aiCoFounderTip: "Keep scenario inputs minimal.",
        },
        {
          tempId: "t5",
          title: "Onboard 3 design partner agencies",
          description: "Run live onboarding sessions with pilot founders.",
          priority: "high" as const,
          category: "validation" as const,
          milestoneMonth: 2 as const,
          dueDate: "Week 6",
          estimatedHours: 4,
          dependsOnTempIds: ["t4"],
          aiCoFounderTip: "Watch where they hesitate during setup.",
        },
        {
          tempId: "t6",
          title: "Present $79/mo conversion offer to pilots",
          description: "Convert active pilots into paid subscriptions.",
          priority: "medium" as const,
          category: "marketing" as const,
          milestoneMonth: 3 as const,
          dueDate: "Week 10",
          estimatedHours: 3,
          dependsOnTempIds: ["t5"],
          aiCoFounderTip: "Tie price to hours saved per month.",
        },
      ],
      blockers: [
        {
          title: "Financial data-sharing trust barrier",
          severity: "high" as const,
          suggestedAction: "Offer read-only CSV import as a zero-credential pilot path.",
        },
      ],
      orgKnowledge: {
        companyIdentity: "PulseLedger — Cash-flow forecasting for indie agencies",
        brandVoice: "Pragmatic, transparent, numbers-first",
        valueProposition: "13-week cash visibility built for lumpy agency retainers.",
        targetICP: "5-25 person digital & creative agencies in North America & UK",
        elevatorPitch:
          "PulseLedger gives indie agency founders an instant 13-week cash forecast without fragile spreadsheets.",
        pricingTiers: [
          {
            name: "Agency Core",
            price: "$79/mo",
            features: "QBO/CSV sync, 13-week forecast, contractor payout alerts",
          },
        ],
      },
      competitorHypotheses: [
        {
          name: "Manual Excel / Google Sheets (Hypothesis)",
          weakness: "Breaks easily and requires hours of weekly reconciliation.",
          ourAdvantage: "Automated agency-specific retainer & contractor modeling.",
        },
      ],
    };

    const routingSpy = vi
      .spyOn(providers, "generateStructuredWithRouting")
      .mockResolvedValue({
        data: mockOutput,
        provider: "google",
        legacyProviderName: "gemini",
        modelId: "gemini-2.5-flash",
      });

    const result = await analyzeStartupAndTailorPlan(enrichedInput, {
      preferredProvider: "gemini",
    });

    expect(routingSpy).toHaveBeenCalledTimes(1);
    const callArgs = routingSpy.mock.calls[0][0];
    expect(callArgs.temperature).toBe(0.35);
    expect(callArgs.timeoutMs).toBe(25000);
    expect(callArgs.preferredProvider).toBe("gemini");
    expect(callArgs.system).toContain("NEVER invent or fabricate external market statistics");

    expect(result.mode).toBe("live");
    expect(result.provider).toBe("gemini");
    expect(result.milestones.map((m) => m.month)).toEqual([1, 2, 3]);
    expect(result.tasks.map((t) => t.tempId)).toEqual([
      "t1",
      "t2",
      "t3",
      "t4",
      "t5",
      "t6",
    ]);
  });

  it("falls back cleanly to heuristic analysis if LLM execution throws", async () => {
    process.env.GEMINI_API_KEY = "test-gem-key";

    vi.spyOn(providers, "generateStructuredWithRouting").mockRejectedValue(
      new providers.AiProviderExecutionError("Timed out", [
        { provider: "google", error: "AbortError" },
      ])
    );

    const result = await analyzeStartupAndTailorPlan(enrichedInput);
    expect(result.mode).toBe("fallback");
    expect(result.provider).toBe("local_heuristic");
    expect(result.tasks.length).toBeGreaterThanOrEqual(6);
  });

  it("falls back from unavailable Google default model (404) to gemini-3.5-flash-lite", async () => {
    process.env.GEMINI_API_KEY = "AQ.test-key";
    delete process.env.AI_GOOGLE_MODEL;

    const originalFetch = globalThis.fetch;
    const calledUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes("gemini-2.5-flash")) {
        return new Response(
          JSON.stringify({
            error: {
              code: 404,
              message: "This model models/gemini-2.5-flash is no longer available to new users.",
              status: "NOT_FOUND",
            },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "FALLBACK_MODEL_OK" }],
                role: "model",
              },
              finishReason: "STOP",
            },
          ],
          usageMetadata: {
            promptTokenCount: 5,
            candidatesTokenCount: 3,
            totalTokenCount: 8,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    try {
      const res = await providers.generateTextWithRouting({
        preferredProvider: "google",
        system: "Be concise.",
        prompt: "Ping",
      });
      expect(res.provider).toBe("google");
      expect(res.modelId).toBe("gemini-3.5-flash-lite");
      expect(res.text).toBe("FALLBACK_MODEL_OK");
      expect(calledUrls.some((u) => u.includes("gemini-2.5-flash"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("gemini-3.5-flash-lite"))).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
