import { z } from "zod";
import {
  mergeByokKeys,
  resolveWorkspaceByokKeys,
  type ByokKeyOverrides,
} from "@/lib/ai/byok";
import { prisma } from "@/lib/prisma";
import { generateStructuredWithRouting } from "@/lib/ai/providers";
import { skillCatalog } from "@/lib/skills";
import {
  artifactCategoryEnum,
  artifactFormatEnum,
  taskCategoryEnum,
  taskPriorityEnum,
} from "@/lib/validation";

export const agentExecuteRequestSchema = z.object({
  agentId: z.string().trim().min(1).max(100),
  routineId: z.string().trim().max(100).optional(),
  skillId: z.string().trim().max(100).optional(),
  objective: z.string().trim().max(1000).optional(),
});

export const agentExecutionOutputSchema = z.object({
  headline: z.string().trim().min(4).max(160),
  summary: z.string().trim().min(10).max(1000),
  deliverable: z.object({
    title: z.string().trim().min(3).max(180),
    subtitle: z.string().trim().max(240).default(""),
    category: artifactCategoryEnum,
    format: artifactFormatEnum.default("markdown"),
    content: z.string().trim().min(20).max(20000),
    summary: z.string().trim().min(10).max(600),
    tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  }),
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(180),
        description: z.string().trim().max(1200).default(""),
        priority: taskPriorityEnum.default("high"),
        category: taskCategoryEnum.default("product"),
        dueDate: z.string().trim().min(1).max(60).default("This Week"),
        estimatedHours: z.number().min(0.25).max(80).default(2),
        aiCoFounderTip: z.string().trim().max(500).default(""),
      })
    )
    .min(1)
    .max(4),
  proposedExternalActions: z
    .array(
      z.object({
        actionType: z.enum([
          "telegram_broadcast",
          "discord_webhook",
          "outbound_email",
          "external_publish",
        ]),
        title: z.string().trim().min(3).max(160),
        description: z.string().trim().min(5).max(800),
        payload: z.record(z.string(), z.unknown()).default({}),
      })
    )
    .max(3)
    .default([]),
  logSteps: z
    .array(
      z.object({
        type: z.enum(["thought", "tool", "artifact", "action"]),
        text: z.string().trim().min(3).max(500),
      })
    )
    .min(1)
    .max(8),
});

export type AgentExecutionOutput = z.infer<typeof agentExecutionOutputSchema>;

export async function executeAgentWorkOnServer(params: {
  workspaceId: string;
  agentId: string;
  routineId?: string;
  skillId?: string;
  objective?: string;
  byokKeys?: ByokKeyOverrides | null;
}) {
  const workspace = await prisma.workspace.findUnique({
    where: { id: params.workspaceId },
    include: {
      agents: true,
      milestones: { orderBy: { month: "asc" } },
      tasks: { orderBy: { createdAt: "desc" }, take: 15 },
      blockers: { where: { resolved: false } },
      aiClone: true,
      orgKnowledge: true,
      channelIntegration: true,
    },
  });

  if (!workspace) {
    throw new Error("Workspace not found.");
  }

  const agent =
    workspace.agents.find(
      (a) => a.slug === params.agentId || a.id === params.agentId
    ) ?? null;

  if (!agent) {
    throw new Error(`Agent "${params.agentId}" was not found in this workspace.`);
  }

  const rawRoutines = Array.isArray(agent.routines)
    ? (agent.routines as Array<Record<string, unknown>>)
    : [];
  const matchedRoutine = params.routineId
    ? rawRoutines.find((r) => String(r.id ?? "") === params.routineId)
    : undefined;

  const matchedSkill = params.skillId
    ? skillCatalog.find((s) => s.id === params.skillId)
    : undefined;

  const activeMilestone =
    workspace.milestones.find((m) => m.status === "in_progress") ??
    workspace.milestones[0] ??
    null;

  const systemPrompt = [
    `You are ${agent.displayName}, ${agent.role} (Department: ${agent.department}) for ${workspace.name}.`,
    agent.systemPrompt ? `Persona Directive: ${agent.systemPrompt}` : "",
    "STRICT GROUNDING RULES:",
    "- Never fabricate external market research, web scraping results, customer quotes, or competitor metrics you cannot verify from the provided workspace context.",
    "- If external data is missing, state assumptions explicitly and recommend verification steps.",
    "- Never execute external side effects directly; if an outbound message or webhook broadcast is helpful, propose it in `proposedExternalActions` for founder approval.",
  ]
    .filter(Boolean)
    .join("\n");

  const contextSummary = [
    `Startup: ${workspace.name} — ${workspace.tagline}`,
    `Stage: ${workspace.stage} | Target Market: ${workspace.targetMarket}`,
    workspace.currentWeeklyGoal
      ? `Current Weekly Goal: ${workspace.currentWeeklyGoal}`
      : "",
    activeMilestone
      ? `Active Milestone (Month ${activeMilestone.month}): ${activeMilestone.title} (${activeMilestone.progressPercent}%)`
      : "",
    workspace.orgKnowledge
      ? `Value Prop: ${workspace.orgKnowledge.valueProposition}\nTarget ICP: ${workspace.orgKnowledge.targetICP}`
      : "",
    workspace.aiClone?.vetoRules?.length
      ? `Founder Veto Rules: ${workspace.aiClone.vetoRules.join("; ")}`
      : "",
    workspace.blockers.length
      ? `Active Blockers: ${workspace.blockers.map((b) => b.title).join("; ")}`
      : "",
    workspace.tasks.length
      ? `Recent Tasks: ${workspace.tasks.slice(0, 6).map((t) => `[${t.status}] ${t.title}`).join("; ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const executionTarget = matchedRoutine
    ? `Standing Routine: "${String(matchedRoutine.name)}" — ${String(matchedRoutine.description ?? "")} (ActionType: ${String(matchedRoutine.actionType ?? "triage_briefing")})`
    : matchedSkill
    ? `Skill Execution: "${matchedSkill.displayName}" (${matchedSkill.id}) — ${matchedSkill.instructions}`
    : `Ad-hoc Agent Execution: ${params.objective || "Produce the highest-leverage deliverable and next tasks for the current sprint."}`;

  const prompt = [
    `WORKSPACE CONTEXT:\n${contextSummary}`,
    `EXECUTION TARGET:\n${executionTarget}`,
    params.objective ? `FOUNDER OBJECTIVE:\n${params.objective}` : "",
    "Generate a concrete, grounded deliverable artifact, 1-4 actionable tasks, execution log steps, and any optional external actions requiring founder approval.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const preferredProvider =
    workspace.channelIntegration?.preferredLlmProvider ?? "auto";
  const storedByokKeys = await resolveWorkspaceByokKeys(workspace.id);
  const resolvedByokKeys = mergeByokKeys(storedByokKeys, params.byokKeys);

  const generated = await generateStructuredWithRouting({
    schema: agentExecutionOutputSchema,
    preferredProvider,
    byokKeys: resolvedByokKeys,
    system: systemPrompt,
    prompt,
    maxOutputTokens: 2200,
    temperature: 0.4,
    timeoutMs: 25000,
  });

  const output = generated.data;
  const now = new Date();
  const timestampStr = now.toISOString();

  const persisted = await prisma.$transaction(async (tx) => {
    const wordCount = output.deliverable.content.split(/\s+/).filter(Boolean).length;

    const artifact = await tx.artifact.create({
      data: {
        workspaceId: workspace.id,
        title: output.deliverable.title,
        subtitle: output.deliverable.subtitle || null,
        category: output.deliverable.category,
        authorAgentId: agent.slug,
        authorAgentName: agent.displayName,
        authorAvatar: agent.avatar,
        format: output.deliverable.format,
        content: output.deliverable.content,
        summary: output.deliverable.summary,
        tags: Array.from(
          new Set([
            ...output.deliverable.tags,
            agent.department,
            ...(matchedSkill ? [matchedSkill.id] : []),
          ])
        ).slice(0, 8),
        wordCount,
      },
    });

    const createdTasks = [];
    for (const t of output.tasks) {
      const created = await tx.task.create({
        data: {
          workspaceId: workspace.id,
          milestoneId: activeMilestone?.id ?? null,
          title: t.title,
          description: t.description || null,
          status: "todo",
          priority: t.priority,
          category: t.category,
          dueDate: t.dueDate,
          estimatedHours: t.estimatedHours,
          aiCoFounderTip: t.aiCoFounderTip || null,
          assignedTo: agent.displayName,
        },
      });
      createdTasks.push(created);
    }

    const pendingActions = [];
    for (const act of output.proposedExternalActions) {
      const pending = await tx.pendingAction.create({
        data: {
          workspaceId: workspace.id,
          agentId: agent.slug,
          actionType: act.actionType,
          title: act.title,
          description: act.description,
          payload: act.payload as object,
          status: "pending",
        },
      });
      pendingActions.push(pending);
    }

    const logSteps = output.logSteps.map((s) => ({
      timestamp: timestampStr,
      type: s.type,
      text: s.text,
    }));

    const executionLog = await tx.executionLog.create({
      data: {
        workspaceId: workspace.id,
        routineId: params.routineId || params.skillId || `exec-${agent.slug}`,
        agentId: agent.slug,
        agentName: agent.displayName,
        agentAvatar: agent.avatar,
        executedAt: now,
        headline: output.headline,
        summary: output.summary,
        deliverablesCreated: [artifact.id],
        tasksAdded: createdTasks.map((t) => t.id),
        logSteps,
      },
    });

    if (matchedRoutine && params.routineId) {
      const updatedRoutines = rawRoutines.map((r) =>
        String(r.id ?? "") === params.routineId
          ? { ...r, lastRun: timestampStr, status: "completed" }
          : r
      );
      await tx.agent.update({
        where: { id: agent.id },
        data: {
          status: "idle",
          routines: updatedRoutines as object[],
        },
      });
    }

    return { artifact, createdTasks, pendingActions, executionLog };
  });

  return {
    provider: generated.legacyProviderName,
    modelId: generated.modelId,
    artifact: persisted.artifact,
    tasks: persisted.createdTasks,
    pendingActions: persisted.pendingActions,
    executionLog: persisted.executionLog,
  };
}
