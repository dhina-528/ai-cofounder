import { Prisma } from "@prisma/client";
import { initialAgents } from "@/lib/agent-data";
import { DEFAULT_AGENT_SEEDS } from "@/lib/agents/defaults";
import { initialAiClone, initialOrgKnowledge } from "@/lib/mock-knowledge";
import { generateRoadmapFromOnboarding } from "@/lib/planner";
import type {
  Agent,
  AgentDepartment,
  AgentStatus,
  PendingActionItem,
  RoutineExecutionResult,
  RoutineExecutionStep,
  StandingRoutine,
} from "@/types/agent";
import type { Artifact, ArtifactCategory, ArtifactFormat } from "@/types/artifact";
import type {
  AICloneProfile,
  ChannelIntegrations,
  CompetitorItem,
  OrgKnowledgeBase,
  PricingItem,
} from "@/types/knowledge";
import type { Milestone, MilestoneStatus } from "@/types/milestone";
import type { OnboardingFormValues, StartupProject, StartupStage } from "@/types/startup";
import type { Task, TaskCategory, TaskPriority, TaskStatus } from "@/types/task";

export const workspaceWithRelationsInclude = {
  milestones: {
    orderBy: { month: "asc" as const },
  },
  tasks: {
    orderBy: { createdAt: "desc" as const },
  },
  blockers: {
    orderBy: { createdAt: "asc" as const },
  },
  agents: {
    orderBy: { createdAt: "asc" as const },
  },
  executionLogs: {
    orderBy: { executedAt: "desc" as const },
    take: 50,
  },
  artifacts: {
    orderBy: { createdAt: "desc" as const },
  },
  aiClone: true,
  orgKnowledge: true,
  channelIntegration: true,
  pendingActions: {
    orderBy: { requestedAt: "desc" as const },
  },
} satisfies Prisma.WorkspaceInclude;

export type WorkspaceWithRelations = Prisma.WorkspaceGetPayload<{
  include: typeof workspaceWithRelationsInclude;
}>;

export interface SerializedChannelIntegrations extends ChannelIntegrations {
  hasTelegramBotToken: boolean;
  hasDiscordWebhookUrl: boolean;
}

export interface SerializedWorkspaceState {
  project: StartupProject;
  milestones: Milestone[];
  tasks: Task[];
  agents: Agent[];
  executionLogs: RoutineExecutionResult[];
  artifacts: Artifact[];
  aiClone: AICloneProfile;
  orgKnowledge: OrgKnowledgeBase;
  integrations: SerializedChannelIntegrations;
  onboardingData: OnboardingFormValues | null;
  pendingActions: PendingActionItem[];
}

function toDateOnly(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().split("T")[0];
  }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }
  return String(value);
}

function isJsonObject(item: Prisma.JsonValue): item is Prisma.JsonObject {
  return Boolean(item && typeof item === "object" && !Array.isArray(item));
}

function parseCompetitors(raw: Prisma.JsonValue): CompetitorItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isJsonObject).map((item) => ({
    name: String(item.name ?? ""),
    weakness: String(item.weakness ?? ""),
    ourAdvantage: String(item.ourAdvantage ?? ""),
  }));
}

function parsePricingTiers(raw: Prisma.JsonValue): PricingItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isJsonObject).map((item) => ({
    name: String(item.name ?? ""),
    price: String(item.price ?? ""),
    features: String(item.features ?? ""),
  }));
}

function parseRoutines(raw: Prisma.JsonValue, agentSlug: string): StandingRoutine[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isJsonObject).map((item, idx) => ({
    id: typeof item.id === "string" && item.id ? item.id : `rt-${agentSlug}-${idx + 1}`,
    agentId: agentSlug,
    name: String(item.name ?? "Standing Routine"),
    description: String(item.description ?? ""),
    schedule: String(item.schedule ?? "On-Demand"),
    ...(typeof item.lastRun === "string" ? { lastRun: item.lastRun } : {}),
    ...(typeof item.nextRun === "string" ? { nextRun: item.nextRun } : {}),
    status:
      item.status === "running" || item.status === "completed" ? item.status : "ready",
    actionType: (typeof item.actionType === "string"
      ? item.actionType
      : "triage_briefing") as StandingRoutine["actionType"],
    ...(typeof item.autoApproveInternal === "boolean"
      ? { autoApproveInternal: item.autoApproveInternal }
      : {}),
  }));
}

function parseLogSteps(raw: Prisma.JsonValue): RoutineExecutionStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isJsonObject).map((item) => ({
    step: String(item.step ?? ""),
    timestamp: String(item.timestamp ?? ""),
    detail: String(item.detail ?? ""),
  }));
}

export function serializeWorkspaceState(
  workspace: WorkspaceWithRelations
): SerializedWorkspaceState {
  const milestones: Milestone[] = workspace.milestones.map((m) => ({
    id: m.id,
    month: m.month,
    monthName: m.monthName,
    title: m.title,
    description: m.description,
    targetDate: m.targetDate,
    status: m.status as MilestoneStatus,
    progressPercent: m.progressPercent,
    keyDeliverables: m.keyDeliverables,
    ...(m.metricTarget ? { metricTarget: m.metricTarget } : {}),
  }));

  const tasks: Task[] = workspace.tasks.map((t) => ({
    id: t.id,
    ...(t.milestoneId ? { milestoneId: t.milestoneId } : {}),
    title: t.title,
    ...(t.description ? { description: t.description } : {}),
    status: t.status as TaskStatus,
    priority: t.priority as TaskPriority,
    category: t.category as TaskCategory,
    dueDate: t.dueDate,
    ...(t.estimatedHours != null ? { estimatedHours: t.estimatedHours } : {}),
    ...(t.aiCoFounderTip ? { aiCoFounderTip: t.aiCoFounderTip } : {}),
    ...(t.assignedTo ? { assignedTo: t.assignedTo } : {}),
    dependsOnTaskIds: Array.isArray(t.dependsOnTaskIds) ? t.dependsOnTaskIds : [],
  }));

  const tasksRemaining = tasks.filter((t) => t.status !== "completed").length;

  const project: StartupProject = {
    id: workspace.id,
    name: workspace.name,
    tagline: workspace.tagline,
    ...(workspace.description ? { description: workspace.description } : {}),
    targetMarket: workspace.targetMarket,
    stage: workspace.stage as StartupStage,
    progressPercent: workspace.progressPercent,
    readinessScore: workspace.readinessScore,
    currentWeeklyGoal: workspace.currentWeeklyGoal,
    createdAt: toDateOnly(workspace.createdAt),
    updatedAt: toDateOnly(workspace.updatedAt),
    founder: {
      name: workspace.founderName,
      role: workspace.founderRole,
      avatarUrl: workspace.founderAvatarUrl ?? "",
    },
    metrics: {
      interviewsCompleted: workspace.interviewsCompleted,
      waitlistCount: workspace.waitlistCount,
      mvpProgress: workspace.mvpProgress,
      tasksRemainingThisWeek: tasksRemaining,
    },
    ...(isJsonObject(workspace.financials)
      ? {
          financials: {
            cashOnHand: Number(workspace.financials.cashOnHand ?? 0),
            monthlyBurn: Number(workspace.financials.monthlyBurn ?? 0),
            monthlyRevenue: Number(workspace.financials.monthlyRevenue ?? 0),
            monthlyGrowthPercent: Number(workspace.financials.monthlyGrowthPercent ?? 0),
          },
        }
      : {}),
    blockers: workspace.blockers.map((b) => ({
      id: b.id,
      title: b.title,
      severity:
        b.severity === "low" || b.severity === "high" ? b.severity : "medium",
      suggestedAction: b.suggestedAction,
      resolved: Boolean(b.resolved),
    })),
  };

  const agents: Agent[] = workspace.agents.map((a) => ({
    id: a.slug,
    displayName: a.displayName,
    role: a.role,
    department: a.department as AgentDepartment,
    avatar: a.avatar,
    color: a.color,
    model: a.model,
    enabled: a.enabled,
    schedule: a.schedule,
    status: (a.status === "running" ? "running" : "idle") as AgentStatus,
    skills: a.skills,
    systemPrompt: a.systemPrompt,
    routines: parseRoutines(a.routines, a.slug),
  }));

  const executionLogs: RoutineExecutionResult[] = workspace.executionLogs.map((l) => ({
    id: l.id,
    routineId: l.routineId,
    agentId: l.agentId,
    agentName: l.agentName,
    agentAvatar: l.agentAvatar,
    executedAt:
      l.executedAt instanceof Date ? l.executedAt.toISOString() : String(l.executedAt),
    headline: l.headline,
    summary: l.summary,
    deliverablesCreated: l.deliverablesCreated,
    tasksAdded: l.tasksAdded,
    logSteps: parseLogSteps(l.logSteps),
  }));

  const artifacts: Artifact[] = workspace.artifacts.map((a) => ({
    id: a.id,
    title: a.title,
    ...(a.subtitle ? { subtitle: a.subtitle } : {}),
    category: a.category as ArtifactCategory,
    authorAgentId: a.authorAgentId,
    authorAgentName: a.authorAgentName,
    authorAvatar: a.authorAvatar,
    format: a.format as ArtifactFormat,
    content: a.content,
    summary: a.summary,
    tags: a.tags,
    createdAt: toDateOnly(a.createdAt),
    ...(a.wordCount != null ? { wordCount: a.wordCount } : {}),
    isPinned: a.isPinned,
  }));

  const aiClone: AICloneProfile = workspace.aiClone
    ? {
        founderName: workspace.aiClone.founderName,
        founderRole: workspace.aiClone.founderRole,
        decisionPrinciples: workspace.aiClone.decisionPrinciples,
        vetoRules: workspace.aiClone.vetoRules,
        communicationTone: (["direct", "analytical", "inspirational", "concise"].includes(
          workspace.aiClone.communicationTone
        )
          ? workspace.aiClone.communicationTone
          : "concise") as AICloneProfile["communicationTone"],
        pastMistakes: workspace.aiClone.pastMistakes,
      }
    : {
        ...initialAiClone,
        founderName: workspace.founderName || initialAiClone.founderName,
        founderRole: workspace.founderRole || initialAiClone.founderRole,
      };

  const orgKnowledge: OrgKnowledgeBase = workspace.orgKnowledge
    ? {
        companyIdentity: workspace.orgKnowledge.companyIdentity,
        brandVoice: workspace.orgKnowledge.brandVoice,
        valueProposition: workspace.orgKnowledge.valueProposition,
        targetICP: workspace.orgKnowledge.targetICP,
        elevatorPitch: workspace.orgKnowledge.elevatorPitch,
        competitors: parseCompetitors(workspace.orgKnowledge.competitors),
        pricingTiers: parsePricingTiers(workspace.orgKnowledge.pricingTiers),
      }
    : initialOrgKnowledge;

  const ci = workspace.channelIntegration;
  // Never decrypt or expose stored secret tokens/webhook URLs to the browser.
  const integrations: SerializedChannelIntegrations = {
    telegramBotToken: "",
    telegramChatId: ci?.telegramChatId ?? "",
    telegramEnabled: ci?.telegramEnabled ?? false,
    discordWebhookUrl: "",
    discordEnabled: ci?.discordEnabled ?? false,
    preferredLlmProvider: (["gemini", "anthropic", "openai", "local_heuristic"].includes(
      ci?.preferredLlmProvider ?? ""
    )
      ? ci!.preferredLlmProvider
      : "gemini") as ChannelIntegrations["preferredLlmProvider"],
    hasTelegramBotToken: Boolean(ci?.telegramBotTokenEncrypted),
    hasDiscordWebhookUrl: Boolean(ci?.discordWebhookUrlEncrypted),
  };

  const onboardingData =
    workspace.onboardingData && typeof workspace.onboardingData === "object"
      ? (workspace.onboardingData as unknown as OnboardingFormValues)
      : null;

  const pendingActions: PendingActionItem[] = (workspace.pendingActions ?? []).map((p) => ({
    id: p.id,
    workspaceId: p.workspaceId,
    agentId: p.agentId,
    actionType: p.actionType,
    title: p.title,
    description: p.description,
    payload: isJsonObject(p.payload) ? (p.payload as Record<string, unknown>) : {},
    status:
      p.status === "approved" || p.status === "rejected" ? p.status : "pending",
    requestedAt:
      p.requestedAt instanceof Date ? p.requestedAt.toISOString() : String(p.requestedAt),
    ...(p.resolvedAt
      ? {
          resolvedAt:
            p.resolvedAt instanceof Date
              ? p.resolvedAt.toISOString()
              : String(p.resolvedAt),
        }
      : {}),
  }));

  return {
    project,
    milestones,
    tasks,
    agents,
    executionLogs,
    artifacts,
    aiClone,
    orgKnowledge,
    integrations,
    onboardingData,
    pendingActions,
  };
}

export async function seedDefaultWorkspaceRelations(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  onboardingData?: OnboardingFormValues | null,
  options?: {
    skipMilestonesAndTasks?: boolean;
    founderName?: string;
    founderRole?: string;
  }
): Promise<void> {
  if (!options?.skipMilestonesAndTasks && onboardingData) {
    const startupName = onboardingData.name.trim() || "My New Startup";
    const tagline = onboardingData.tagline.trim() || "Transforming vision into traction";
    const targetMarket =
      onboardingData.targetAudience.trim() || "Early market adopters & decision makers";
    const challenge =
      onboardingData.biggestChallenge.trim() || "Securing target customer discovery interviews";

    const roadmap = generateRoadmapFromOnboarding(onboardingData);
    const milestoneIdMap = new Map<string, string>();

    for (const m of roadmap) {
      const created = await tx.milestone.create({
        data: {
          workspaceId,
          month: m.month,
          monthName: m.monthName,
          title: m.title,
          description: m.description,
          targetDate: m.targetDate,
          status: m.status,
          progressPercent: m.progressPercent,
          keyDeliverables: m.keyDeliverables,
          metricTarget: m.metricTarget ?? null,
        },
      });
      milestoneIdMap.set(m.id, created.id);
    }

    const defaultTasks = [
      {
        milestoneId: milestoneIdMap.get("m-1") ?? null,
        title: `Conduct 5 discovery calls with ${targetMarket}`,
        description: `Test whether "${tagline}" is an urgent hair-on-fire priority.`,
        status: "in_progress",
        priority: "urgent",
        category: "validation",
        dueDate: "Today",
        estimatedHours: 2.5,
        aiCoFounderTip:
          "Never pitch your solution first. Ask what they currently pay in time and money to deal with it.",
      },
      {
        milestoneId: milestoneIdMap.get("m-1") ?? null,
        title: `Launch waitlist landing page for ${startupName}`,
        description: `Deploy clean landing page highlighting: "${tagline}" and measure click-through rate.`,
        status: "todo",
        priority: "high",
        category: "marketing",
        dueDate: "This Week",
        estimatedHours: 2.0,
        aiCoFounderTip:
          "Keep form friction minimal: require only email and one qualifying question.",
      },
      {
        milestoneId: milestoneIdMap.get("m-1") ?? null,
        title: `Map competitive alternatives and current workarounds`,
        description: `Analyze how prospective users currently solve ${challenge}.`,
        status: "todo",
        priority: "medium",
        category: "validation",
        dueDate: "This Week",
        estimatedHours: 1.5,
        aiCoFounderTip: "Your biggest competitor is almost always Excel or doing nothing.",
      },
      {
        milestoneId: milestoneIdMap.get("m-2") ?? null,
        title: `Wireframe the core single-feature prototype loop`,
        description: `Deconstruct the workflow so users reach the 'aha' moment in under 60 seconds.`,
        status: "todo",
        priority: "high",
        category: "product",
        dueDate: "Next Week",
        estimatedHours: 3.0,
        aiCoFounderTip:
          "Kill every tertiary feature that doesn't directly solve the primary pain point.",
      },
      {
        milestoneId: milestoneIdMap.get("m-3") ?? null,
        title: `Configure checkout & terms for ${onboardingData.monetization.trim() || "subscription tier"}`,
        description: `Set up initial payment collection and draft pilot agreement terms.`,
        status: "todo",
        priority: "medium",
        category: "tech",
        dueDate: "Month 3",
        estimatedHours: 2.0,
        aiCoFounderTip:
          "Charging even $99 in beta is the only honest validation of product value.",
      },
    ];

    for (const task of defaultTasks) {
      await tx.task.create({
        data: {
          workspaceId,
          ...task,
        },
      });
    }

    await tx.blocker.create({
      data: {
        workspaceId,
        title: challenge,
        severity: "high",
        suggestedAction:
          "Run personalized cold outreach on LinkedIn with zero-pitch question framework.",
      },
    });
  }

  for (const agent of initialAgents) {
    await tx.agent.create({
      data: {
        workspaceId,
        slug: agent.id,
        displayName: agent.displayName,
        role: agent.role,
        department: agent.department,
        avatar: agent.avatar,
        color: agent.color,
        model: agent.model,
        enabled: agent.enabled,
        schedule: agent.schedule,
        status: "idle",
        skills: agent.skills,
        systemPrompt: agent.systemPrompt,
        routines: agent.routines as unknown as Prisma.InputJsonValue,
      },
    });
  }

  await tx.aiClone.create({
    data: {
      workspaceId,
      founderName: options?.founderName || initialAiClone.founderName,
      founderRole: options?.founderRole || initialAiClone.founderRole,
      decisionPrinciples: initialAiClone.decisionPrinciples,
      vetoRules: initialAiClone.vetoRules,
      communicationTone: initialAiClone.communicationTone,
      pastMistakes: initialAiClone.pastMistakes,
    },
  });

  if (onboardingData) {
    const startupName = onboardingData.name.trim() || "My New Startup";
    const tagline = onboardingData.tagline.trim() || "Transforming vision into traction";
    const description = onboardingData.description.trim();
    const targetMarket =
      onboardingData.targetAudience.trim() || "Early market adopters & decision makers";
    const challenge =
      onboardingData.biggestChallenge.trim() || "Securing target customer discovery interviews";

    await tx.orgKnowledge.create({
      data: {
        workspaceId,
        companyIdentity: `${startupName} – ${tagline}`,
        brandVoice: "Direct, customer-obsessed, execution-focused",
        valueProposition: description || tagline,
        targetICP: targetMarket,
        elevatorPitch: `${startupName} helps ${targetMarket} solve ${challenge} via ${tagline}.`,
        competitors: [],
        pricingTiers: onboardingData.monetization.trim()
          ? [
              {
                name: "Core Plan",
                price: onboardingData.monetization.trim(),
                features: tagline,
              },
            ]
          : [],
      },
    });
  } else {
    await tx.orgKnowledge.create({
      data: {
        workspaceId,
        companyIdentity: initialOrgKnowledge.companyIdentity,
        brandVoice: initialOrgKnowledge.brandVoice,
        valueProposition: initialOrgKnowledge.valueProposition,
        targetICP: initialOrgKnowledge.targetICP,
        elevatorPitch: initialOrgKnowledge.elevatorPitch,
        competitors: initialOrgKnowledge.competitors as unknown as Prisma.InputJsonValue,
        pricingTiers: initialOrgKnowledge.pricingTiers as unknown as Prisma.InputJsonValue,
      },
    });
  }

  await tx.channelIntegration.create({
    data: {
      workspaceId,
      preferredLlmProvider: "gemini",
    },
  });

  if (tx.agentConfig?.createMany) {
    await tx.agentConfig.createMany({
      data: DEFAULT_AGENT_SEEDS.map((seed) => ({
        workspaceId,
        agentKey: seed.agentKey,
        displayName: seed.displayName,
        role: seed.role,
        department: seed.department,
        systemPrompt: seed.systemPrompt,
        modelPreference: seed.modelPreference,
        permissionsJson: seed.permissions as Prisma.InputJsonValue,
      })),
      skipDuplicates: true,
    });
  }
}

export async function syncWorkspaceProgress(
  tx: Prisma.TransactionClient,
  workspaceId: string
): Promise<WorkspaceWithRelations> {
  const workspace = await tx.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    include: workspaceWithRelationsInclude,
  });

  for (const m of workspace.milestones) {
    const assignedTasks = workspace.tasks.filter((t) => t.milestoneId === m.id);
    if (assignedTasks.length === 0) continue;

    const completedCount = assignedTasks.filter((t) => t.status === "completed").length;
    const mPercent = Math.round((completedCount / assignedTasks.length) * 100);
    const mStatus =
      mPercent === 100
        ? "completed"
        : mPercent > 0
        ? "in_progress"
        : m.status === "completed"
        ? "in_progress"
        : m.status;

    if (m.progressPercent !== mPercent || m.status !== mStatus) {
      await tx.milestone.update({
        where: { id: m.id },
        data: { progressPercent: mPercent, status: mStatus },
      });
    }
  }

  const totalTasks = workspace.tasks.length;
  const completedTasks = workspace.tasks.filter((t) => t.status === "completed").length;
  const ratio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const progressPercent = Math.round(ratio * 100);
  const interviewBonus = Math.min(20, (workspace.interviewsCompleted || 0) * 2);
  const readinessScore = Math.min(
    99,
    Math.max(35, Math.round(35 + ratio * 45 + interviewBonus + workspace.readinessBonus))
  );
  const mvpProgress = totalTasks > 0 ? Math.min(100, Math.round(progressPercent * 0.9 + 10)) : 0;

  return tx.workspace.update({
    where: { id: workspaceId },
    data: {
      progressPercent,
      readinessScore,
      mvpProgress,
    },
    include: workspaceWithRelationsInclude,
  });
}

export async function loadSerializedWorkspace(
  workspaceId: string,
  db: Prisma.TransactionClient | typeof import("@/lib/prisma").prisma
): Promise<SerializedWorkspaceState | null> {
  const workspace = await db.workspace.findUnique({
    where: { id: workspaceId },
    include: workspaceWithRelationsInclude,
  });
  if (!workspace) return null;
  return serializeWorkspaceState(workspace);
}
