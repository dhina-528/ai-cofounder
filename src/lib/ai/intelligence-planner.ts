import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateStructuredWithRouting } from "@/lib/ai/providers";
import { taskCategoryEnum, taskPriorityEnum } from "@/lib/validation";

export const intelligencePlanRequestSchema = z.object({
  focusArea: z.string().trim().max(400).optional(),
  persistChanges: z.boolean().default(true),
});

export const adaptiveTaskNodeSchema = z.object({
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

export const startupIntelligenceOutputSchema = z.object({
  executiveDiagnosis: z.string().trim().min(20).max(1500),
  verifiedInternalSignals: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  unverifiedAssumptions: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
  evidenceGaps: z.array(z.string().trim().min(3).max(300)).max(5).default([]),
  recommendedBlockers: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(180),
        severity: z.enum(["low", "medium", "high"]).default("medium"),
        suggestedAction: z.string().trim().min(5).max(500),
      })
    )
    .max(3)
    .default([]),
  adaptiveTasks: z.array(adaptiveTaskNodeSchema).min(2).max(6),
});

export type AdaptiveTaskNode = z.infer<typeof adaptiveTaskNodeSchema>;
export type StartupIntelligenceOutput = z.infer<typeof startupIntelligenceOutputSchema>;

/**
 * Topologically sorts adaptive tasks by `dependsOnTempIds` and strips any cyclic or unknown edges.
 */
export function orderTasksByDependency(tasks: AdaptiveTaskNode[]): {
  ordered: AdaptiveTaskNode[];
  hadCycles: boolean;
} {
  const byId = new Map(tasks.map((t) => [t.tempId, t]));
  const sanitized = tasks.map((t) => ({
    ...t,
    dependsOnTempIds: t.dependsOnTempIds.filter(
      (dep) => dep !== t.tempId && byId.has(dep)
    ),
  }));

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: AdaptiveTaskNode[] = [];
  let hadCycles = false;
  const sanitizedMap = new Map(sanitized.map((t) => [t.tempId, t]));

  function visit(node: AdaptiveTaskNode) {
    if (visited.has(node.tempId)) return;
    if (visiting.has(node.tempId)) {
      hadCycles = true;
      return;
    }
    visiting.add(node.tempId);
    for (const depId of node.dependsOnTempIds) {
      const depNode = sanitizedMap.get(depId);
      if (depNode) visit(depNode);
    }
    visiting.delete(node.tempId);
    visited.add(node.tempId);
    ordered.push(node);
  }

  for (const node of sanitized) {
    visit(node);
  }

  return { ordered, hadCycles };
}

export async function runStartupIntelligenceAndPlan(params: {
  workspaceId: string;
  focusArea?: string;
  persistChanges?: boolean;
}) {
  const workspace = await prisma.workspace.findUnique({
    where: { id: params.workspaceId },
    include: {
      milestones: { orderBy: { month: "asc" } },
      tasks: { orderBy: { createdAt: "desc" } },
      blockers: { where: { resolved: false } },
      artifacts: { orderBy: { createdAt: "desc" }, take: 10 },
      aiClone: true,
      orgKnowledge: true,
      channelIntegration: true,
    },
  });

  if (!workspace) {
    throw new Error("Workspace not found.");
  }

  const completedCount = workspace.tasks.filter((t) => t.status === "completed").length;
  const totalCount = workspace.tasks.length;
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const systemPrompt = [
    `You are the Startup Intelligence & Adaptive Planning Engine for ${workspace.name}.`,
    "CRITICAL INTEGRITY RULES:",
    "1. NEVER fabricate market research, competitor pricing, traffic numbers, or external verification.",
    "2. Only cite facts as verified if they appear in the workspace telemetry below; place all market/demand hypotheses into `unverifiedAssumptions` or `evidenceGaps`.",
    "3. Build a dependency-aware adaptive task graph (`dependsOnTempIds`) where discovery/validation tasks precede build/launch tasks.",
  ].join("\n");

  const telemetryBlock = [
    `Startup: ${workspace.name} — ${workspace.tagline}`,
    `Stage: ${workspace.stage} | Target Market: ${workspace.targetMarket}`,
    `Readiness Score: ${workspace.readinessScore}/100 | Interviews Completed: ${workspace.interviewsCompleted} | Waitlist: ${workspace.waitlistCount} | MVP Progress: ${workspace.mvpProgress}%`,
    `Task Velocity: ${completedCount}/${totalCount} completed (${completionRate}%)`,
    workspace.currentWeeklyGoal ? `Weekly Goal: ${workspace.currentWeeklyGoal}` : "",
    workspace.milestones.length
      ? `Milestones:\n${workspace.milestones
          .map((m) => `- Month ${m.month}: ${m.title} (${m.status}, ${m.progressPercent}%)`)
          .join("\n")}`
      : "No milestones defined yet.",
    workspace.blockers.length
      ? `Active Blockers:\n${workspace.blockers
          .map((b) => `- [${b.severity}] ${b.title}`)
          .join("\n")}`
      : "No active blockers.",
    workspace.orgKnowledge
      ? `Org Knowledge:\n- Value Prop: ${workspace.orgKnowledge.valueProposition}\n- Target ICP: ${workspace.orgKnowledge.targetICP}`
      : "Org Knowledge not yet populated.",
    params.focusArea ? `Requested Focus Area: ${params.focusArea}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const preferredProvider =
    workspace.channelIntegration?.preferredLlmProvider ?? "auto";

  const generated = await generateStructuredWithRouting({
    schema: startupIntelligenceOutputSchema,
    preferredProvider,
    system: systemPrompt,
    prompt: `Analyze this workspace telemetry and produce a grounded diagnostic and dependency-aware adaptive plan:\n\n${telemetryBlock}`,
    maxOutputTokens: 2400,
    temperature: 0.35,
    timeoutMs: 25000,
  });

  const { ordered, hadCycles } = orderTasksByDependency(generated.data.adaptiveTasks);
  const titleByTempId = new Map(ordered.map((t) => [t.tempId, t.title]));

  if (params.persistChanges === false) {
    return {
      provider: generated.legacyProviderName,
      modelId: generated.modelId,
      hadCycles,
      intelligence: {
        ...generated.data,
        adaptiveTasks: ordered,
      },
      persisted: null,
    };
  }

  const persisted = await prisma.$transaction(async (tx) => {
    const createdTasks = [];
    for (const node of ordered) {
      const milestone =
        workspace.milestones.find((m) => m.month === node.milestoneMonth) ??
        workspace.milestones[0] ??
        null;
      const depTitles = node.dependsOnTempIds
        .map((id) => titleByTempId.get(id))
        .filter((x): x is string => Boolean(x));

      const depNote =
        depTitles.length > 0
          ? `\n\nPrerequisites: ${depTitles.join(" -> ")}`
          : "";

      const task = await tx.task.create({
        data: {
          workspaceId: workspace.id,
          milestoneId: milestone?.id ?? null,
          title: node.title,
          description: `${node.description}${depNote}`.trim() || null,
          status: "todo",
          priority: node.priority,
          category: node.category,
          dueDate: node.dueDate,
          estimatedHours: node.estimatedHours,
          aiCoFounderTip: node.aiCoFounderTip || null,
          assignedTo: "Adaptive Planner",
        },
      });
      createdTasks.push(task);
    }

    const createdBlockers = [];
    for (const b of generated.data.recommendedBlockers) {
      const blocker = await tx.blocker.create({
        data: {
          workspaceId: workspace.id,
          title: b.title,
          severity: b.severity,
          suggestedAction: b.suggestedAction,
          resolved: false,
        },
      });
      createdBlockers.push(blocker);
    }

    const reportMarkdown = [
      `# Startup Intelligence Brief — ${workspace.name}`,
      `## Executive Diagnosis\n${generated.data.executiveDiagnosis}`,
      `## Verified Internal Telemetry\n${generated.data.verifiedInternalSignals.map((s) => `- ${s}`).join("\n")}`,
      `## Unverified Assumptions (Require Customer/Market Evidence)\n${generated.data.unverifiedAssumptions.map((a) => `- ${a}`).join("\n")}`,
      generated.data.evidenceGaps.length
        ? `## Evidence Gaps\n${generated.data.evidenceGaps.map((g) => `- ${g}`).join("\n")}`
        : "",
      `## Dependency-Ordered Action Queue\n${ordered
        .map((t, i) => {
          const deps = t.dependsOnTempIds
            .map((id) => titleByTempId.get(id))
            .filter(Boolean);
          return `${i + 1}. **${t.title}** (${t.priority}, Month ${t.milestoneMonth})${deps.length ? ` — _after: ${deps.join(", ")}_` : ""}`;
        })
        .join("\n")}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const artifact = await tx.artifact.create({
      data: {
        workspaceId: workspace.id,
        title: `Startup Intelligence Brief (${new Date().toISOString().split("T")[0]})`,
        subtitle: "Grounded telemetry diagnosis & dependency-aware adaptive plan",
        category: "strategy",
        authorAgentId: "vanguard-strategy",
        authorAgentName: "Alex Vanguard",
        authorAvatar: "⚡",
        format: "markdown",
        content: reportMarkdown,
        summary: generated.data.executiveDiagnosis.slice(0, 280),
        tags: ["intelligence", "adaptive-plan", workspace.stage],
        wordCount: reportMarkdown.split(/\s+/).filter(Boolean).length,
      },
    });

    const executionLog = await tx.executionLog.create({
      data: {
        workspaceId: workspace.id,
        routineId: "adaptive-intelligence-plan",
        agentId: "vanguard-strategy",
        agentName: "Alex Vanguard",
        agentAvatar: "⚡",
        headline: "Startup Intelligence & Adaptive Plan Generated",
        summary: `Created ${createdTasks.length} dependency-ordered tasks and ${createdBlockers.length} blocker alerts.`,
        deliverablesCreated: [artifact.id],
        tasksAdded: createdTasks.map((t) => t.id),
        logSteps: [
          {
            timestamp: new Date().toISOString(),
            type: "thought",
            text: `Evaluated ${totalCount} tasks (${completionRate}% complete) and ${workspace.blockers.length} active blockers.`,
          },
          {
            timestamp: new Date().toISOString(),
            type: "artifact",
            text: `Persisted intelligence brief "${artifact.title}" and ${createdTasks.length} ordered tasks.`,
          },
        ],
      },
    });

    return { createdTasks, createdBlockers, artifact, executionLog };
  });

  return {
    provider: generated.legacyProviderName,
    modelId: generated.modelId,
    hadCycles,
    intelligence: {
      ...generated.data,
      adaptiveTasks: ordered,
    },
    persisted,
  };
}
