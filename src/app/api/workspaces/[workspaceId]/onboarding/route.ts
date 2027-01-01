import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { analyzeStartupAndTailorPlan } from "@/lib/ai/startup-analyzer";
import { hasAnyByokKey, resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordAuditEvent } from "@/lib/security/audit";
import { onboardingSchema as sharedOnboardingSchema } from "@/lib/validation";
import {
  applyStartupContextToPrompt,
  applyTailoredAnalysisToWorkspace,
  buildStartupAgentContextSuffix,
  parseTailoredAnalysis,
  serializeWorkspaceState,
  stripSecretsFromOnboardingData,
  syncWorkspaceProgress,
  type FounderProfileSeedFields,
  type StartupProfileSeedOverrides,
} from "@/lib/workspace-serializer";
import type { OnboardingFormValues, StartupStage } from "@/types/startup";

const VALID_STAGES: ReadonlySet<StartupStage> = new Set([
  "ideation",
  "validation",
  "mvp",
  "launch",
  "growth",
]);

const richExtrasSchema = z.object({
  background: z.string().max(2000).optional(),
  skills: z.array(z.string()).optional(),
  technicalExperience: z.string().max(500).optional(),
  businessExperience: z.string().max(500).optional(),
  availableHoursPerWeek: z.number().min(0).max(168).optional(),
  availableBudget: z.number().min(0).optional(),
  strengths: z.string().max(1000).optional(),
  supportAreas: z.string().max(1000).optional(),
  workingStyle: z.string().max(500).optional(),
  personalGoals: z.string().max(1000).optional(),
  category: z.string().max(120).optional(),
  budget: z.number().min(0).optional(),
  timeline: z.string().max(500).optional(),
});

const richOnboardingSchema = richExtrasSchema.extend({
  name: z.string().trim().min(1, "Startup name is required").max(120),
  tagline: z.string().trim().max(300).optional(),
  idea: z.string().trim().min(1, "Startup idea is required").max(4000),
  problemStatement: z.string().trim().max(2000).optional(),
  proposedSolution: z.string().trim().max(2000).optional(),
  industry: z.string().trim().max(120).optional(),
  targetCustomers: z.string().trim().max(1000).optional(),
  geographicMarket: z.string().trim().max(500).optional(),
  businessModel: z.string().trim().max(500).optional(),
  stage: z.string().trim().max(60).default("ideation"),
  currentTraction: z.string().trim().max(1000).optional(),
  teamSize: z.number().int().min(1).max(1000).default(1),
  revenueGoals: z.string().trim().max(500).optional(),
  majorChallenges: z.string().trim().max(2000).optional(),
});

function normalizeStage(rawStage?: string): StartupStage {
  const normalized = (rawStage ?? "").trim().toLowerCase();
  if (VALID_STAGES.has(normalized as StartupStage)) {
    return normalized as StartupStage;
  }
  if (normalized === "idea") return "ideation";
  return "ideation";
}

function normalizeOnboardingPayload(body: unknown):
  | {
      ok: true;
      onboardingValues: OnboardingFormValues;
      founderProfile: FounderProfileSeedFields;
      startupProfileOverrides: StartupProfileSeedOverrides;
      replaceStarterPlan: boolean;
      rawAnalysis: unknown;
    }
  | { ok: false; error: string } {
  const replaceStarterPlan = Boolean(
    body &&
      typeof body === "object" &&
      "replaceStarterPlan" in body &&
      (body as { replaceStarterPlan?: unknown }).replaceStarterPlan === true
  );
  const rawAnalysis =
    body && typeof body === "object" && "analysis" in body
      ? (body as { analysis?: unknown }).analysis
      : undefined;

  const sharedParsed = sharedOnboardingSchema.safeParse(body);
  if (sharedParsed.success) {
    const extrasParsed = richExtrasSchema.safeParse(body);
    const extras = extrasParsed.success ? extrasParsed.data : {};
    const v = sharedParsed.data;
    return {
      ok: true,
      onboardingValues: v,
      founderProfile: {
        background: extras.background ?? v.founderBackground ?? null,
        skills: extras.skills ?? v.founderSkills ?? [],
        technicalExperience: extras.technicalExperience ?? null,
        businessExperience: extras.businessExperience ?? null,
        availableHoursPerWeek:
          v.availableHoursPerWeek != null
            ? Math.round(v.availableHoursPerWeek)
            : extras.availableHoursPerWeek != null
            ? Math.round(extras.availableHoursPerWeek)
            : null,
        availableBudget: v.availableBudget ?? extras.availableBudget ?? null,
        strengths: extras.strengths ?? null,
        supportAreas: extras.supportAreas ?? v.supportAreas ?? null,
        workingStyle: extras.workingStyle ?? null,
        personalGoals: extras.personalGoals ?? null,
      },
      startupProfileOverrides: {
        category: extras.category ?? v.industry ?? null,
        budget: extras.budget ?? v.availableBudget ?? extras.availableBudget ?? null,
        timeline: extras.timeline ?? null,
      },
      replaceStarterPlan,
      rawAnalysis,
    };
  }

  const richParsed = richOnboardingSchema.safeParse(body);
  if (!richParsed.success) {
    return {
      ok: false,
      error:
        richParsed.error.issues[0]?.message ||
        sharedParsed.error.issues[0]?.message ||
        "Validation failed.",
    };
  }

  const r = richParsed.data;
  const stage = normalizeStage(r.stage);
  const onboardingValues: OnboardingFormValues = {
    name: r.name.trim(),
    tagline: r.tagline?.trim() || r.idea.trim().slice(0, 240),
    description: r.problemStatement?.trim() || r.idea.trim(),
    targetAudience: r.targetCustomers?.trim() || "Early adopters & target buyers",
    monetization: r.businessModel?.trim() || "",
    currentStage: stage,
    primaryGoal90Days:
      r.revenueGoals?.trim() ||
      r.timeline?.trim() ||
      "Validate problem-solution fit and convert initial customers",
    biggestChallenge: r.majorChallenges?.trim() || "",
    ...(r.proposedSolution ? { proposedSolution: r.proposedSolution } : {}),
    ...(r.industry || r.category
      ? { industry: r.industry || r.category }
      : {}),
    ...(r.geographicMarket ? { geographicMarket: r.geographicMarket } : {}),
    ...(r.currentTraction ? { currentTraction: r.currentTraction } : {}),
    teamSize: r.teamSize,
    ...(r.background ? { founderBackground: r.background } : {}),
    ...(r.skills ? { founderSkills: r.skills } : {}),
    ...(r.availableHoursPerWeek != null
      ? { availableHoursPerWeek: r.availableHoursPerWeek }
      : {}),
    ...(r.availableBudget != null || r.budget != null
      ? { availableBudget: r.availableBudget ?? r.budget }
      : {}),
    ...(r.supportAreas ? { supportAreas: r.supportAreas } : {}),
  };

  return {
    ok: true,
    onboardingValues,
    founderProfile: {
      background: r.background ?? null,
      skills: r.skills ?? [],
      technicalExperience: r.technicalExperience ?? null,
      businessExperience: r.businessExperience ?? null,
      availableHoursPerWeek:
        r.availableHoursPerWeek != null ? Math.round(r.availableHoursPerWeek) : null,
      availableBudget: r.availableBudget ?? null,
      strengths: r.strengths ?? null,
      supportAreas: r.supportAreas ?? null,
      workingStyle: r.workingStyle ?? null,
      personalGoals: r.personalGoals ?? null,
    },
    startupProfileOverrides: {
      category: r.category ?? r.industry ?? null,
      budget: r.budget ?? r.availableBudget ?? null,
      timeline: r.timeline ?? null,
    },
    replaceStarterPlan,
    rawAnalysis,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [startupProfile, founderProfile] = await Promise.all([
      prisma.startupProfile.findUnique({ where: { workspaceId } }),
      prisma.founderProfile.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: access.user.id } },
      }),
    ]);

    return NextResponse.json({ startupProfile, founderProfile });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const rate = await checkRateLimit(`onboarding:${access.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many onboarding requests. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const normalized = normalizeOnboardingPayload(body);
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  if (normalized.replaceStarterPlan && access.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only workspace owners can replace the starter plan and reset tasks." },
      { status: 403 }
    );
  }

  const {
    onboardingValues,
    founderProfile,
    startupProfileOverrides,
    replaceStarterPlan,
    rawAnalysis,
  } = normalized;

  return withDatabaseGuard(async () => {
    const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);
    const analysis =
      parseTailoredAnalysis(rawAnalysis) ??
      (hasAnyByokKey(byokKeys)
        ? await analyzeStartupAndTailorPlan(onboardingValues, { byokKeys })
        : await analyzeStartupAndTailorPlan(onboardingValues));

    const result = await prisma.$transaction(async (tx) => {
      const existingStartupProfile = tx.startupProfile?.findUnique
        ? await tx.startupProfile.findUnique({
            where: { workspaceId },
            select: { onboardingCompleted: true },
          })
        : null;

      const shouldReplacePlan =
        !existingStartupProfile?.onboardingCompleted || replaceStarterPlan;

      await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          name: onboardingValues.name,
          tagline: onboardingValues.tagline,
          description: onboardingValues.description || null,
          targetMarket: onboardingValues.targetAudience,
          stage: onboardingValues.currentStage,
          onboardingData: stripSecretsFromOnboardingData(
            onboardingValues
          ) as unknown as Prisma.InputJsonValue,
        },
      });

      const applied = await applyTailoredAnalysisToWorkspace(
        tx,
        workspaceId,
        onboardingValues,
        analysis,
        {
          userId: access.user.id,
          replaceStarterPlan: shouldReplacePlan,
          skipMilestonesAndTasks: !shouldReplacePlan,
          skipOrgKnowledgeAndCompetitors: !shouldReplacePlan,
          founderProfile,
          startupProfileOverrides,
        }
      );

      if (shouldReplacePlan) {
        const suffix = buildStartupAgentContextSuffix(onboardingValues, analysis);
        if (suffix && tx.agent?.findMany && tx.agent?.update) {
          const existingAgents = await tx.agent.findMany({
            where: { workspaceId },
            select: { id: true, systemPrompt: true },
          });
          for (const agent of existingAgents) {
            await tx.agent.update({
              where: { id: agent.id },
              data: {
                systemPrompt: applyStartupContextToPrompt(agent.systemPrompt, suffix),
              },
            });
          }
        }
        if (suffix && tx.agentConfig?.findMany && tx.agentConfig?.update) {
          const existingConfigs = await tx.agentConfig.findMany({
            where: { workspaceId },
            select: { id: true, systemPrompt: true },
          });
          for (const cfg of existingConfigs) {
            await tx.agentConfig.update({
              where: { id: cfg.id },
              data: {
                systemPrompt: applyStartupContextToPrompt(cfg.systemPrompt, suffix),
              },
            });
          }
        }
      }

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      const serializedState = serializeWorkspaceState(synced);

      return {
        workspaceId,
        state: serializedState,
        startupProfile: applied.startupProfile,
        founderProfile: applied.founderProfile,
      };
    });

    const startupProfileId =
      result.startupProfile &&
      typeof result.startupProfile === "object" &&
      "id" in result.startupProfile &&
      typeof (result.startupProfile as { id?: unknown }).id === "string"
        ? (result.startupProfile as { id: string }).id
        : null;

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "onboarding.complete",
      entityType: "StartupProfile",
      entityId: startupProfileId,
    });

    return NextResponse.json(result, { status: 201 });
  });
}
