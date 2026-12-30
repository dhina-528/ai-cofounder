import { NextResponse } from "next/server";
import { z } from "zod";
import { ConfidenceLevel, MemoryCategory, Prisma } from "@prisma/client";
import {
  extractByokKeysFromRequest,
  hasAnyByokKey,
  resolveWorkspaceByokKeys,
} from "@/lib/ai/byok";
import { extractExistingAiProject } from "@/lib/ai/project-importer";
import { getSessionUser, requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditEvent } from "@/lib/security/audit";
import { loadSerializedWorkspace, syncWorkspaceProgress, serializeWorkspaceState } from "@/lib/workspace-serializer";

const importRequestSchema = z.object({
  workspaceId: z.string().max(120).optional(),
  persistToWorkspace: z.boolean().optional(),
  chatExportText: z.string().max(300_000).optional(),
  rawNotes: z.string().max(40_000).optional(),
  websiteUrl: z.string().max(500).optional(),
  githubRepoUrl: z.string().max(500).optional(),
  preferredProvider: z
    .enum(["auto", "gemini", "google", "openai", "anthropic", "local_heuristic"])
    .optional(),
  includeOpenAiResources: z.boolean().optional(),
});

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  const rlKey = sessionUser
    ? `ai-import:${sessionUser.id}`
    : `ai-import:${getClientIp(request)}`;
  const rateLimit = await checkRateLimit(rlKey, 20, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for project imports. Please wait a minute." },
      { status: 429 }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = importRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid project import payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const headerKeys = extractByokKeysFromRequest(request);
  let byokKeys = headerKeys;

  return withDatabaseGuard(async () => {
    if (data.workspaceId && sessionUser) {
      const requiredRole = data.persistToWorkspace ? "EDITOR" : "VIEWER";
      const access = await requireWorkspaceAccess(data.workspaceId, requiredRole);
      if (!access.ok) return access.response;
      byokKeys = await resolveWorkspaceByokKeys(data.workspaceId, request);
    }

    // Never consume server-funded keys in unauthenticated demo mode unless user provides BYOK key
    const effectivePreferredProvider =
      !sessionUser && !hasAnyByokKey(byokKeys)
        ? "local_heuristic"
        : data.preferredProvider ?? "auto";

    const extracted = await extractExistingAiProject(
      {
        chatExportText: data.chatExportText,
        rawNotes: data.rawNotes,
        websiteUrl: data.websiteUrl,
        githubRepoUrl: data.githubRepoUrl,
        preferredProvider: effectivePreferredProvider,
        includeOpenAiResources: data.includeOpenAiResources,
      },
      byokKeys
    );

    let updatedWorkspaceState = null;

    if (data.persistToWorkspace && data.workspaceId && sessionUser) {
      const access = await requireWorkspaceAccess(data.workspaceId, "EDITOR");
      if (!access.ok) return access.response;

      const p = extracted.project;
      await prisma.$transaction(async (tx) => {
        const existingWs = await tx.workspace.findUnique({
          where: { id: data.workspaceId! },
          select: { onboardingData: true },
        });
        const existingOnboarding =
          existingWs?.onboardingData && typeof existingWs.onboardingData === "object" && !Array.isArray(existingWs.onboardingData)
            ? (existingWs.onboardingData as Record<string, unknown>)
            : {};
        const existingLinks =
          existingOnboarding.projectLinks &&
          typeof existingOnboarding.projectLinks === "object" &&
          !Array.isArray(existingOnboarding.projectLinks)
            ? (existingOnboarding.projectLinks as Record<string, unknown>)
            : {};

        const mergedProjectLinks = {
          ...existingLinks,
          ...(p.projectLinks.websiteUrl ? { websiteUrl: p.projectLinks.websiteUrl } : {}),
          ...(p.projectLinks.githubRepoUrl
            ? { githubRepoUrl: p.projectLinks.githubRepoUrl }
            : {}),
          ...(p.projectLinks.demoUrl ? { demoUrl: p.projectLinks.demoUrl } : {}),
          ...(p.projectLinks.docsUrl ? { docsUrl: p.projectLinks.docsUrl } : {}),
        };

        const mergedOnboardingData = {
          ...existingOnboarding,
          name: p.name,
          tagline: p.tagline,
          description: p.description,
          proposedSolution: p.proposedSolution,
          targetAudience: p.targetAudience,
          monetization: p.monetization,
          primaryGoal90Days: p.primaryGoal90Days,
          biggestChallenge: p.biggestChallenge,
          ...(Object.keys(mergedProjectLinks).length > 0
            ? { projectLinks: mergedProjectLinks }
            : {}),
        };

        await tx.workspace.update({
          where: { id: data.workspaceId! },
          data: {
            name: p.name,
            tagline: p.tagline,
            description: p.description,
            targetMarket: p.targetAudience,
            stage: p.currentStage,
            currentWeeklyGoal: p.primaryGoal90Days.slice(0, 280),
            onboardingData: mergedOnboardingData as unknown as Prisma.InputJsonValue,
          },
        });

        if (tx.startupProfile?.upsert) {
          await tx.startupProfile.upsert({
            where: { workspaceId: data.workspaceId! },
            update: {
              name: p.name,
              tagline: p.tagline,
              idea: p.description,
              problemStatement: p.description,
              proposedSolution: p.proposedSolution,
              industry: p.industry || undefined,
              targetCustomers: p.targetAudience,
              geographicMarket: p.geographicMarket || undefined,
              businessModel: p.monetization,
              stage: p.currentStage,
              currentTraction: p.currentTraction || undefined,
              ...(p.teamSize ? { teamSize: p.teamSize } : {}),
              ...(typeof p.availableBudget === "number"
                ? { budget: p.availableBudget }
                : {}),
              revenueGoals: p.primaryGoal90Days,
              majorChallenges: p.biggestChallenge,
            },
            create: {
              workspaceId: data.workspaceId!,
              name: p.name,
              tagline: p.tagline,
              idea: p.description,
              problemStatement: p.description,
              proposedSolution: p.proposedSolution,
              industry: p.industry || null,
              targetCustomers: p.targetAudience,
              geographicMarket: p.geographicMarket || null,
              businessModel: p.monetization,
              stage: p.currentStage,
              currentTraction: p.currentTraction || null,
              teamSize: p.teamSize ?? 1,
              budget: typeof p.availableBudget === "number" ? p.availableBudget : null,
              revenueGoals: p.primaryGoal90Days,
              majorChallenges: p.biggestChallenge,
            },
          });
        }

        await tx.orgKnowledge.upsert({
          where: { workspaceId: data.workspaceId! },
          update: {
            companyIdentity: p.orgKnowledge.companyIdentity,
            valueProposition: p.orgKnowledge.valueProposition,
            targetICP: p.orgKnowledge.targetICP,
            brandVoice: p.orgKnowledge.brandVoice,
            elevatorPitch: p.orgKnowledge.elevatorPitch,
          },
          create: {
            workspaceId: data.workspaceId!,
            companyIdentity: p.orgKnowledge.companyIdentity,
            valueProposition: p.orgKnowledge.valueProposition,
            targetICP: p.orgKnowledge.targetICP,
            brandVoice: p.orgKnowledge.brandVoice,
            elevatorPitch: p.orgKnowledge.elevatorPitch,
          },
        });

        if (tx.memory?.createMany) {
          await tx.memory.createMany({
            data: p.keyFacts.slice(0, 6).map((fact) => ({
              workspaceId: data.workspaceId!,
              category: MemoryCategory.PROJECT,
              content: fact,
              confidence: ConfidenceLevel.HYPOTHESIS,
              sourceType: "ai_project_import",
            })),
          });
        }
      });

      await recordAuditEvent({
        workspaceId: data.workspaceId,
        userId: sessionUser.id,
        action: "ai_project.import",
        entityType: "Workspace",
        entityId: data.workspaceId,
        metadata: {
          sourcesUsed: extracted.sourcesUsed,
          mode: extracted.mode,
          provider: extracted.provider,
        },
      });

      const synced = await loadSerializedWorkspace(data.workspaceId, prisma);
      if (synced) {
        const updated = await syncWorkspaceProgress(prisma, data.workspaceId);
        updatedWorkspaceState = serializeWorkspaceState(updated);
      }
    }

    return NextResponse.json({
      ...extracted,
      persisted: Boolean(data.persistToWorkspace && data.workspaceId && sessionUser),
      workspaceState: updatedWorkspaceState,
    });
  });
}
