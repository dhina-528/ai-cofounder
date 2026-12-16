import {
  AgentKey,
  ConfidenceLevel,
  IntelligenceType,
  MemoryCategory,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import { initialAgents } from "@/lib/agent-data";
import { DEFAULT_AGENT_SEEDS } from "@/lib/agents/defaults";
import { encryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { startupAnalysisOutputSchema } from "@/lib/ai/startup-analyzer";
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
import type {
  OnboardingFormValues,
  ProjectLinks,
  ProjectMonitoringSnapshot,
  StartupProject,
  StartupStage,
  TailoredStartupAnalysis,
} from "@/types/startup";
import type { Task, TaskCategory, TaskPriority, TaskStatus } from "@/types/task";

export const tailoredAnalysisPayloadSchema = startupAnalysisOutputSchema.extend({
  mode: z.enum(["live", "fallback"]).default("fallback"),
  provider: z.string().trim().min(1).max(100).default("local_heuristic"),
});

export function parseTailoredAnalysis(raw: unknown): TailoredStartupAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = tailoredAnalysisPayloadSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    ...parsed.data,
    calibratedReadinessScore: Math.round(
      Math.min(85, Math.max(15, parsed.data.calibratedReadinessScore))
    ),
  };
}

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
  integrations: true,
  pendingActions: {
    orderBy: { requestedAt: "desc" as const },
  },
  startupProfile: true,
} satisfies Prisma.WorkspaceInclude;

export function stripSecretsFromOnboardingData(
  data: OnboardingFormValues
): OnboardingFormValues {
  const {
    githubAccessToken: _ghToken,
    monitoringApiKey: _monKey,
    ...rest
  } = data;
  void _ghToken;
  void _monKey;
  if (rest.projectLinks) {
    const {
      hasGithubAccessToken: _hasGh,
      hasMonitoringApiKey: _hasMon,
      ...cleanLinks
    } = rest.projectLinks;
    void _hasGh;
    void _hasMon;
    return { ...rest, projectLinks: cleanLinks };
  }
  return rest;
}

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
  onboardingCompleted?: boolean;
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

  const healthBreakdown = isJsonObject(
    workspace.startupProfile?.healthBreakdownJson ?? null
  )
    ? (workspace.startupProfile!.healthBreakdownJson as Prisma.JsonObject)
    : null;
  const onboardingDataRaw =
    workspace.onboardingData && typeof workspace.onboardingData === "object"
      ? (workspace.onboardingData as unknown as OnboardingFormValues)
      : null;

  const githubIntegration = Array.isArray(
    (workspace as { integrations?: unknown[] }).integrations
  )
    ? (
        workspace as {
          integrations: Array<{
            provider: string;
            encryptedSecret?: string | null;
            configJson?: Prisma.JsonValue;
          }>;
        }
      ).integrations.find((i) => i.provider === "GITHUB")
    : undefined;
  const githubConfig =
    githubIntegration?.configJson && isJsonObject(githubIntegration.configJson)
      ? githubIntegration.configJson
      : null;

  const rawLinks =
    (healthBreakdown && isJsonObject(healthBreakdown.projectLinks ?? null)
      ? (healthBreakdown.projectLinks as Record<string, unknown>)
      : null) ??
    (onboardingDataRaw?.projectLinks &&
    typeof onboardingDataRaw.projectLinks === "object"
      ? (onboardingDataRaw.projectLinks as Record<string, unknown>)
      : null);

  const hasGithubAccessToken = Boolean(githubIntegration?.encryptedSecret);
  const hasMonitoringApiKey = Boolean(githubConfig?.monitoringApiKeyEncrypted);

  const projectLinks: ProjectLinks | undefined =
    rawLinks || hasGithubAccessToken || hasMonitoringApiKey
      ? {
          ...(typeof rawLinks?.websiteUrl === "string" && rawLinks.websiteUrl
            ? { websiteUrl: rawLinks.websiteUrl }
            : {}),
          ...(typeof rawLinks?.githubRepoUrl === "string" &&
          rawLinks.githubRepoUrl
            ? { githubRepoUrl: rawLinks.githubRepoUrl }
            : {}),
          ...(typeof rawLinks?.demoUrl === "string" && rawLinks.demoUrl
            ? { demoUrl: rawLinks.demoUrl }
            : {}),
          ...(typeof rawLinks?.docsUrl === "string" && rawLinks.docsUrl
            ? { docsUrl: rawLinks.docsUrl }
            : {}),
          ...(typeof rawLinks?.analyticsUrl === "string" &&
          rawLinks.analyticsUrl
            ? { analyticsUrl: rawLinks.analyticsUrl }
            : {}),
          ...(typeof rawLinks?.socialUrl === "string" && rawLinks.socialUrl
            ? { socialUrl: rawLinks.socialUrl }
            : {}),
          ...(typeof rawLinks?.monitoringHealthEndpoint === "string" &&
          rawLinks.monitoringHealthEndpoint
            ? { monitoringHealthEndpoint: rawLinks.monitoringHealthEndpoint }
            : {}),
          ...(typeof rawLinks?.monitoringEnabled === "boolean"
            ? { monitoringEnabled: rawLinks.monitoringEnabled }
            : {}),
          ...(rawLinks?.monitoringCadence === "manual" ||
          rawLinks?.monitoringCadence === "daily" ||
          rawLinks?.monitoringCadence === "realtime"
            ? { monitoringCadence: rawLinks.monitoringCadence }
            : {}),
          hasGithubAccessToken,
          hasMonitoringApiKey,
        }
      : undefined;

  const monitoringSnapshot =
    healthBreakdown && isJsonObject(healthBreakdown.monitoringSnapshot ?? null)
      ? (healthBreakdown.monitoringSnapshot as unknown as ProjectMonitoringSnapshot)
      : null;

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
    ...(projectLinks ? { projectLinks } : {}),
    ...(monitoringSnapshot ? { monitoringSnapshot } : {}),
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

  const onboardingCompleted = workspace.startupProfile
    ? workspace.startupProfile.onboardingCompleted
    : true;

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
    onboardingCompleted,
  };
}

export interface FounderProfileSeedFields {
  background?: string | null;
  skills?: string[];
  technicalExperience?: string | null;
  businessExperience?: string | null;
  availableHoursPerWeek?: number | null;
  availableBudget?: number | null;
  strengths?: string | null;
  supportAreas?: string | null;
  workingStyle?: string | null;
  personalGoals?: string | null;
}

export interface StartupProfileSeedOverrides {
  category?: string | null;
  timeline?: string | null;
  budget?: number | null;
}

export function buildStartupAgentContextSuffix(
  onboardingData?: OnboardingFormValues | null,
  analysis?: TailoredStartupAnalysis | null
): string {
  if (!onboardingData && !analysis) return "";
  const name = onboardingData?.name?.trim() || "this startup";
  const tagline =
    onboardingData?.tagline?.trim() ||
    analysis?.orgKnowledge.companyIdentity ||
    "core value proposition";
  const stage = onboardingData?.currentStage || "ideation";
  const targetMarket =
    onboardingData?.targetAudience?.trim() ||
    analysis?.orgKnowledge.targetICP ||
    "target buyers";
  const industry = onboardingData?.industry?.trim();
  const weeklyGoal = analysis?.weeklyGoal?.trim();

  return `\n\nActive Startup Context: ${name} — "${tagline}" (Stage: ${stage}, Target Market: ${targetMarket}${
    industry ? `, Industry: ${industry}` : ""
  }${weeklyGoal ? `, Weekly Goal: ${weeklyGoal}` : ""}).`;
}

export function applyStartupContextToPrompt(basePrompt: string, suffix: string): string {
  if (!suffix) return basePrompt;
  const cleaned = basePrompt.replace(/\n\nActive Startup Context:[\s\S]*$/, "");
  return `${cleaned}${suffix}`;
}

function buildBlueprintMarkdown(
  startupName: string,
  onboardingData: OnboardingFormValues | null | undefined,
  analysis: TailoredStartupAnalysis
): string {
  const lines: string[] = [
    `# ${startupName} — Tailored Startup Analysis & 90-Day Blueprint`,
    "",
    `- **Analysis Mode:** ${analysis.mode} (${analysis.provider})`,
    `- **Calibrated Readiness Score:** ${analysis.calibratedReadinessScore}/100`,
    `- **Stage Assessment:** ${analysis.recommendedStageAssessment}`,
    `- **Current Weekly Goal:** ${analysis.weeklyGoal}`,
    "",
    "## Executive Diagnosis",
    analysis.executiveDiagnosis,
    "",
    "## Strengths",
    ...analysis.strengths.map((s) => `- ${s}`),
    "",
    "## Key Risks",
    ...analysis.keyRisks.map((r) => `- ${r}`),
    "",
    "## Unverified Assumptions (To Test)",
    ...analysis.unverifiedAssumptions.map((a) => `- ${a}`),
    "",
    "## Evidence Gaps",
    ...analysis.evidenceGaps.map((g) => `- ${g}`),
    "",
    "## 30-60-90 Day Tailored Milestones",
  ];

  for (const m of analysis.milestones) {
    lines.push(
      `### Month ${m.month}: ${m.title}`,
      `${m.description}`,
      `- **Metric Target:** ${m.metricTarget}`,
      ...m.keyDeliverables.map((d) => `- Deliverable: ${d}`),
      ""
    );
  }

  if (analysis.competitorHypotheses.length > 0) {
    lines.push("## Competitive Hypotheses (Requires Buyer Verification)");
    for (const c of analysis.competitorHypotheses) {
      lines.push(
        `- **${c.name}** — Weakness: ${c.weakness} | Our Advantage: ${c.ourAdvantage}`
      );
    }
    lines.push("");
  }

  if (onboardingData?.founderBackground || onboardingData?.availableHoursPerWeek != null) {
    lines.push(
      "## Founder Constraints & Context",
      `- Weekly Bandwidth: ${
        onboardingData.availableHoursPerWeek != null
          ? `${onboardingData.availableHoursPerWeek} hrs/week`
          : "Not specified"
      }`,
      `- Starting Budget: ${
        onboardingData.availableBudget != null
          ? `$${onboardingData.availableBudget}`
          : "Not specified"
      }`
    );
  }

  return lines.join("\n");
}

function buildTailoredMemoryRows(
  workspaceId: string,
  startupName: string,
  onboardingData: OnboardingFormValues | null | undefined,
  analysis: TailoredStartupAnalysis
): Array<{
  workspaceId: string;
  category: MemoryCategory;
  content: string;
  sourceType: string;
  confidence: ConfidenceLevel;
}> {
  const stage = onboardingData?.currentStage ?? "ideation";
  const problemOrIdea =
    onboardingData?.description?.trim() ||
    onboardingData?.tagline?.trim() ||
    analysis.orgKnowledge.valueProposition;
  const solution = onboardingData?.proposedSolution?.trim();
  const targetCustomer =
    onboardingData?.targetAudience?.trim() || analysis.orgKnowledge.targetICP;
  const geo = onboardingData?.geographicMarket?.trim();
  const traction = onboardingData?.currentTraction?.trim();

  const founderParts: string[] = [];
  if (onboardingData?.founderBackground?.trim()) {
    founderParts.push(`Background: ${onboardingData.founderBackground.trim()}`);
  }
  if (onboardingData?.founderSkills?.length) {
    founderParts.push(`Skills: ${onboardingData.founderSkills.join(", ")}`);
  }
  if (onboardingData?.availableHoursPerWeek != null) {
    founderParts.push(`Weekly bandwidth: ${onboardingData.availableHoursPerWeek} hrs/week`);
  }
  if (onboardingData?.availableBudget != null) {
    founderParts.push(`Available budget: $${onboardingData.availableBudget}`);
  }
  if (onboardingData?.teamSize != null) {
    founderParts.push(`Team size: ${onboardingData.teamSize}`);
  }
  if (onboardingData?.supportAreas?.trim()) {
    founderParts.push(`Support focus: ${onboardingData.supportAreas.trim()}`);
  }
  if (onboardingData?.biggestChallenge?.trim()) {
    founderParts.push(`Primary bottleneck: ${onboardingData.biggestChallenge.trim()}`);
  }

  return [
    {
      workspaceId,
      category: MemoryCategory.STARTUP,
      content: `Startup "${startupName}" (${stage} stage): ${problemOrIdea}${
        solution ? ` | Proposed solution: ${solution}` : ""
      }${traction ? ` | Reported traction: ${traction}` : ""} | Calibrated readiness: ${
        analysis.calibratedReadinessScore
      }/100. Diagnosis: ${analysis.executiveDiagnosis}`,
      sourceType: "onboarding_analysis",
      confidence: ConfidenceLevel.CONFIRMED,
    },
    {
      workspaceId,
      category: MemoryCategory.CUSTOMER,
      content: `Target ICP: ${targetCustomer}${
        geo ? ` (${geo})` : ""
      }. Value proposition: ${analysis.orgKnowledge.valueProposition}`,
      sourceType: "onboarding_analysis",
      confidence: ConfidenceLevel.CONFIRMED,
    },
    {
      workspaceId,
      category: MemoryCategory.FOUNDER,
      content:
        founderParts.length > 0
          ? `Founder profile & constraints — ${founderParts.join("; ")}`
          : `Founder weekly focus for ${startupName}: ${analysis.weeklyGoal}`,
      sourceType: "onboarding_analysis",
      confidence: ConfidenceLevel.CONFIRMED,
    },
  ];
}

export async function applyTailoredAnalysisToWorkspace(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  onboardingData: OnboardingFormValues | null | undefined,
  analysis: TailoredStartupAnalysis,
  options?: {
    userId?: string;
    replaceStarterPlan?: boolean;
    skipMilestonesAndTasks?: boolean;
    skipOrgKnowledgeAndCompetitors?: boolean;
    founderProfile?: FounderProfileSeedFields;
    startupProfileOverrides?: StartupProfileSeedOverrides;
  }
): Promise<{
  roadmapId: string | null;
  startupProfile: unknown;
  founderProfile: unknown;
}> {
  const startupName =
    onboardingData?.name?.trim() ||
    analysis.orgKnowledge.companyIdentity.split("—")[0]?.trim() ||
    "My New Startup";
  const tagline = onboardingData?.tagline?.trim() || analysis.orgKnowledge.valueProposition;
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let roadmapId: string | null = null;
  let startupProfile: unknown = null;
  let founderProfile: unknown = null;

  if (options?.replaceStarterPlan && !options?.skipMilestonesAndTasks) {
    await tx.task.deleteMany({
      where: { workspaceId, status: { not: "completed" } },
    });
    await tx.milestone.deleteMany({
      where: { workspaceId, status: { not: "completed" } },
    });
    await tx.blocker.deleteMany({
      where: { workspaceId, resolved: false },
    });
  }

  if (!options?.skipMilestonesAndTasks) {
    if (tx.roadmap?.create) {
      const existingRoadmap = tx.roadmap.findFirst
        ? await tx.roadmap.findFirst({
            where: { workspaceId },
            select: { id: true },
          })
        : null;
      if (existingRoadmap) {
        roadmapId = existingRoadmap.id;
      } else {
        const roadmap = await tx.roadmap.create({
          data: {
            workspaceId,
            title: `${startupName} — 90-Day Execution Roadmap`,
            horizonDays: 90,
          },
        });
        roadmapId = roadmap.id;
      }
    }

    const milestoneIdByMonth = new Map<number, string>();
    const sortedMilestones = [...analysis.milestones].sort((a, b) => a.month - b.month);
    for (const m of sortedMilestones) {
      const created = await tx.milestone.create({
        data: {
          workspaceId,
          ...(roadmapId ? { roadmapId } : {}),
          month: m.month,
          monthName: m.monthName,
          title: m.title,
          description: m.description,
          targetDate: new Date(now + m.month * 30 * dayMs).toISOString().split("T")[0],
          status: m.month === 1 ? "in_progress" : "planned",
          progressPercent: 0,
          keyDeliverables: m.keyDeliverables,
          deliverablesJson: m.keyDeliverables as unknown as Prisma.InputJsonValue,
          metricTarget: m.metricTarget ?? null,
        },
      });
      milestoneIdByMonth.set(m.month, created.id);
    }

    const tempIdToTaskId = new Map<string, string>();
    const createdTasksMeta: Array<{
      createdId: string;
      dependsOnTempIds: string[];
      alreadyResolvedIds: string[];
    }> = [];

    for (let idx = 0; idx < analysis.tasks.length; idx++) {
      const t = analysis.tasks[idx];
      const alreadyResolvedIds = Array.from(
        new Set(
          (t.dependsOnTempIds ?? [])
            .map((depTempId) => tempIdToTaskId.get(depTempId))
            .filter((id): id is string => Boolean(id))
        )
      );

      const created = await tx.task.create({
        data: {
          workspaceId,
          milestoneId: milestoneIdByMonth.get(t.milestoneMonth) ?? null,
          title: t.title,
          description: t.description || null,
          status: idx === 0 && alreadyResolvedIds.length === 0 ? "in_progress" : "todo",
          priority: t.priority,
          category: t.category,
          dueDate: t.dueDate,
          estimatedHours: t.estimatedHours,
          aiCoFounderTip: t.aiCoFounderTip || null,
          dependsOnTaskIds: alreadyResolvedIds,
        },
      });

      tempIdToTaskId.set(t.tempId, created.id);
      createdTasksMeta.push({
        createdId: created.id,
        dependsOnTempIds: t.dependsOnTempIds ?? [],
        alreadyResolvedIds,
      });
    }

    const dependencyRows: Array<{
      workspaceId: string;
      predecessorId: string;
      successorId: string;
    }> = [];

    for (const meta of createdTasksMeta) {
      const resolvedIds = Array.from(
        new Set(
          meta.dependsOnTempIds
            .map((depTempId) => tempIdToTaskId.get(depTempId))
            .filter((id): id is string => Boolean(id) && id !== meta.createdId)
        )
      );

      if (
        resolvedIds.length !== meta.alreadyResolvedIds.length ||
        resolvedIds.some((id, idx) => id !== meta.alreadyResolvedIds[idx])
      ) {
        await tx.task.update({
          where: { id: meta.createdId },
          data: { dependsOnTaskIds: resolvedIds },
        });
      }

      for (const predecessorId of resolvedIds) {
        dependencyRows.push({
          workspaceId,
          predecessorId,
          successorId: meta.createdId,
        });
      }
    }

    if (tx.taskDependency?.createMany && dependencyRows.length > 0) {
      await tx.taskDependency.createMany({
        data: dependencyRows,
        skipDuplicates: true,
      });
    }

    for (const b of analysis.blockers) {
      await tx.blocker.create({
        data: {
          workspaceId,
          title: b.title,
          severity: b.severity,
          suggestedAction: b.suggestedAction,
        },
      });
    }
  }

  if (!options?.skipOrgKnowledgeAndCompetitors) {
    const orgPayload = {
      companyIdentity: analysis.orgKnowledge.companyIdentity,
      brandVoice: analysis.orgKnowledge.brandVoice,
      valueProposition: analysis.orgKnowledge.valueProposition,
      targetICP: analysis.orgKnowledge.targetICP,
      elevatorPitch: analysis.orgKnowledge.elevatorPitch,
      competitors: analysis.competitorHypotheses as unknown as Prisma.InputJsonValue,
      pricingTiers: analysis.orgKnowledge.pricingTiers as unknown as Prisma.InputJsonValue,
    };

    if (tx.orgKnowledge?.upsert) {
      await tx.orgKnowledge.upsert({
        where: { workspaceId },
        update: orgPayload,
        create: {
          workspaceId,
          ...orgPayload,
        },
      });
    } else {
      await tx.orgKnowledge.create({
        data: {
          workspaceId,
          ...orgPayload,
        },
      });
    }

    if (tx.competitor?.createMany && analysis.competitorHypotheses.length > 0) {
      if (options?.replaceStarterPlan && tx.competitor.deleteMany) {
        await tx.competitor.deleteMany({
          where: { workspaceId, category: "hypothesis" },
        });
      }
      await tx.competitor.createMany({
        data: analysis.competitorHypotheses.map((c) => ({
          workspaceId,
          name: c.name,
          category: "hypothesis",
          positioning: c.ourAdvantage,
          weaknessesJson: [c.weakness] as unknown as Prisma.InputJsonValue,
        })),
      });
    }
  }

  if (tx.intelligenceReport?.create) {
    await tx.intelligenceReport.create({
      data: {
        workspaceId,
        type: IntelligenceType.IDEA_VALIDATION,
        title: `Initial Idea Validation & Diagnostic — ${startupName}`,
        summary: analysis.executiveDiagnosis,
        confidenceScore: analysis.calibratedReadinessScore,
        evidenceStatus: "hypothesis",
        sourcesJson: analysis.strengths as unknown as Prisma.InputJsonValue,
        contentJson: {
          confirmedFacts: analysis.strengths,
          assumptionsAndHypotheses: analysis.unverifiedAssumptions,
          evidenceGaps: analysis.evidenceGaps,
          sections: [
            {
              heading: "Executive Diagnosis",
              content: analysis.executiveDiagnosis,
              items: [analysis.recommendedStageAssessment],
            },
            {
              heading: "Key Risks",
              content: "Critical execution and market risks flagged during intake.",
              items: analysis.keyRisks,
            },
            {
              heading: "Evidence Gaps",
              content: "Missing customer or commercial proof points to verify next.",
              items: analysis.evidenceGaps,
            },
          ],
          calibratedReadinessScore: analysis.calibratedReadinessScore,
          recommendedStageAssessment: analysis.recommendedStageAssessment,
          keyRisks: analysis.keyRisks,
          weeklyGoal: analysis.weeklyGoal,
          competitorHypotheses: analysis.competitorHypotheses,
          mode: analysis.mode,
          provider: analysis.provider,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  if (tx.artifact?.create) {
    const blueprintContent = buildBlueprintMarkdown(startupName, onboardingData, analysis);
    await tx.artifact.create({
      data: {
        workspaceId,
        title: "Tailored Startup Analysis & 90-Day Blueprint",
        subtitle: `${startupName} — ${analysis.recommendedStageAssessment}`,
        type: "blueprint",
        category: "strategy",
        authorAgentId: "vanguard-strategy",
        authorAgentName: "Alex Vanguard",
        authorAvatar: "⚡",
        agentKey: AgentKey.ALEX,
        format: "markdown",
        content: blueprintContent,
        summary: analysis.executiveDiagnosis.slice(0, 500),
        tags: ["onboarding", "blueprint", "90-day-plan", analysis.mode],
        wordCount: blueprintContent.split(/\s+/).filter(Boolean).length,
        isPinned: true,
      },
    });
  }

  if (tx.memory?.createMany) {
    await tx.memory.createMany({
      data: buildTailoredMemoryRows(workspaceId, startupName, onboardingData, analysis),
    });
  }

  if (tx.startupProfile?.upsert) {
    const cleanLinks = onboardingData?.projectLinks
      ? stripSecretsFromOnboardingData(onboardingData).projectLinks
      : undefined;
    const startupProfileData = {
      name: startupName,
      tagline,
      idea: onboardingData?.description?.trim() || tagline,
      problemStatement: onboardingData?.description?.trim() || null,
      proposedSolution: onboardingData?.proposedSolution?.trim() || null,
      industry: onboardingData?.industry?.trim() || null,
      category:
        options?.startupProfileOverrides?.category ??
        (onboardingData?.industry?.trim() || null),
      targetCustomers:
        onboardingData?.targetAudience?.trim() || analysis.orgKnowledge.targetICP,
      geographicMarket: onboardingData?.geographicMarket?.trim() || null,
      businessModel: onboardingData?.monetization?.trim() || null,
      stage: onboardingData?.currentStage ?? "ideation",
      currentTraction: onboardingData?.currentTraction?.trim() || null,
      teamSize: onboardingData?.teamSize ?? 1,
      budget:
        options?.startupProfileOverrides?.budget ??
        onboardingData?.availableBudget ??
        null,
      timeline: options?.startupProfileOverrides?.timeline ?? null,
      revenueGoals: onboardingData?.primaryGoal90Days?.trim() || null,
      majorChallenges: onboardingData?.biggestChallenge?.trim() || null,
      readinessScore: analysis.calibratedReadinessScore,
      healthBreakdownJson: {
        executiveDiagnosis: analysis.executiveDiagnosis,
        recommendedStageAssessment: analysis.recommendedStageAssessment,
        strengths: analysis.strengths,
        keyRisks: analysis.keyRisks,
        unverifiedAssumptions: analysis.unverifiedAssumptions,
        evidenceGaps: analysis.evidenceGaps,
        ...(cleanLinks ? { projectLinks: cleanLinks } : {}),
      } as unknown as Prisma.InputJsonValue,
      onboardingCompleted: true,
    };

    startupProfile = await tx.startupProfile.upsert({
      where: { workspaceId },
      update: startupProfileData,
      create: {
        workspaceId,
        ...startupProfileData,
      },
    });
  }

  const githubToken = onboardingData?.githubAccessToken?.trim() || "";
  const monApiKey = onboardingData?.monitoringApiKey?.trim() || "";
  const repoUrl = onboardingData?.projectLinks?.githubRepoUrl?.trim() || "";
  if (
    tx.integration?.upsert &&
    (githubToken || monApiKey || repoUrl) &&
    isEncryptionConfigured()
  ) {
    const encryptedGithub = githubToken ? encryptSecret(githubToken) : undefined;
    const encryptedMonKey = monApiKey ? encryptSecret(monApiKey) : undefined;
    await tx.integration.upsert({
      where: {
        workspaceId_provider: { workspaceId, provider: "GITHUB" },
      },
      update: {
        status: "CONNECTED",
        ...(encryptedGithub ? { encryptedSecret: encryptedGithub } : {}),
        configJson: {
          ...(repoUrl ? { repoUrl } : {}),
          ...(encryptedMonKey
            ? { monitoringApiKeyEncrypted: encryptedMonKey }
            : {}),
        } as Prisma.InputJsonValue,
        lastVerifiedAt: new Date(),
      },
      create: {
        workspaceId,
        provider: "GITHUB",
        status: "CONNECTED",
        encryptedSecret: encryptedGithub ?? null,
        configJson: {
          ...(repoUrl ? { repoUrl } : {}),
          ...(encryptedMonKey
            ? { monitoringApiKeyEncrypted: encryptedMonKey }
            : {}),
        } as Prisma.InputJsonValue,
        lastVerifiedAt: new Date(),
      },
    });
  }

  if (options?.userId && tx.founderProfile?.upsert) {
    const rawHours =
      options.founderProfile?.availableHoursPerWeek ??
      onboardingData?.availableHoursPerWeek ??
      null;
    const founderData = {
      background:
        options.founderProfile?.background ??
        onboardingData?.founderBackground?.trim() ??
        null,
      skills:
        options.founderProfile?.skills ?? onboardingData?.founderSkills ?? [],
      technicalExperience: options.founderProfile?.technicalExperience ?? null,
      businessExperience: options.founderProfile?.businessExperience ?? null,
      availableHoursPerWeek: rawHours != null ? Math.round(rawHours) : null,
      availableBudget:
        options.founderProfile?.availableBudget ??
        onboardingData?.availableBudget ??
        null,
      strengths: options.founderProfile?.strengths ?? null,
      supportAreas:
        options.founderProfile?.supportAreas ??
        onboardingData?.supportAreas?.trim() ??
        null,
      workingStyle: options.founderProfile?.workingStyle ?? null,
      personalGoals: options.founderProfile?.personalGoals ?? null,
    };

    founderProfile = await tx.founderProfile.upsert({
      where: {
        workspaceId_userId: { workspaceId, userId: options.userId },
      },
      update: founderData,
      create: {
        workspaceId,
        userId: options.userId,
        ...founderData,
      },
    });
  }

  await tx.workspace.update({
    where: { id: workspaceId },
    data: {
      currentWeeklyGoal: analysis.weeklyGoal,
      readinessScore: analysis.calibratedReadinessScore,
    },
  });

  return { roadmapId, startupProfile, founderProfile };
}

export async function seedDefaultWorkspaceRelations(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  onboardingData?: OnboardingFormValues | null,
  options?: {
    skipMilestonesAndTasks?: boolean;
    founderName?: string;
    founderRole?: string;
    analysis?: TailoredStartupAnalysis | null;
    userId?: string;
  }
): Promise<void> {
  const analysis = options?.analysis ?? null;
  const contextSuffix = buildStartupAgentContextSuffix(onboardingData, analysis);

  if (analysis) {
    await applyTailoredAnalysisToWorkspace(tx, workspaceId, onboardingData, analysis, {
      userId: options?.userId,
      skipMilestonesAndTasks: options?.skipMilestonesAndTasks,
    });
  } else if (!options?.skipMilestonesAndTasks && onboardingData) {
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
        systemPrompt: applyStartupContextToPrompt(agent.systemPrompt, contextSuffix),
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

  if (!analysis) {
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
        systemPrompt: applyStartupContextToPrompt(seed.systemPrompt, contextSuffix),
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
  const baseReadiness =
    workspace.startupProfile?.readinessScore && workspace.startupProfile.readinessScore > 0
      ? workspace.startupProfile.readinessScore
      : 35;
  const readinessScore = Math.min(
    99,
    Math.max(
      baseReadiness,
      Math.round(baseReadiness + ratio * 45 + interviewBonus + workspace.readinessBonus)
    )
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
