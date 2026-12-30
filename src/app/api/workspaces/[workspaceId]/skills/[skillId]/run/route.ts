import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { executeSkill } from "@/lib/ai/agent-runner";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import {
  AiProviderNotConfiguredError,
  type CanonicalAiProvider,
} from "@/lib/ai/providers";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
  withDatabaseGuard,
} from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { skillCatalog } from "@/lib/skills";
import { executePlatformSkill } from "@/lib/skills/executor";
import { getSkillByKey } from "@/lib/skills/registry";
import { skillRunSchema } from "@/lib/validation";
import {
  serializeWorkspaceState,
  syncWorkspaceProgress,
  loadSerializedWorkspace,
} from "@/lib/workspace-serializer";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string; skillId: string }> }
) {
  const { workspaceId, skillId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);

    const rateLimit = await checkRateLimit(`ai-run:${access.user.id}`, 20, 60_000);
    if (!rateLimit.allowed) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
      );
      return NextResponse.json(
        {
          error: "Rate limit exceeded. Please wait before running more skills.",
          resetAt: rateLimit.resetAt.toISOString(),
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSec),
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    const platformRunSkillSchema = z.object({
      inputs: z.record(z.string(), z.string()).default({}),
      preferredProvider: z.enum(["google", "openai", "anthropic"]).optional(),
    });

    let rawBodyObj: Record<string, unknown> = {};
    const rawTextPreview = await request.text();
    if (rawTextPreview.trim().length > 0) {
      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawTextPreview);
      } catch {
        return NextResponse.json(
          { error: "Request body must be valid JSON." },
          { status: 400 }
        );
      }
      if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) {
        return NextResponse.json(
          { error: "Request body must be a JSON object." },
          { status: 400 }
        );
      }
      rawBodyObj = rawJson as Record<string, unknown>;
    }

    const platformSkill = getSkillByKey(skillId);
    const isLegacySkill = skillCatalog.some(
      (s) => s.id === skillId || s.name === skillId
    );
    if (platformSkill && (!isLegacySkill || "inputs" in rawBodyObj)) {
      const parsedPlatform = platformRunSkillSchema.safeParse(rawBodyObj);
      if (!parsedPlatform.success) {
        return NextResponse.json(
          { error: parsedPlatform.error.issues[0]?.message || "Invalid inputs." },
          { status: 400 }
        );
      }
      try {
        const result = await executePlatformSkill({
          workspaceId,
          userId: access.user.id,
          skillKey: platformSkill.key,
          inputs: parsedPlatform.data.inputs,
          preferredProvider: parsedPlatform.data.preferredProvider as
            | CanonicalAiProvider
            | undefined,
          byokKeys,
        });
        return NextResponse.json(result, { status: 201 });
      } catch (err) {
        if (err instanceof AiProviderNotConfiguredError) {
          return NextResponse.json(
            { error: err.message, providerConfigured: false },
            { status: 503 }
          );
        }
        if (isDatabaseUnavailableError(err)) {
          return databaseUnavailableResponse();
        }
        const msg = err instanceof Error ? err.message : "Skill execution failed.";
        return NextResponse.json({ error: msg }, { status: 500 });
      }
    }

    const skill = skillCatalog.find((s) => s.id === skillId || s.name === skillId);
    if (!skill) {
      return NextResponse.json({ error: "Skill not found." }, { status: 404 });
    }

    const bodyObj: Record<string, unknown> = rawBodyObj;

    const parsed = skillRunSchema.safeParse({
      ...bodyObj,
      skillId: skill.id,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid skill run payload." },
        { status: 400 }
      );
    }

    const state = await loadSerializedWorkspace(workspaceId, prisma);
    if (!state) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const assignedFirstToken = skill.assignedAgent.split(/\s+/)[0]?.toLowerCase() ?? "";
    const agent = parsed.data.agentId
      ? state.agents.find((a) => a.id === parsed.data.agentId)
      : state.agents.find(
          (a) =>
            assignedFirstToken &&
            a.displayName.toLowerCase().includes(assignedFirstToken)
        );

    const skillOutput = await executeSkill({
      project: state.project,
      milestones: state.milestones,
      tasks: state.tasks,
      blockers: state.project.blockers,
      aiClone: state.aiClone,
      orgKnowledge: state.orgKnowledge,
      preferredProvider:
        parsed.data.preferredProvider ?? state.integrations.preferredLlmProvider,
      byokKeys,
      skill,
      agent,
      instructionsOverride: parsed.data.instructionsOverride,
    });

    const validMilestoneIds = new Set(state.milestones.map((m) => m.id));

    const persisted = await prisma.$transaction(async (tx) => {
      const createdArtifact = await tx.artifact.create({
        data: {
          workspaceId,
          title: skillOutput.artifact.title,
          subtitle: skillOutput.artifact.subtitle ?? null,
          category: skillOutput.artifact.category,
          authorAgentId: skillOutput.artifact.authorAgentId,
          authorAgentName: skillOutput.artifact.authorAgentName,
          authorAvatar: skillOutput.artifact.authorAvatar,
          format: skillOutput.artifact.format,
          content: skillOutput.artifact.content,
          summary: skillOutput.artifact.summary,
          tags: skillOutput.artifact.tags,
          wordCount: skillOutput.artifact.wordCount ?? null,
          isPinned: skillOutput.artifact.isPinned ?? false,
        },
      });

      const tasksAdded: string[] = [];
      if (skillOutput.task) {
        const targetMilestoneId =
          skillOutput.task.milestoneId && validMilestoneIds.has(skillOutput.task.milestoneId)
            ? skillOutput.task.milestoneId
            : state.milestones[0]?.id ?? null;

        const createdTask = await tx.task.create({
          data: {
            workspaceId,
            milestoneId: targetMilestoneId,
            title: skillOutput.task.title,
            description: skillOutput.task.description,
            status: "todo",
            priority: skillOutput.task.priority,
            category: skillOutput.task.category,
            dueDate: skillOutput.task.dueDate,
            estimatedHours: skillOutput.task.estimatedHours,
            aiCoFounderTip: skillOutput.task.aiCoFounderTip,
            assignedTo: skillOutput.artifact.authorAgentName,
          },
        });
        tasksAdded.push(createdTask.title);
      }

      const deliverablesCreated: string[] = [];
      if (skillOutput.deliverable?.deliverable) {
        const targetMilestone =
          (await tx.milestone.findFirst({
            where: { workspaceId, month: skillOutput.deliverable.milestoneMonth },
          })) ??
          (await tx.milestone.findFirst({
            where: { workspaceId },
            orderBy: { month: "asc" },
          }));

        if (targetMilestone) {
          const text = skillOutput.deliverable.deliverable;
          if (!targetMilestone.keyDeliverables.includes(text)) {
            await tx.milestone.update({
              where: { id: targetMilestone.id },
              data: {
                keyDeliverables: [...targetMilestone.keyDeliverables, text],
              },
            });
          }
          deliverablesCreated.push(text);
        }
      }

      const createdLog = await tx.executionLog.create({
        data: {
          workspaceId,
          routineId: skillOutput.executionLog.routineId,
          agentId: skillOutput.executionLog.agentId,
          agentName: skillOutput.executionLog.agentName,
          agentAvatar: skillOutput.executionLog.agentAvatar,
          headline: skillOutput.executionLog.headline,
          summary: skillOutput.executionLog.summary,
          deliverablesCreated:
            deliverablesCreated.length > 0
              ? deliverablesCreated
              : skillOutput.executionLog.deliverablesCreated,
          tasksAdded:
            tasksAdded.length > 0 ? tasksAdded : skillOutput.executionLog.tasksAdded,
          logSteps: skillOutput.executionLog.logSteps as unknown as Prisma.InputJsonValue,
        },
      });

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      const nextState = serializeWorkspaceState(synced);

      return {
        artifact:
          nextState.artifacts.find((a) => a.id === createdArtifact.id) ?? null,
        executionLog:
          nextState.executionLogs.find((l) => l.id === createdLog.id) ?? null,
        state: nextState,
      };
    });

    return NextResponse.json(
      {
        mode: skillOutput.mode,
        provider: skillOutput.provider,
        ...persisted,
      },
      { status: 200 }
    );
  });
}
