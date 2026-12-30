import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, Prisma } from "@prisma/client";
import { executeAgentRoutine } from "@/lib/ai/agent-runner";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import { executeAgent } from "@/lib/agents/executor";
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
import { routineRunSchema } from "@/lib/validation";
import {
  loadSerializedWorkspace,
  serializeWorkspaceState,
  syncWorkspaceProgress,
} from "@/lib/workspace-serializer";

const optionalRoutineRunSchema = routineRunSchema.partial();

const platformAgentRunSchema = z.object({
  prompt: z.string().min(3, "Please provide an instruction for the agent.").max(4000),
  preferredProvider: z.enum(["google", "openai", "anthropic"]).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string; agentId: string }> }
) {
  const { workspaceId, agentId } = await params;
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
          error: "Rate limit exceeded. Please wait before running more routines.",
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

    let parsedBody: {
      agentId?: string;
      routineId?: string;
      preferredProvider?: "google" | "gemini" | "openai" | "anthropic" | "local_heuristic" | "auto";
      autoApprove?: boolean;
    } = {};

    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { error: "Request body must be valid JSON." },
          { status: 400 }
        );
      }

      const upperKey = agentId.toUpperCase();
      if (
        upperKey in AgentKey &&
        rawJson &&
        typeof rawJson === "object" &&
        !Array.isArray(rawJson) &&
        "prompt" in rawJson
      ) {
        const platformParsed = platformAgentRunSchema.safeParse(rawJson);
        if (!platformParsed.success) {
          return NextResponse.json(
            { error: platformParsed.error.issues[0]?.message || "Invalid input." },
            { status: 400 }
          );
        }
        try {
          const result = await executeAgent({
            workspaceId,
            userId: access.user.id,
            agentKey: upperKey as AgentKey,
            prompt: platformParsed.data.prompt,
            preferredProvider: platformParsed.data.preferredProvider as CanonicalAiProvider | undefined,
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
          const msg = err instanceof Error ? err.message : "Agent execution failed.";
          return NextResponse.json({ error: msg }, { status: 500 });
        }
      }

      const parsed = optionalRoutineRunSchema.safeParse(rawJson);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid routine run payload." },
          { status: 400 }
        );
      }
      parsedBody = parsed.data;
    }

    const state = await loadSerializedWorkspace(workspaceId, prisma);
    if (!state) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const dbAgent = await prisma.agent.findFirst({
      where: {
        workspaceId,
        OR: [{ id: agentId }, { slug: agentId }],
      },
    });

    if (!dbAgent) {
      return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    }

    const agent = state.agents.find((a) => a.id === dbAgent.slug);
    if (!agent) {
      return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    }

    if (!dbAgent.enabled || !agent.enabled) {
      return NextResponse.json({ error: "Agent is paused." }, { status: 409 });
    }

    const routine = parsedBody.routineId
      ? agent.routines.find((r) => r.id === parsedBody.routineId)
      : agent.routines[0];

    if (!routine) {
      return NextResponse.json(
        {
          error: parsedBody.routineId
            ? "Routine not found on this agent."
            : "Agent has no configured routines.",
        },
        { status: 404 }
      );
    }

    const runOutput = await executeAgentRoutine({
      project: state.project,
      milestones: state.milestones,
      tasks: state.tasks,
      blockers: state.project.blockers,
      aiClone: state.aiClone,
      orgKnowledge: state.orgKnowledge,
      preferredProvider:
        parsedBody.preferredProvider ?? state.integrations.preferredLlmProvider,
      byokKeys,
      agent,
      routine,
    });

    const nowIso = new Date().toISOString();
    const validMilestoneIds = new Set(state.milestones.map((m) => m.id));

    const persisted = await prisma.$transaction(async (tx) => {
      const createdArtifact = await tx.artifact.create({
        data: {
          workspaceId,
          title: runOutput.artifact.title,
          subtitle: runOutput.artifact.subtitle ?? null,
          category: runOutput.artifact.category,
          authorAgentId: runOutput.artifact.authorAgentId,
          authorAgentName: runOutput.artifact.authorAgentName,
          authorAvatar: runOutput.artifact.authorAvatar,
          format: runOutput.artifact.format,
          content: runOutput.artifact.content,
          summary: runOutput.artifact.summary,
          tags: runOutput.artifact.tags,
          wordCount: runOutput.artifact.wordCount ?? null,
          isPinned: runOutput.artifact.isPinned ?? false,
        },
      });

      const createdTaskIds: string[] = [];
      const createdTaskTitles: string[] = [];
      for (const taskDraft of runOutput.tasks) {
        const targetMilestoneId =
          taskDraft.milestoneId && validMilestoneIds.has(taskDraft.milestoneId)
            ? taskDraft.milestoneId
            : state.milestones[0]?.id ?? null;

        const createdTask = await tx.task.create({
          data: {
            workspaceId,
            milestoneId: targetMilestoneId,
            title: taskDraft.title,
            description: taskDraft.description,
            status: "todo",
            priority: taskDraft.priority,
            category: taskDraft.category,
            dueDate: taskDraft.dueDate,
            estimatedHours: taskDraft.estimatedHours,
            aiCoFounderTip: taskDraft.aiCoFounderTip,
            assignedTo: agent.displayName,
          },
        });
        createdTaskIds.push(createdTask.id);
        createdTaskTitles.push(createdTask.title);
      }

      let deliverableAdded: string | null = null;
      if (runOutput.deliverable?.deliverable) {
        const targetMilestone =
          (await tx.milestone.findFirst({
            where: { workspaceId, month: runOutput.deliverable.milestoneMonth },
          })) ??
          (await tx.milestone.findFirst({
            where: { workspaceId },
            orderBy: { month: "asc" },
          }));

        if (targetMilestone) {
          const text = runOutput.deliverable.deliverable;
          if (!targetMilestone.keyDeliverables.includes(text)) {
            await tx.milestone.update({
              where: { id: targetMilestone.id },
              data: {
                keyDeliverables: [...targetMilestone.keyDeliverables, text],
              },
            });
          }
          deliverableAdded = text;
        }
      }

      let nextReadinessBonus: number | undefined;
      if (runOutput.applyScopeReductionBonus) {
        const [wsRow, priorLog] = await Promise.all([
          tx.workspace.findUnique({
            where: { id: workspaceId },
            select: { readinessBonus: true },
          }),
          tx.executionLog.findFirst({
            where: { workspaceId, routineId: routine.id },
            select: { id: true },
          }),
        ]);

        if (wsRow && !priorLog && wsRow.readinessBonus < 10) {
          nextReadinessBonus = Math.min(10, wsRow.readinessBonus + 5);
        }
      }

      if (runOutput.weeklyGoal || nextReadinessBonus !== undefined) {
        await tx.workspace.update({
          where: { id: workspaceId },
          data: {
            ...(runOutput.weeklyGoal ? { currentWeeklyGoal: runOutput.weeklyGoal } : {}),
            ...(nextReadinessBonus !== undefined
              ? { readinessBonus: nextReadinessBonus }
              : {}),
          },
        });
      }

      const createdLog = await tx.executionLog.create({
        data: {
          workspaceId,
          routineId: routine.id,
          agentId: agent.id,
          agentName: agent.displayName,
          agentAvatar: agent.avatar,
          headline: runOutput.headline,
          summary: runOutput.summary,
          deliverablesCreated: deliverableAdded ? [deliverableAdded] : [],
          tasksAdded: createdTaskTitles,
          logSteps: runOutput.logSteps as unknown as Prisma.InputJsonValue,
        },
      });

      const rawRoutines = Array.isArray(dbAgent.routines) ? dbAgent.routines : [];
      const updatedRoutines = rawRoutines.map((item) => {
        if (
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          (item as Record<string, unknown>).id === routine.id
        ) {
          return {
            ...item,
            lastRun: nowIso,
            status: "completed",
          };
        }
        return item;
      });

      await tx.agent.update({
        where: { id: dbAgent.id },
        data: {
          routines: updatedRoutines as unknown as Prisma.InputJsonValue,
        },
      });

      let createdPendingActionId: string | null = null;
      if (
        runOutput.outboundSummary &&
        (state.integrations.telegramEnabled || state.integrations.discordEnabled)
      ) {
        const pending = await tx.pendingAction.create({
          data: {
            workspaceId,
            agentId: agent.id,
            actionType: "channel_dispatch",
            title: runOutput.outboundSummary.title,
            description: runOutput.outboundSummary.description,
            payload: runOutput.outboundSummary.channelPayload as Prisma.InputJsonValue,
            status: "pending",
          },
        });
        createdPendingActionId = pending.id;
      }

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      const nextState = serializeWorkspaceState(synced);

      return {
        executionLog:
          nextState.executionLogs.find((l) => l.id === createdLog.id) ?? null,
        artifact:
          nextState.artifacts.find((a) => a.id === createdArtifact.id) ?? null,
        tasksCreated: nextState.tasks.filter((t) => createdTaskIds.includes(t.id)),
        pendingAction: createdPendingActionId
          ? nextState.pendingActions.find((p) => p.id === createdPendingActionId) ??
            null
          : null,
        state: nextState,
      };
    });

    return NextResponse.json(
      {
        mode: runOutput.mode,
        provider: runOutput.provider,
        ...persisted,
      },
      { status: 200 }
    );
  });
}
