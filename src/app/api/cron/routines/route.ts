import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { executeAgentRoutine } from "@/lib/ai/agent-runner";
import { prisma } from "@/lib/prisma";
import { loadSerializedWorkspace, syncWorkspaceProgress } from "@/lib/workspace-serializer";
import type { StandingRoutine } from "@/types/agent";

function verifyBearerToken(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  const provided = match[1].trim();
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expectedSecret, "utf8").digest();
  return timingSafeEqual(a, b);
}

function computeNextRunIso(schedule: string, now: Date): string {
  const lower = schedule.toLowerCase();
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;

  let deltaMs = dayMs;
  if (lower.includes("bi-weekly") || lower.includes("biweekly")) {
    deltaMs = 14 * dayMs;
  } else if (lower.includes("monthly")) {
    deltaMs = 30 * dayMs;
  } else if (lower.includes("twice weekly")) {
    deltaMs = 3 * dayMs;
  } else if (lower.includes("weekly")) {
    deltaMs = 7 * dayMs;
  } else if (lower.includes("48 hour")) {
    deltaMs = 48 * hourMs;
  }

  return new Date(now.getTime() + deltaMs).toISOString();
}

function isRoutineDue(routine: StandingRoutine, nowMs: number): boolean {
  const schedule = routine.schedule?.trim() ?? "";
  if (!schedule || schedule === "On-Demand") {
    return false;
  }
  if (!routine.nextRun) {
    return true;
  }
  const nextRunMs = Date.parse(routine.nextRun);
  return Number.isNaN(nextRunMs) || nextRunMs <= nowMs;
}

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured." },
      { status: 503 }
    );
  }

  if (!verifyBearerToken(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();

  const enabledAgents = await prisma.agent.findMany({
    where: { enabled: true },
    orderBy: { createdAt: "asc" },
  });

  const results: Array<{
    workspaceId: string;
    agentId: string;
    routineId: string;
    mode: "live" | "fallback";
    provider: string;
    nextRun: string;
    executionLogId: string;
    artifactId: string;
    pendingActionId: string | null;
  }> = [];

  for (const dbAgent of enabledAgents) {
    const state = await loadSerializedWorkspace(dbAgent.workspaceId, prisma);
    if (!state) continue;

    const agent = state.agents.find((a) => a.id === dbAgent.slug);
    if (!agent || !agent.enabled) continue;

    const dueRoutines = agent.routines.filter((r) => isRoutineDue(r, nowMs));
    if (dueRoutines.length === 0) continue;

    let workingRoutines: unknown[] = Array.isArray(dbAgent.routines)
      ? [...dbAgent.routines]
      : [];
    const validMilestoneIds = new Set(state.milestones.map((m) => m.id));

    for (const routine of dueRoutines) {
      const latestState =
        (await loadSerializedWorkspace(dbAgent.workspaceId, prisma)) ?? state;

      const runOutput = await executeAgentRoutine({
        project: latestState.project,
        milestones: latestState.milestones,
        tasks: latestState.tasks,
        blockers: latestState.project.blockers,
        aiClone: latestState.aiClone,
        orgKnowledge: latestState.orgKnowledge,
        preferredProvider: latestState.integrations.preferredLlmProvider,
        agent,
        routine,
      });

      const nextRunIso = computeNextRunIso(routine.schedule, now);

      workingRoutines = workingRoutines.map((item) => {
        if (
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          (item as Record<string, unknown>).id === routine.id
        ) {
          return {
            ...item,
            lastRun: nowIso,
            nextRun: nextRunIso,
            status: "completed",
          };
        }
        return item;
      });

      const persisted = await prisma.$transaction(async (tx) => {
        const createdArtifact = await tx.artifact.create({
          data: {
            workspaceId: dbAgent.workspaceId,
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

        const createdTaskTitles: string[] = [];
        for (const taskDraft of runOutput.tasks) {
          const targetMilestoneId =
            taskDraft.milestoneId && validMilestoneIds.has(taskDraft.milestoneId)
              ? taskDraft.milestoneId
              : latestState.milestones[0]?.id ?? null;

          const createdTask = await tx.task.create({
            data: {
              workspaceId: dbAgent.workspaceId,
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
          createdTaskTitles.push(createdTask.title);
        }

        let deliverableAdded: string | null = null;
        if (runOutput.deliverable?.deliverable) {
          const targetMilestone =
            (await tx.milestone.findFirst({
              where: {
                workspaceId: dbAgent.workspaceId,
                month: runOutput.deliverable.milestoneMonth,
              },
            })) ??
            (await tx.milestone.findFirst({
              where: { workspaceId: dbAgent.workspaceId },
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
              where: { id: dbAgent.workspaceId },
              select: { readinessBonus: true },
            }),
            tx.executionLog.findFirst({
              where: { workspaceId: dbAgent.workspaceId, routineId: routine.id },
              select: { id: true },
            }),
          ]);
          if (wsRow && !priorLog && wsRow.readinessBonus < 10) {
            nextReadinessBonus = Math.min(10, wsRow.readinessBonus + 5);
          }
        }

        if (runOutput.weeklyGoal || nextReadinessBonus !== undefined) {
          await tx.workspace.update({
            where: { id: dbAgent.workspaceId },
            data: {
              ...(runOutput.weeklyGoal
                ? { currentWeeklyGoal: runOutput.weeklyGoal }
                : {}),
              ...(nextReadinessBonus !== undefined
                ? { readinessBonus: nextReadinessBonus }
                : {}),
            },
          });
        }

        const createdLog = await tx.executionLog.create({
          data: {
            workspaceId: dbAgent.workspaceId,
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

        await tx.agent.update({
          where: { id: dbAgent.id },
          data: {
            routines: workingRoutines as unknown as Prisma.InputJsonValue,
          },
        });

        let pendingActionId: string | null = null;
        if (
          runOutput.outboundSummary &&
          (latestState.integrations.telegramEnabled ||
            latestState.integrations.discordEnabled)
        ) {
          const pending = await tx.pendingAction.create({
            data: {
              workspaceId: dbAgent.workspaceId,
              agentId: agent.id,
              actionType: "channel_dispatch",
              title: runOutput.outboundSummary.title,
              description: runOutput.outboundSummary.description,
              payload:
                runOutput.outboundSummary.channelPayload as Prisma.InputJsonValue,
              status: "pending",
            },
          });
          pendingActionId = pending.id;
        }

        await syncWorkspaceProgress(tx, dbAgent.workspaceId);

        return {
          executionLogId: createdLog.id,
          artifactId: createdArtifact.id,
          pendingActionId,
        };
      });

      results.push({
        workspaceId: dbAgent.workspaceId,
        agentId: agent.id,
        routineId: routine.id,
        mode: runOutput.mode,
        provider: runOutput.provider,
        nextRun: nextRunIso,
        ...persisted,
      });
    }
  }

  return NextResponse.json(
    {
      processedCount: results.length,
      results,
    },
    { status: 200 }
  );
}
