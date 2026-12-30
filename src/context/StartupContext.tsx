"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { getByokHeaders } from "@/lib/ai/byok-client";
import type { ImportedProjectData } from "@/lib/ai/project-importer";
import {
  Blocker,
  ProjectLinks,
  ProjectMonitoringSnapshot,
  StartupIntelligenceReport,
  StartupProject,
  OnboardingFormValues,
  TailoredStartupAnalysis,
} from "@/types/startup";
import { Milestone } from "@/types/milestone";
import { Task } from "@/types/task";
import {
  Agent,
  PendingActionItem,
  StandingRoutine,
  RoutineExecutionResult,
} from "@/types/agent";
import { Artifact } from "@/types/artifact";
import {
  AICloneProfile,
  OrgKnowledgeBase,
  ChannelIntegrations,
} from "@/types/knowledge";
import {
  initialStartupProject,
  initialMilestones,
  initialTasks,
} from "@/lib/mock-data";
import { initialAgents, initialExecutionLogs } from "@/lib/agent-data";
import { initialArtifacts } from "@/lib/mock-artifacts";
import {
  initialAiClone,
  initialOrgKnowledge,
  initialChannelIntegrations,
} from "@/lib/mock-knowledge";
import { generateRoadmapFromOnboarding } from "@/lib/planner";
import { buildTasksCsv } from "@/lib/csv";
import { downloadBlobFile, sanitizeFilename } from "@/lib/download";
import { localImportSchema, onboardingSchema } from "@/lib/validation";
import {
  executeAgentRoutine,
  executeSkill,
  generateStartupIntelligence,
} from "@/lib/ai/agent-runner";
import { buildHeuristicStartupAnalysis } from "@/lib/ai/startup-analyzer";
import {
  computeAdaptiveReschedule,
  getBlockingDependencies,
  hasCircularDependency,
} from "@/lib/ai/adaptive-planner";
import { skillCatalog } from "@/lib/skills";

const STORAGE_KEY = "ai_cofounder_data_v2";
const ACTIVE_WORKSPACE_KEY = "ai_cofounder_active_workspace_id";
const LEGACY_DISMISSED_KEY = "ai_cofounder_legacy_dismissed";

export interface WorkspaceSummary {
  id: string;
  name: string;
  tagline: string;
  stage: string;
  role: string;
  progressPercent: number;
  readinessScore: number;
  onboardingCompleted?: boolean;
  updatedAt: string;
}

export interface SessionUserSummary {
  id?: string;
  name?: string | null;
  email?: string | null;
}

interface SerializedWorkspaceState {
  project: StartupProject;
  milestones: Milestone[];
  tasks: Task[];
  agents?: Agent[];
  executionLogs?: RoutineExecutionResult[];
  artifacts?: Artifact[];
  aiClone?: AICloneProfile;
  orgKnowledge?: OrgKnowledgeBase;
  integrations?: Partial<ChannelIntegrations>;
  onboardingData?: OnboardingFormValues | null;
  onboardingCompleted?: boolean;
  tailoredAnalysis?: TailoredStartupAnalysis | null;
  readinessBonus?: number;
  pendingActions?: PendingActionItem[];
}

class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function isOfflineDbApiError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.status === 503 || err.code === "DATABASE_UNAVAILABLE")
  );
}

function normalizeAdjustmentsSummary(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is string => typeof item === "string" && item.trim().length > 0
    );
  }
  if (typeof raw === "string" && raw.trim()) {
    return [raw.trim()];
  }
  return [];
}

let idCounter = 0;
function createUniqueId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getByokHeaders(),
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let errCode: string | undefined = undefined;
    let errBody: unknown = undefined;
    try {
      errBody = await res.json();
      if (
        errBody &&
        typeof errBody === "object" &&
        "error" in errBody &&
        typeof (errBody as { error?: unknown }).error === "string" &&
        (errBody as { error: string }).error.trim()
      ) {
        message = (errBody as { error: string }).error;
      }
      if (
        errBody &&
        typeof errBody === "object" &&
        "code" in errBody &&
        typeof (errBody as { code?: unknown }).code === "string" &&
        (errBody as { code: string }).code.trim()
      ) {
        errCode = (errBody as { code: string }).code;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status, errBody, errCode);
  }

  return (await res.json()) as T;
}

function sanitizeIntegrationsForState(
  raw?: Partial<ChannelIntegrations> | null
): ChannelIntegrations {
  return {
    ...initialChannelIntegrations,
    ...(raw ?? {}),
    telegramBotToken: "",
    discordWebhookUrl: "",
  };
}

function prepareLegacyImportPayload(raw: unknown) {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const parsed = raw as Record<string, unknown>;
  const rawProject = parsed.project as Record<string, unknown> | undefined;
  if (!rawProject || typeof rawProject.name !== "string" || !rawProject.name.trim()) {
    return null;
  }

  const rawFounder = (rawProject.founder ?? {}) as Record<string, unknown>;
  const rawMetrics = (rawProject.metrics ?? {}) as Record<string, unknown>;
  const rawBlockers = Array.isArray(rawProject.blockers) ? rawProject.blockers : [];

  const parsedOnboarding = parsed.onboardingData
    ? onboardingSchema.safeParse(parsed.onboardingData)
    : null;

  const candidate = {
    project: {
      name: String(rawProject.name).trim(),
      tagline: typeof rawProject.tagline === "string" ? rawProject.tagline : "",
      description:
        typeof rawProject.description === "string" && rawProject.description.trim()
          ? rawProject.description.trim()
          : undefined,
      targetMarket:
        typeof rawProject.targetMarket === "string" ? rawProject.targetMarket : "",
      stage: rawProject.stage ?? "ideation",
      currentWeeklyGoal:
        typeof rawProject.currentWeeklyGoal === "string"
          ? rawProject.currentWeeklyGoal
          : "",
      founder: {
        name: typeof rawFounder.name === "string" ? rawFounder.name : "",
        role:
          typeof rawFounder.role === "string" && rawFounder.role.trim()
            ? rawFounder.role
            : "Founder",
      },
      metrics: {
        interviewsCompleted:
          typeof rawMetrics.interviewsCompleted === "number"
            ? rawMetrics.interviewsCompleted
            : 0,
        waitlistCount:
          typeof rawMetrics.waitlistCount === "number" ? rawMetrics.waitlistCount : 0,
        mvpProgress:
          typeof rawMetrics.mvpProgress === "number" ? rawMetrics.mvpProgress : 0,
        tasksRemainingThisWeek:
          typeof rawMetrics.tasksRemainingThisWeek === "number"
            ? rawMetrics.tasksRemainingThisWeek
            : 0,
      },
      blockers: rawBlockers
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
        .map((b) => ({
          title: typeof b.title === "string" ? b.title : "Blocker",
          severity: b.severity ?? "medium",
          suggestedAction:
            typeof b.suggestedAction === "string" ? b.suggestedAction : "",
        })),
    },
    milestones: Array.isArray(parsed.milestones)
      ? parsed.milestones
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
          .map((m) => ({
            id: typeof m.id === "string" ? m.id : undefined,
            month: typeof m.month === "number" ? m.month : 1,
            monthName: typeof m.monthName === "string" ? m.monthName : "Month 1",
            title: typeof m.title === "string" ? m.title : "Milestone",
            description: typeof m.description === "string" ? m.description : "",
            targetDate: typeof m.targetDate === "string" ? m.targetDate : "",
            status: m.status ?? "planned",
            progressPercent:
              typeof m.progressPercent === "number" ? m.progressPercent : 0,
            keyDeliverables: Array.isArray(m.keyDeliverables)
              ? m.keyDeliverables.filter(
                  (d): d is string => typeof d === "string" && d.trim().length > 0
                )
              : [],
            metricTarget:
              typeof m.metricTarget === "string" && m.metricTarget.trim()
                ? m.metricTarget.trim()
                : undefined,
          }))
      : undefined,
    tasks: Array.isArray(parsed.tasks)
      ? parsed.tasks
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
          .map((t) => ({
            title: typeof t.title === "string" ? t.title : "Task",
            description:
              typeof t.description === "string" && t.description.trim()
                ? t.description.trim()
                : undefined,
            milestoneId:
              typeof t.milestoneId === "string" && t.milestoneId.trim()
                ? t.milestoneId.trim()
                : null,
            status: t.status ?? "todo",
            priority: t.priority ?? "medium",
            category: t.category ?? "product",
            dueDate:
              typeof t.dueDate === "string" && t.dueDate.trim()
                ? t.dueDate
                : "This Week",
            estimatedHours:
              typeof t.estimatedHours === "number" ? t.estimatedHours : undefined,
            aiCoFounderTip:
              typeof t.aiCoFounderTip === "string" && t.aiCoFounderTip.trim()
                ? t.aiCoFounderTip.trim()
                : undefined,
            assignedTo:
              typeof t.assignedTo === "string" && t.assignedTo.trim()
                ? t.assignedTo.trim()
                : undefined,
          }))
      : undefined,
    artifacts: Array.isArray(parsed.artifacts)
      ? parsed.artifacts
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
          .map((a) => ({
            title: typeof a.title === "string" ? a.title : "Artifact",
            subtitle:
              typeof a.subtitle === "string" && a.subtitle.trim()
                ? a.subtitle.trim()
                : undefined,
            category: a.category ?? "strategy",
            authorAgentId:
              typeof a.authorAgentId === "string" && a.authorAgentId.trim()
                ? a.authorAgentId
                : "vanguard-strategy",
            authorAgentName:
              typeof a.authorAgentName === "string" && a.authorAgentName.trim()
                ? a.authorAgentName
                : "Alex Vanguard",
            authorAvatar:
              typeof a.authorAvatar === "string" && a.authorAvatar.trim()
                ? a.authorAvatar
                : "⚡",
            format: a.format ?? "markdown",
            content:
              typeof a.content === "string" && a.content.trim()
                ? a.content
                : "Imported artifact",
            summary:
              typeof a.summary === "string" && a.summary.trim()
                ? a.summary
                : "Imported from local browser workspace",
            tags: Array.isArray(a.tags)
              ? a.tags.filter(
                  (tag): tag is string =>
                    typeof tag === "string" && tag.trim().length > 0
                )
              : [],
            isPinned: typeof a.isPinned === "boolean" ? a.isPinned : undefined,
          }))
      : undefined,
    onboardingData: parsedOnboarding?.success ? parsedOnboarding.data : null,
  };

  const validated = localImportSchema.safeParse(candidate);
  return validated.success ? validated.data : null;
}

function buildDefaultOnboardingPayload(): OnboardingFormValues {
  return {
    name: initialStartupProject.name,
    tagline: initialStartupProject.tagline,
    description: initialStartupProject.description || "",
    targetAudience: initialStartupProject.targetMarket,
    monetization: "Monthly B2B SaaS Subscription ($99-$299/mo)",
    currentStage: initialStartupProject.stage,
    primaryGoal90Days:
      initialStartupProject.currentWeeklyGoal ||
      "Acquire first 5 paid pilot customers",
    biggestChallenge:
      initialStartupProject.blockers[0]?.title ||
      "Securing customer discovery calls with busy decision makers",
  };
}

export interface StartupContextType {
  project: StartupProject;
  milestones: Milestone[];
  tasks: Task[];
  agents: Agent[];
  executionLogs: RoutineExecutionResult[];
  artifacts: Artifact[];
  aiClone: AICloneProfile;
  orgKnowledge: OrgKnowledgeBase;
  integrations: ChannelIntegrations;
  onboardingData: OnboardingFormValues | null;
  onboardingCompleted: boolean;
  tailoredAnalysis: TailoredStartupAnalysis | null;
  pendingActions: PendingActionItem[];
  intelligenceReport: StartupIntelligenceReport | null;
  isGeneratingIntelligence: boolean;
  isHydrated: boolean;
  isAuthenticated: boolean;
  dbOfflineFallback: boolean;
  user: SessionUserSummary | null;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  hasLegacyLocalData: boolean;
  isImportingLocalData: boolean;
  retryDatabaseConnection: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  importLegacyLocalData: () => Promise<void>;
  dismissLegacyLocalData: () => void;
  createProjectFromOnboarding: (data: OnboardingFormValues) => StartupProject;
  analyzeAndCreateProjectFromOnboarding: (
    data: OnboardingFormValues
  ) => Promise<{ project: StartupProject; analysis: TailoredStartupAnalysis }>;
  toggleTaskStatus: (taskId: string) => Promise<{ ok: boolean; error?: string }>;
  updateTaskDependencies: (
    taskId: string,
    dependsOnTaskIds: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  addTask: (newTask: Omit<Task, "id">) => void;
  deleteTask: (taskId: string) => void;
  addMilestoneDeliverable: (milestoneId: string, deliverable: string) => void;
  runAdaptiveReschedule: () => Promise<{
    adjustmentsSummary: string[];
    delayedCount: number;
  }>;
  updateProject: (updates: Partial<StartupProject>) => void;
  saveAndRunProjectMonitor: (payload: {
    projectLinks?: ProjectLinks;
    githubAccessToken?: string;
    clearGithubAccessToken?: boolean;
    monitoringApiKey?: string;
    clearMonitoringApiKey?: boolean;
    runCheck?: boolean;
  }) => Promise<{
    projectLinks: ProjectLinks;
    monitoringSnapshot: ProjectMonitoringSnapshot | null;
  }>;
  addBlocker: (
    title: string,
    severity: "low" | "medium" | "high",
    suggestedAction: string
  ) => void;
  toggleBlockerResolved: (blockerId: string) => void;
  deleteBlocker: (blockerId: string) => void;
  runStandingRoutine: (routineId: string) => Promise<RoutineExecutionResult>;
  runSkill: (skillId: string) => Promise<{
    mode: "live" | "fallback";
    provider: string;
    artifact: Artifact;
    executionLog: RoutineExecutionResult;
  }>;
  generateIntelligence: (
    focusArea?: string
  ) => Promise<StartupIntelligenceReport | null>;
  resolvePendingAction: (
    actionId: string,
    decision: "approve" | "reject"
  ) => Promise<void>;
  toggleAgentEnabled: (agentId: string) => void;
  addCustomAgent: (newAgent: Omit<Agent, "id" | "status">) => Agent;
  addArtifact: (newArtifact: Omit<Artifact, "id" | "createdAt">) => Artifact;
  deleteArtifact: (artifactId: string) => void;
  updateAiClone: (updates: Partial<AICloneProfile>) => void;
  updateOrgKnowledge: (updates: Partial<OrgKnowledgeBase>) => void;
  updateIntegrations: (updates: Partial<ChannelIntegrations>) => void;
  applyImportedAiProject: (imported: ImportedProjectData) => void;
  resetToDemo: () => void;
  exportBlueprintJSON: () => void;
  exportInvestorUpdateMarkdown: () => void;
  exportGitHubIssuesCSV: () => void;
}

const StartupContext = createContext<StartupContextType | undefined>(undefined);

export function recalculateMilestones(
  currentMilestones: Milestone[],
  currentTasks: Task[]
): Milestone[] {
  let changed = false;
  const next = currentMilestones.map((m) => {
    const assignedTasks = currentTasks.filter((t) => t.milestoneId === m.id);
    if (assignedTasks.length === 0) {
      return m;
    }
    const mCompleted = assignedTasks.filter((t) => t.status === "completed").length;
    const mPercent = Math.round((mCompleted / assignedTasks.length) * 100);
    const mStatus: Milestone["status"] =
      mPercent === 100
        ? "completed"
        : mPercent > 0
        ? m.status === "delayed"
          ? "delayed"
          : "in_progress"
        : m.status === "completed"
        ? "in_progress"
        : m.status;

    if (m.progressPercent === mPercent && m.status === mStatus) {
      return m;
    }
    changed = true;
    return {
      ...m,
      progressPercent: mPercent,
      status: mStatus,
    };
  });

  return changed ? next : currentMilestones;
}

export function recalculateProjectMetrics(
  currentProject: StartupProject,
  currentTasks: Task[],
  readinessBonus: number
): StartupProject {
  const totalTasks = currentTasks.length;
  const completedTasks = currentTasks.filter((t) => t.status === "completed").length;
  const tasksRemaining = currentTasks.filter((t) => t.status !== "completed").length;

  const taskCompletionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const progressPercent = Math.round(taskCompletionRatio * 100);
  const interviewBonus = Math.min(
    20,
    (currentProject.metrics.interviewsCompleted || 0) * 2
  );
  const readinessScore = Math.min(
    99,
    Math.max(
      35,
      Math.round(35 + taskCompletionRatio * 45 + interviewBonus + readinessBonus)
    )
  );
  const mvpProgress =
    totalTasks > 0 ? Math.min(100, Math.round(progressPercent * 0.9 + 10)) : 0;

  if (
    currentProject.progressPercent === progressPercent &&
    currentProject.readinessScore === readinessScore &&
    currentProject.metrics.tasksRemainingThisWeek === tasksRemaining &&
    currentProject.metrics.mvpProgress === mvpProgress
  ) {
    return currentProject;
  }

  return {
    ...currentProject,
    progressPercent,
    readinessScore,
    updatedAt: new Date().toISOString().split("T")[0],
    metrics: {
      ...currentProject.metrics,
      tasksRemainingThisWeek: tasksRemaining,
      mvpProgress,
    },
  };
}

export function applyScopeReductionBonus(
  currentBonus: number,
  appliedRoutineIds: Set<string>,
  routineId: string
): { nextBonus: number; applied: boolean } {
  if (appliedRoutineIds.has(routineId) || currentBonus >= 10) {
    return { nextBonus: Math.min(10, currentBonus), applied: false };
  }
  appliedRoutineIds.add(routineId);
  return {
    nextBonus: Math.min(10, currentBonus + 5),
    applied: true,
  };
}

const StartupProviderInner: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { data: session, status: sessionStatus } = useSession();
  const isAuthenticated = sessionStatus === "authenticated";
  const sessionUserId = session?.user?.id;
  const sessionUserName = session?.user?.name ?? null;
  const sessionUserEmail = session?.user?.email ?? null;
  const user: SessionUserSummary | null = useMemo(
    () =>
      isAuthenticated && session?.user
        ? {
            id: sessionUserId,
            name: sessionUserName,
            email: sessionUserEmail,
          }
        : null,
    [isAuthenticated, session?.user, sessionUserId, sessionUserName, sessionUserEmail]
  );

  const [project, setProject] = useState<StartupProject>(initialStartupProject);
  const [milestones, setMilestones] = useState<Milestone[]>(initialMilestones);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [agents, setAgents] = useState<Agent[]>(initialAgents);
  const [executionLogs, setExecutionLogs] =
    useState<RoutineExecutionResult[]>(initialExecutionLogs);
  const [artifacts, setArtifacts] = useState<Artifact[]>(initialArtifacts);
  const [aiClone, setAiClone] = useState<AICloneProfile>(initialAiClone);
  const [orgKnowledge, setOrgKnowledge] =
    useState<OrgKnowledgeBase>(initialOrgKnowledge);
  const [integrations, setIntegrations] = useState<ChannelIntegrations>(
    initialChannelIntegrations
  );
  const [onboardingData, setOnboardingData] =
    useState<OnboardingFormValues | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(true);
  const [tailoredAnalysis, setTailoredAnalysis] =
    useState<TailoredStartupAnalysis | null>(null);
  const [pendingActions, setPendingActions] = useState<PendingActionItem[]>([]);
  const [intelligenceReport, setIntelligenceReport] =
    useState<StartupIntelligenceReport | null>(null);
  const [isGeneratingIntelligence, setIsGeneratingIntelligence] =
    useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [dbOfflineFallback, setDbOfflineFallback] = useState<boolean>(false);
  const [hasLegacyLocalData, setHasLegacyLocalData] = useState<boolean>(false);
  const [isImportingLocalData, setIsImportingLocalData] = useState<boolean>(false);

  const readinessBonusRef = useRef<number>(0);
  const appliedScopeBonusRoutineIdsRef = useRef<Set<string>>(new Set());

  // Refs for reliable optimistic rollback and async persistence
  const projectRef = useRef(project);
  projectRef.current = project;
  const milestonesRef = useRef(milestones);
  milestonesRef.current = milestones;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const artifactsRef = useRef(artifacts);
  artifactsRef.current = artifacts;
  const aiCloneRef = useRef(aiClone);
  aiCloneRef.current = aiClone;
  const orgKnowledgeRef = useRef(orgKnowledge);
  orgKnowledgeRef.current = orgKnowledge;
  const integrationsRef = useRef(integrations);
  integrationsRef.current = integrations;
  const pendingActionsRef = useRef(pendingActions);
  pendingActionsRef.current = pendingActions;
  const activeWorkspaceIdRef = useRef(activeWorkspaceId);
  activeWorkspaceIdRef.current = activeWorkspaceId;
  const dbOfflineFallbackRef = useRef(dbOfflineFallback);
  dbOfflineFallbackRef.current = dbOfflineFallback;
  const workspacesRef = useRef(workspaces);
  workspacesRef.current = workspaces;
  const onboardingCompletedRef = useRef(onboardingCompleted);
  onboardingCompletedRef.current = onboardingCompleted;
  const skipNextMetricsRecalcRef = useRef<boolean>(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const applyWorkspaceState = useCallback((state: SerializedWorkspaceState) => {
    skipNextMetricsRecalcRef.current = true;
    readinessBonusRef.current =
      typeof state.readinessBonus === "number" ? state.readinessBonus : 0;
    appliedScopeBonusRoutineIdsRef.current.clear();
    setProject(state.project);
    setMilestones(Array.isArray(state.milestones) ? state.milestones : []);
    setTasks(Array.isArray(state.tasks) ? state.tasks : []);
    setAgents(
      Array.isArray(state.agents) && state.agents.length > 0
        ? state.agents
        : initialAgents
    );
    setExecutionLogs(Array.isArray(state.executionLogs) ? state.executionLogs : []);
    setArtifacts(Array.isArray(state.artifacts) ? state.artifacts : []);
    setAiClone(state.aiClone ?? initialAiClone);
    setOrgKnowledge(state.orgKnowledge ?? initialOrgKnowledge);
    setIntegrations(sanitizeIntegrationsForState(state.integrations));
    setOnboardingData(state.onboardingData ?? null);
    setOnboardingCompleted(
      typeof state.onboardingCompleted === "boolean"
        ? state.onboardingCompleted
        : true
    );
    setTailoredAnalysis(state.tailoredAnalysis ?? null);
    setPendingActions(Array.isArray(state.pendingActions) ? state.pendingActions : []);
    setIntelligenceReport(null);
  }, []);

  const refreshWorkspaceList = useCallback(async (): Promise<WorkspaceSummary[]> => {
    const res = await apiRequest<{ workspaces: WorkspaceSummary[] }>("/api/workspaces");
    const list = Array.isArray(res.workspaces) ? res.workspaces : [];
    setWorkspaces(list);
    return list;
  }, []);

  const hydrateFromLocalStorage = useCallback(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed.project &&
          Array.isArray(parsed.milestones) &&
          Array.isArray(parsed.tasks)
        ) {
          setProject(parsed.project);
          setMilestones(parsed.milestones);
          setTasks(parsed.tasks);
          setAgents(
            Array.isArray(parsed.agents) && parsed.agents.length > 0
              ? parsed.agents
              : initialAgents
          );
          setExecutionLogs(
            Array.isArray(parsed.executionLogs)
              ? parsed.executionLogs
              : initialExecutionLogs
          );
          setArtifacts(
            Array.isArray(parsed.artifacts) ? parsed.artifacts : initialArtifacts
          );
          setAiClone(parsed.aiClone ?? initialAiClone);
          setOrgKnowledge(parsed.orgKnowledge ?? initialOrgKnowledge);
          setIntegrations(sanitizeIntegrationsForState(parsed.integrations));
          setOnboardingData(parsed.onboardingData ?? null);
          setOnboardingCompleted(
            typeof parsed.onboardingCompleted === "boolean"
              ? parsed.onboardingCompleted
              : true
          );
          setTailoredAnalysis(parsed.tailoredAnalysis ?? null);
          setPendingActions(
            Array.isArray(parsed.pendingActions) ? parsed.pendingActions : []
          );
          readinessBonusRef.current =
            typeof parsed.readinessBonus === "number" ? parsed.readinessBonus : 0;
          appliedScopeBonusRoutineIdsRef.current = new Set(
            Array.isArray(parsed.appliedScopeBonusRoutineIds)
              ? parsed.appliedScopeBonusRoutineIds.filter(
                  (id: unknown): id is string => typeof id === "string"
                )
              : []
          );
        }
      }
    } catch (err) {
      console.warn("Failed to load startup state from localStorage, using defaults:", err);
    }
  }, []);

  const enterOfflineFallbackMode = useCallback(() => {
    dbOfflineFallbackRef.current = true;
    activeWorkspaceIdRef.current = null;
    setDbOfflineFallback(true);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setHasLegacyLocalData(false);
  }, []);

  const hydrateAuthenticated = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      try {
        try {
          const legacyRaw = localStorage.getItem(STORAGE_KEY);
          const dismissed = sessionStorage.getItem(LEGACY_DISMISSED_KEY) === "1";
          if (legacyRaw && !dismissed) {
            const parsedLegacy = JSON.parse(legacyRaw);
            if (parsedLegacy?.project?.name) {
              setHasLegacyLocalData(true);
            }
          } else {
            setHasLegacyLocalData(false);
          }
        } catch {
          setHasLegacyLocalData(false);
        }

        const list = await refreshWorkspaceList();
        if (isCancelled()) return;

        setDbOfflineFallback(false);

        if (list.length === 0) {
          const created = await apiRequest<{
            workspaceId: string;
            state: SerializedWorkspaceState;
          }>("/api/workspaces", {
            method: "POST",
            body: JSON.stringify(buildDefaultOnboardingPayload()),
          });
          if (isCancelled()) return;

          localStorage.setItem(ACTIVE_WORKSPACE_KEY, created.workspaceId);
          setActiveWorkspaceId(created.workspaceId);
          applyWorkspaceState(created.state);
          await refreshWorkspaceList();
          return;
        }

        const pointer = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
        const targetId =
          pointer && list.some((w) => w.id === pointer) ? pointer : list[0].id;

        localStorage.setItem(ACTIVE_WORKSPACE_KEY, targetId);
        setActiveWorkspaceId(targetId);

        const detail = await apiRequest<{ state: SerializedWorkspaceState }>(
          `/api/workspaces/${targetId}`
        );
        if (isCancelled()) return;

        if (detail.state) {
          const summary = list.find((w) => w.id === targetId);
          applyWorkspaceState({
            ...detail.state,
            onboardingCompleted:
              detail.state.onboardingCompleted ?? summary?.onboardingCompleted ?? true,
          });
        }
        try {
          const paRes = await apiRequest<{ pendingActions?: PendingActionItem[] }>(
            `/api/workspaces/${targetId}/pending-actions`
          );
          if (!isCancelled() && Array.isArray(paRes.pendingActions)) {
            setPendingActions(paRes.pendingActions);
          }
        } catch {
          // rely on pendingActions included in workspace detail state
        }
      } catch (err) {
        if (isCancelled()) return;
        if (isOfflineDbApiError(err)) {
          console.warn(
            "PostgreSQL unavailable (503 DATABASE_UNAVAILABLE); switching cleanly to offline Demo fallback mode."
          );
          enterOfflineFallbackMode();
          hydrateFromLocalStorage();
          return;
        }
        console.error("Failed to hydrate authenticated workspace:", err);
      } finally {
        if (!isCancelled()) setIsHydrated(true);
      }
    },
    [applyWorkspaceState, enterOfflineFallbackMode, hydrateFromLocalStorage, refreshWorkspaceList]
  );

  const retryDatabaseConnection = useCallback(async () => {
    if (!isAuthenticatedRef.current) return;
    setIsHydrated(false);
    await hydrateAuthenticated(() => false);
  }, [hydrateAuthenticated]);

  // 1. Hydrate based on auth session state
  useEffect(() => {
    if (sessionStatus === "loading") return;

    let cancelled = false;
    setIsHydrated(false);

    if (sessionStatus === "unauthenticated") {
      setDbOfflineFallback(false);
      setWorkspaces([]);
      setActiveWorkspaceId(null);
      setHasLegacyLocalData(false);
      hydrateFromLocalStorage();
      if (!cancelled) setIsHydrated(true);

      return () => {
        cancelled = true;
      };
    }

    void hydrateAuthenticated(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [sessionStatus, hydrateFromLocalStorage, hydrateAuthenticated]);

  // 2. Persist state changes to localStorage in unauthenticated Demo Mode or offline DB fallback
  useEffect(() => {
    if (!isHydrated || (sessionStatus !== "unauthenticated" && !dbOfflineFallback)) return;
    try {
      const payload = {
        project,
        milestones,
        tasks,
        agents,
        executionLogs,
        artifacts,
        aiClone,
        orgKnowledge,
        integrations: sanitizeIntegrationsForState(integrations),
        onboardingData,
        onboardingCompleted,
        tailoredAnalysis,
        pendingActions,
        readinessBonus: readinessBonusRef.current,
        appliedScopeBonusRoutineIds: Array.from(
          appliedScopeBonusRoutineIdsRef.current
        ),
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error("Failed to save startup state to localStorage:", err);
    }
  }, [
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
    onboardingCompleted,
    tailoredAnalysis,
    pendingActions,
    isHydrated,
    sessionStatus,
    dbOfflineFallback,
  ]);

  // 3. Keep derived progress and metrics in sync whenever tasks or interview count change
  useEffect(() => {
    if (!isHydrated) return;
    if (skipNextMetricsRecalcRef.current) {
      skipNextMetricsRecalcRef.current = false;
      return;
    }

    setMilestones((currentMilestones) => recalculateMilestones(currentMilestones, tasks));
    setProject((currentProject) =>
      recalculateProjectMetrics(currentProject, tasks, readinessBonusRef.current)
    );
  }, [tasks, project.metrics.interviewsCompleted, isHydrated]);

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!isAuthenticatedRef.current || !workspaceId) return;
      try {
        const detail = await apiRequest<{ state: SerializedWorkspaceState }>(
          `/api/workspaces/${workspaceId}`
        );
        if (detail.state) {
          localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
          setActiveWorkspaceId(workspaceId);
          const summary = workspacesRef.current.find((w) => w.id === workspaceId);
          applyWorkspaceState({
            ...detail.state,
            onboardingCompleted:
              detail.state.onboardingCompleted ?? summary?.onboardingCompleted ?? true,
          });
          try {
            const paRes = await apiRequest<{ pendingActions?: PendingActionItem[] }>(
              `/api/workspaces/${workspaceId}/pending-actions`
            );
            if (Array.isArray(paRes.pendingActions)) {
              setPendingActions(paRes.pendingActions);
            }
          } catch {
            // rely on pendingActions included in workspace detail state
          }
        }
      } catch (err) {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          hydrateFromLocalStorage();
          return;
        }
        throw err;
      }
    },
    [applyWorkspaceState, enterOfflineFallbackMode, hydrateFromLocalStorage]
  );

  const importLegacyLocalData = useCallback(async () => {
    if (!isAuthenticatedRef.current) return;
    setIsImportingLocalData(true);
    try {
      const rawText = localStorage.getItem(STORAGE_KEY);
      if (!rawText) {
        setHasLegacyLocalData(false);
        return;
      }

      const parsedJson = JSON.parse(rawText);
      const importPayload = prepareLegacyImportPayload(parsedJson);
      if (!importPayload) {
        throw new Error("Saved browser data is invalid or incomplete.");
      }

      const imported = await apiRequest<{
        workspaceId: string;
        state: SerializedWorkspaceState;
      }>("/api/workspaces/import", {
        method: "POST",
        body: JSON.stringify(importPayload),
      });

      localStorage.setItem(ACTIVE_WORKSPACE_KEY, imported.workspaceId);
      setActiveWorkspaceId(imported.workspaceId);
      applyWorkspaceState(imported.state);
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(LEGACY_DISMISSED_KEY);
      setHasLegacyLocalData(false);
      await refreshWorkspaceList();
    } catch (err) {
      if (isOfflineDbApiError(err)) {
        enterOfflineFallbackMode();
      }
      console.error("Failed to import legacy local data:", err);
      throw err;
    } finally {
      setIsImportingLocalData(false);
    }
  }, [applyWorkspaceState, enterOfflineFallbackMode, refreshWorkspaceList]);

  const dismissLegacyLocalData = useCallback(() => {
    setHasLegacyLocalData(false);
    try {
      sessionStorage.setItem(LEGACY_DISMISSED_KEY, "1");
    } catch {
      // ignore storage access issues
    }
  }, []);

  // Toggle task status (enforcing dependency blocking)
  const toggleTaskStatus = useCallback(
    async (taskId: string): Promise<{ ok: boolean; error?: string }> => {
      const prevTasks = tasksRef.current;
      const target = prevTasks.find((t) => t.id === taskId);
      if (!target) {
        return { ok: false, error: "Task not found." };
      }

      const nextStatus: Task["status"] =
        target.status === "completed" ? "todo" : "completed";

      if (nextStatus === "completed") {
        const blocking = getBlockingDependencies(prevTasks, target);
        if (blocking.length > 0) {
          const blockerTitles = blocking.map((b) => `"${b.title}"`).join(", ");
          return {
            ok: false,
            error: `Blocked by incomplete prerequisite(s): ${blockerTitles}`,
          };
        }
      }

      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskId ? { ...task, status: nextStatus } : task
        )
      );

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        try {
          const res = await apiRequest<{
            task?: Task;
            state?: SerializedWorkspaceState;
          }>(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
            method: "PATCH",
            body: JSON.stringify({ status: nextStatus }),
          });
          if (res.state) {
            applyWorkspaceState(res.state);
          } else if (res.task) {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, ...res.task } : t))
            );
          }
        } catch (err) {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return { ok: true };
          }
          console.error("Failed to toggle task status on server:", err);
          setTasks(prevTasks);
          const errorMessage =
            err instanceof ApiError && err.status === 409
              ? err.message
              : err instanceof Error
              ? err.message
              : "Failed to update task status.";
          return { ok: false, error: errorMessage };
        }
      }

      return { ok: true };
    },
    [applyWorkspaceState, enterOfflineFallbackMode]
  );

  // Update task dependencies (enforcing cycle detection)
  const updateTaskDependencies = useCallback(
    async (
      taskId: string,
      dependsOnTaskIds: string[]
    ): Promise<{ ok: boolean; error?: string }> => {
      const prevTasks = tasksRef.current;
      const target = prevTasks.find((t) => t.id === taskId);
      if (!target) {
        return { ok: false, error: "Task not found." };
      }

      const cleanDeps = Array.from(
        new Set(dependsOnTaskIds.map((id) => id.trim()).filter(Boolean))
      );

      if (hasCircularDependency(prevTasks, taskId, cleanDeps)) {
        return {
          ok: false,
          error: "Cannot add dependency: circular prerequisite chain detected.",
        };
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, dependsOnTaskIds: cleanDeps } : t
        )
      );

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        try {
          const res = await apiRequest<{
            task?: Task;
            state?: SerializedWorkspaceState;
          }>(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
            method: "PATCH",
            body: JSON.stringify({ dependsOnTaskIds: cleanDeps }),
          });
          if (res.state) {
            applyWorkspaceState(res.state);
          } else if (res.task) {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, ...res.task } : t))
            );
          }
        } catch (err) {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return { ok: true };
          }
          console.error("Failed to update task dependencies on server:", err);
          setTasks(prevTasks);
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Failed to update task dependencies.",
          };
        }
      }

      return { ok: true };
    },
    [applyWorkspaceState, enterOfflineFallbackMode]
  );

  // Add task
  const addTask = useCallback((newTaskData: Omit<Task, "id">) => {
    const prevTasks = tasksRef.current;
    const tempId = createUniqueId("task");
    const newTask: Task = {
      ...newTaskData,
      id: tempId,
      ...(newTaskData.dependsOnTaskIds
        ? { dependsOnTaskIds: newTaskData.dependsOnTaskIds }
        : {}),
    };

    setTasks((prev) => [newTask, ...prev]);

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest<{ task?: Task }>(`/api/workspaces/${workspaceId}/tasks`, {
        method: "POST",
        body: JSON.stringify({
          title: newTaskData.title,
          description: newTaskData.description || undefined,
          milestoneId: newTaskData.milestoneId ?? null,
          status: newTaskData.status,
          priority: newTaskData.priority,
          category: newTaskData.category,
          dueDate: newTaskData.dueDate,
          estimatedHours: newTaskData.estimatedHours,
          aiCoFounderTip: newTaskData.aiCoFounderTip || undefined,
          assignedTo: newTaskData.assignedTo || undefined,
          ...(newTaskData.dependsOnTaskIds?.length
            ? { dependsOnTaskIds: newTaskData.dependsOnTaskIds }
            : {}),
        }),
      })
        .then((res) => {
          if (res.task?.id) {
            setTasks((prev) =>
              prev.map((t) => (t.id === tempId ? { ...t, ...res.task } : t))
            );
          }
        })
        .catch((err) => {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return;
          }
          console.error("Failed to persist new task:", err);
          setTasks(prevTasks);
        });
    }
  }, [enterOfflineFallbackMode]);

  // Delete task
  const deleteTask = useCallback((taskId: string) => {
    const prevTasks = tasksRef.current;
    setTasks((prev) => prev.filter((task) => task.id !== taskId));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
        method: "DELETE",
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to delete task on server:", err);
        setTasks(prevTasks);
      });
    }
  }, [enterOfflineFallbackMode]);

  // Add deliverable to milestone
  const addMilestoneDeliverable = useCallback(
    (milestoneId: string, deliverable: string) => {
      const trimmed = deliverable.trim();
      if (!trimmed) return;
      const prevMilestones = milestonesRef.current;

      setMilestones((prev) =>
        prev.map((m) =>
          m.id === milestoneId
            ? { ...m, keyDeliverables: [...m.keyDeliverables, trimmed] }
            : m
        )
      );

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        void apiRequest(`/api/workspaces/${workspaceId}/milestones`, {
          method: "POST",
          body: JSON.stringify({ milestoneId, deliverable: trimmed }),
        }).catch((err) => {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return;
          }
          console.error("Failed to add milestone deliverable on server:", err);
          setMilestones(prevMilestones);
        });
      }
    },
    [enterOfflineFallbackMode]
  );

  // Update project fields
  const updateProject = useCallback((updates: Partial<StartupProject>) => {
    const prevProject = projectRef.current;

    setProject((prev) => {
      const merged: StartupProject = {
        ...prev,
        ...updates,
        founder: updates.founder
          ? { ...prev.founder, ...updates.founder }
          : prev.founder,
        metrics: updates.metrics
          ? { ...prev.metrics, ...updates.metrics }
          : prev.metrics,
        financials: updates.financials
          ? {
              ...(prev.financials ?? {
                cashOnHand: 45000,
                monthlyBurn: 3500,
                monthlyRevenue: 400,
                monthlyGrowthPercent: 20,
              }),
              ...updates.financials,
            }
          : prev.financials,
        updatedAt: new Date().toISOString().split("T")[0],
      };
      return recalculateProjectMetrics(
        merged,
        tasksRef.current,
        readinessBonusRef.current
      );
    });

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      const patchBody: Record<string, unknown> = {};
      if (updates.name !== undefined) patchBody.name = updates.name;
      if (updates.tagline !== undefined) patchBody.tagline = updates.tagline;
      if (updates.description !== undefined) patchBody.description = updates.description;
      if (updates.targetMarket !== undefined)
        patchBody.targetMarket = updates.targetMarket;
      if (updates.stage !== undefined) patchBody.stage = updates.stage;
      if (updates.currentWeeklyGoal !== undefined)
        patchBody.currentWeeklyGoal = updates.currentWeeklyGoal;
      if (updates.founder?.name !== undefined)
        patchBody.founderName = updates.founder.name;
      if (updates.founder?.role !== undefined)
        patchBody.founderRole = updates.founder.role;
      if (updates.metrics?.interviewsCompleted !== undefined)
        patchBody.interviewsCompleted = updates.metrics.interviewsCompleted;
      if (updates.metrics?.waitlistCount !== undefined)
        patchBody.waitlistCount = updates.metrics.waitlistCount;
      if (updates.financials !== undefined)
        patchBody.financials = updates.financials;

      if (Object.keys(patchBody).length > 0) {
        void apiRequest<{ state?: SerializedWorkspaceState }>(
          `/api/workspaces/${workspaceId}`,
          {
            method: "PATCH",
            body: JSON.stringify(patchBody),
          }
        )
          .then((res) => {
            if (res.state?.project) {
              setProject(res.state.project);
            }
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to update workspace project:", err);
            setProject(prevProject);
          });
      }
    }
  }, [enterOfflineFallbackMode]);

  const saveAndRunProjectMonitor = useCallback(
    async (payload: {
      projectLinks?: ProjectLinks;
      githubAccessToken?: string;
      clearGithubAccessToken?: boolean;
      monitoringApiKey?: string;
      clearMonitoringApiKey?: boolean;
      runCheck?: boolean;
    }): Promise<{
      projectLinks: ProjectLinks;
      monitoringSnapshot: ProjectMonitoringSnapshot | null;
    }> => {
      if (isAuthenticatedRef.current && activeWorkspaceIdRef.current) {
        try {
          const res = await apiRequest<{
            projectLinks: ProjectLinks;
            monitoringSnapshot: ProjectMonitoringSnapshot | null;
            state?: SerializedWorkspaceState | null;
          }>(`/api/workspaces/${activeWorkspaceIdRef.current}/monitor`, {
            method: "POST",
            body: JSON.stringify(payload),
          });
          if (res.state) {
            applyWorkspaceState(res.state);
          } else {
            setProject((prev) => ({
              ...prev,
              projectLinks: res.projectLinks,
              monitoringSnapshot: res.monitoringSnapshot,
            }));
          }
          return {
            projectLinks: res.projectLinks,
            monitoringSnapshot: res.monitoringSnapshot,
          };
        } catch (err) {
          if (!isOfflineDbApiError(err)) {
            throw err;
          }
          enterOfflineFallbackMode();
        }
      }

      const mergedLinks: ProjectLinks = {
        ...(projectRef.current.projectLinks ?? {}),
        ...(payload.projectLinks ?? {}),
      };
      const hasAnyTarget = Boolean(
        mergedLinks.websiteUrl ||
          mergedLinks.demoUrl ||
          mergedLinks.githubRepoUrl ||
          mergedLinks.monitoringHealthEndpoint
      );
      const demoSnapshot: ProjectMonitoringSnapshot = {
        checkedAt: new Date().toISOString(),
        overallStatus: hasAnyTarget ? "healthy" : "unconfigured",
        summary: hasAnyTarget
          ? "Links saved in Demo Mode. Sign in to run live server-side HTTP & GitHub monitoring."
          : "No website, GitHub repository, or health endpoint configured yet.",
      };
      setProject((prev) => ({
        ...prev,
        projectLinks: mergedLinks,
        monitoringSnapshot: demoSnapshot,
      }));
      return { projectLinks: mergedLinks, monitoringSnapshot: demoSnapshot };
    },
    [applyWorkspaceState, enterOfflineFallbackMode]
  );

  // Blocker management
  const addBlocker = useCallback(
    (
      title: string,
      severity: "low" | "medium" | "high",
      suggestedAction: string
    ) => {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) return;
      const trimmedAction = suggestedAction.trim();

      const prevProject = projectRef.current;
      const tempId = createUniqueId("blocker");
      const newBlocker: Blocker = {
        id: tempId,
        title: trimmedTitle,
        severity,
        suggestedAction: trimmedAction,
        resolved: false,
      };

      setProject((prev) => ({
        ...prev,
        blockers: [...prev.blockers, newBlocker],
        updatedAt: new Date().toISOString().split("T")[0],
      }));

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        void apiRequest<{ blocker?: Blocker }>(
          `/api/workspaces/${workspaceId}/blockers`,
          {
            method: "POST",
            body: JSON.stringify({
              title: trimmedTitle,
              severity,
              suggestedAction: trimmedAction,
            }),
          }
        )
          .then((res) => {
            if (res.blocker?.id) {
              setProject((prev) => ({
                ...prev,
                blockers: prev.blockers.map((b) =>
                  b.id === tempId ? { ...b, ...res.blocker } : b
                ),
              }));
            }
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to persist new blocker:", err);
            setProject(prevProject);
          });
      }
    },
    [enterOfflineFallbackMode]
  );

  const toggleBlockerResolved = useCallback((blockerId: string) => {
    const prevProject = projectRef.current;
    const target = prevProject.blockers.find((b) => b.id === blockerId);
    if (!target) return;

    const nextResolved = !Boolean(target.resolved);

    setProject((prev) => ({
      ...prev,
      blockers: prev.blockers.map((b) =>
        b.id === blockerId ? { ...b, resolved: nextResolved } : b
      ),
      updatedAt: new Date().toISOString().split("T")[0],
    }));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest<{ blocker?: Blocker }>(
        `/api/workspaces/${workspaceId}/blockers/${blockerId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ resolved: nextResolved }),
        }
      )
        .then((res) => {
          if (res.blocker?.id) {
            setProject((prev) => ({
              ...prev,
              blockers: prev.blockers.map((b) =>
                b.id === blockerId ? { ...b, ...res.blocker } : b
              ),
            }));
          }
        })
        .catch((err) => {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return;
          }
          console.error("Failed to toggle blocker status on server:", err);
          setProject(prevProject);
        });
    }
  }, [enterOfflineFallbackMode]);

  const deleteBlocker = useCallback((blockerId: string) => {
    const prevProject = projectRef.current;

    setProject((prev) => ({
      ...prev,
      blockers: prev.blockers.filter((b) => b.id !== blockerId),
      updatedAt: new Date().toISOString().split("T")[0],
    }));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/blockers/${blockerId}`, {
        method: "DELETE",
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to delete blocker on server:", err);
        setProject(prevProject);
      });
    }
  }, [enterOfflineFallbackMode]);

  // Artifact management
  const addArtifact = useCallback(
    (newArtifact: Omit<Artifact, "id" | "createdAt">): Artifact => {
      const prevArtifacts = artifactsRef.current;
      const tempId = createUniqueId("art");
      const created: Artifact = {
        ...newArtifact,
        id: tempId,
        createdAt: new Date().toISOString().split("T")[0],
      };

      setArtifacts((prev) => [created, ...prev]);

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        void apiRequest<{ artifact?: Artifact }>(
          `/api/workspaces/${workspaceId}/artifacts`,
          {
            method: "POST",
            body: JSON.stringify({
              title: newArtifact.title,
              subtitle: newArtifact.subtitle || undefined,
              category: newArtifact.category,
              authorAgentId: newArtifact.authorAgentId,
              authorAgentName: newArtifact.authorAgentName,
              authorAvatar: newArtifact.authorAvatar,
              format: newArtifact.format,
              content: newArtifact.content,
              summary: newArtifact.summary,
              tags: newArtifact.tags,
              isPinned: newArtifact.isPinned,
            }),
          }
        )
          .then((res) => {
            if (res.artifact?.id) {
              setArtifacts((prev) =>
                prev.map((a) => (a.id === tempId ? { ...a, ...res.artifact } : a))
              );
            }
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to persist artifact:", err);
            setArtifacts(prevArtifacts);
          });
      }

      return created;
    },
    [enterOfflineFallbackMode]
  );

  const deleteArtifact = useCallback((artifactId: string) => {
    const prevArtifacts = artifactsRef.current;
    setArtifacts((prev) => prev.filter((a) => a.id !== artifactId));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/artifacts/${artifactId}`, {
        method: "DELETE",
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to delete artifact on server:", err);
        setArtifacts(prevArtifacts);
      });
    }
  }, [enterOfflineFallbackMode]);

  // AI-Clone & Org updates
  const updateAiClone = useCallback((updates: Partial<AICloneProfile>) => {
    const prevClone = aiCloneRef.current;
    const merged: AICloneProfile = { ...prevClone, ...updates };
    setAiClone(merged);

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}`, {
        method: "PATCH",
        body: JSON.stringify({ aiClone: merged }),
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to update AI Clone on server:", err);
        setAiClone(prevClone);
      });
    }
  }, [enterOfflineFallbackMode]);

  const updateOrgKnowledge = useCallback((updates: Partial<OrgKnowledgeBase>) => {
    const prevOrg = orgKnowledgeRef.current;
    const merged: OrgKnowledgeBase = { ...prevOrg, ...updates };
    setOrgKnowledge(merged);

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}`, {
        method: "PATCH",
        body: JSON.stringify({ orgKnowledge: merged }),
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to update Org Knowledge on server:", err);
        setOrgKnowledge(prevOrg);
      });
    }
  }, [enterOfflineFallbackMode]);

  const updateIntegrations = useCallback(
    (updates: Partial<ChannelIntegrations>) => {
      const prevIntegrations = integrationsRef.current;
      const merged: ChannelIntegrations = { ...prevIntegrations, ...updates };
      setIntegrations(sanitizeIntegrationsForState(merged));

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        void apiRequest<{ state?: SerializedWorkspaceState }>(
          `/api/workspaces/${workspaceId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ integrations: merged }),
          }
        )
          .then((res) => {
            if (res.state?.integrations) {
              setIntegrations(sanitizeIntegrationsForState(res.state.integrations));
            }
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to update channel integrations on server:", err);
            setIntegrations(prevIntegrations);
          });
      }
    },
    [enterOfflineFallbackMode]
  );

  // Custom agent creator
  const addCustomAgent = useCallback(
    (newAgent: Omit<Agent, "id" | "status">): Agent => {
      const prevAgents = agentsRef.current;
      const slug = newAgent.displayName.toLowerCase().replace(/[^a-z0-9]/g, "-");
      const tempId = `${createUniqueId(`agent-${slug}`).slice(0, 48)}`;
      const fullAgent: Agent = {
        ...newAgent,
        id: tempId,
        status: "idle",
        routines: newAgent.routines.map((r) => ({
          ...r,
          agentId: tempId,
          id: r.id || createUniqueId("rt"),
          status: "ready",
        })),
      };

      setAgents((prev) => [...prev, fullAgent]);

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        void apiRequest<{ agent?: Agent }>(
          `/api/workspaces/${workspaceId}/agents`,
          {
            method: "POST",
            body: JSON.stringify({
              displayName: newAgent.displayName,
              role: newAgent.role,
              department: newAgent.department,
              avatar: newAgent.avatar,
              color: newAgent.color,
              model: newAgent.model,
              enabled: newAgent.enabled,
              schedule: newAgent.schedule,
              skills: newAgent.skills,
              systemPrompt: newAgent.systemPrompt,
              routines: newAgent.routines.map((r) => ({
                id: r.id,
                name: r.name,
                description: r.description,
                schedule: r.schedule,
                actionType: r.actionType,
              })),
            }),
          }
        )
          .then((res) => {
            if (res.agent?.id) {
              setAgents((prev) =>
                prev.map((a) => (a.id === tempId ? { ...a, ...res.agent } : a))
              );
            }
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to persist custom agent:", err);
            setAgents(prevAgents);
          });
      }

      return fullAgent;
    },
    [enterOfflineFallbackMode]
  );

  // Create project from Onboarding form
  const createProjectFromOnboarding = useCallback(
    (data: OnboardingFormValues): StartupProject => {
      const prevSnapshot = {
        project: projectRef.current,
        milestones: milestonesRef.current,
        tasks: tasksRef.current,
        artifacts: artifactsRef.current,
        agents: agentsRef.current,
        aiClone: aiCloneRef.current,
        orgKnowledge: orgKnowledgeRef.current,
        readinessBonus: readinessBonusRef.current,
      };

      const startupName = data.name.trim() || "My New Startup";
      const tagline = data.tagline.trim() || "Transforming vision into traction";
      const description = data.description.trim();
      const targetMarket =
        data.targetAudience.trim() || "Early market adopters & decision makers";
      const challenge =
        data.biggestChallenge.trim() ||
        "Securing target customer discovery interviews";
      const dateNow = new Date().toISOString().split("T")[0];

      readinessBonusRef.current = 0;
      appliedScopeBonusRoutineIdsRef.current.clear();

      const newMilestones: Milestone[] = generateRoadmapFromOnboarding(data);

      const newTasks: Task[] = [
        {
          id: createUniqueId("t"),
          milestoneId: "m-1",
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
          id: createUniqueId("t"),
          milestoneId: "m-1",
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
          id: createUniqueId("t"),
          milestoneId: "m-1",
          title: `Map competitive alternatives and current workarounds`,
          description: `Analyze how prospective users currently solve ${challenge}.`,
          status: "todo",
          priority: "medium",
          category: "validation",
          dueDate: "This Week",
          estimatedHours: 1.5,
          aiCoFounderTip:
            "Your biggest competitor is almost always Excel or doing nothing.",
        },
        {
          id: createUniqueId("t"),
          milestoneId: "m-2",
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
          id: createUniqueId("t"),
          milestoneId: "m-3",
          title: `Configure checkout & terms for ${
            data.monetization.trim() || "subscription tier"
          }`,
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

      const baseProject: StartupProject = {
        id: createUniqueId("sp"),
        name: startupName,
        tagline,
        ...(description ? { description } : {}),
        targetMarket,
        stage: data.currentStage || "ideation",
        progressPercent: 0,
        readinessScore: 35,
        currentWeeklyGoal: `Complete 5 customer discovery calls to validate: "${tagline}"`,
        createdAt: dateNow,
        updatedAt: dateNow,
        founder: {
          name: "Founder",
          role: "Founder & Lead Builder",
          avatarUrl: "",
        },
        metrics: {
          interviewsCompleted: 0,
          waitlistCount: 0,
          mvpProgress: 10,
          tasksRemainingThisWeek: newTasks.length,
        },
        blockers: [
          {
            id: createUniqueId("b"),
            title: challenge,
            severity: "high",
            suggestedAction:
              "Run personalized cold outreach on LinkedIn with zero-pitch question framework.",
          },
        ],
      };

      const syncedProject = recalculateProjectMetrics(baseProject, newTasks, 0);
      const syncedMilestones = recalculateMilestones(newMilestones, newTasks);

      setProject(syncedProject);
      setMilestones(syncedMilestones);
      setTasks(newTasks);
      setOnboardingData(data);
      setOnboardingCompleted(true);
      setTailoredAnalysis(null);
      setArtifacts([]);
      setExecutionLogs([]);
      setPendingActions([]);
      setIntelligenceReport(null);
      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          status: "idle",
          routines: a.routines.map((r) => ({
            ...r,
            status: "ready",
            lastRun: undefined,
          })),
        }))
      );
      setAiClone((prev) => ({
        ...prev,
        founderName: "Founder",
        founderRole: "Founder & Lead Builder",
      }));
      setOrgKnowledge({
        companyIdentity: `${startupName} – ${tagline}`,
        brandVoice: "Direct, customer-obsessed, execution-focused",
        valueProposition: description || tagline,
        targetICP: targetMarket,
        elevatorPitch: `${startupName} helps ${targetMarket} solve ${challenge} via ${tagline}.`,
        competitors: [],
        pricingTiers: data.monetization.trim()
          ? [
              {
                name: "Core Plan",
                price: data.monetization.trim(),
                features: tagline,
              },
            ]
          : [],
      });

      if (isAuthenticatedRef.current && !dbOfflineFallbackRef.current) {
        void apiRequest<{
          workspaceId: string;
          state: SerializedWorkspaceState;
        }>("/api/workspaces", {
          method: "POST",
          body: JSON.stringify(data),
        })
          .then(async (created) => {
            localStorage.setItem(ACTIVE_WORKSPACE_KEY, created.workspaceId);
            setActiveWorkspaceId(created.workspaceId);
            applyWorkspaceState(created.state);
            await refreshWorkspaceList();
          })
          .catch((err) => {
            if (isOfflineDbApiError(err)) {
              enterOfflineFallbackMode();
              return;
            }
            console.error("Failed to create workspace on server:", err);
            readinessBonusRef.current = prevSnapshot.readinessBonus;
            setProject(prevSnapshot.project);
            setMilestones(prevSnapshot.milestones);
            setTasks(prevSnapshot.tasks);
            setArtifacts(prevSnapshot.artifacts);
            setAgents(prevSnapshot.agents);
            setAiClone(prevSnapshot.aiClone);
            setOrgKnowledge(prevSnapshot.orgKnowledge);
          });
      }

      return syncedProject;
    },
    [applyWorkspaceState, enterOfflineFallbackMode, refreshWorkspaceList]
  );

  // Analyze startup intake with AI Co-Founder and apply/create tailored workspace
  const analyzeAndCreateProjectFromOnboarding = useCallback(
    async (
      data: OnboardingFormValues
    ): Promise<{ project: StartupProject; analysis: TailoredStartupAnalysis }> => {
      let analysis: TailoredStartupAnalysis;
      try {
        const res = await fetch("/api/onboarding/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getByokHeaders(),
          },
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          let errMessage = `Analyze request failed (${res.status})`;
          let errBody: unknown = undefined;
          try {
            errBody = await res.json();
            if (
              errBody &&
              typeof errBody === "object" &&
              "error" in errBody &&
              typeof (errBody as { error?: unknown }).error === "string" &&
              (errBody as { error: string }).error.trim()
            ) {
              errMessage = (errBody as { error: string }).error;
            }
          } catch {
            // ignore non-JSON error body
          }
          throw new ApiError(errMessage, res.status, errBody);
        }

        const raw = (await res.json()) as
          | { analysis?: TailoredStartupAnalysis }
          | TailoredStartupAnalysis;
        analysis =
          raw && typeof raw === "object" && "analysis" in raw && raw.analysis
            ? raw.analysis
            : (raw as TailoredStartupAnalysis);
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 404) {
          throw err;
        }
        analysis = buildHeuristicStartupAnalysis(data);
      }

      setTailoredAnalysis(analysis);

      if (isAuthenticatedRef.current && !dbOfflineFallbackRef.current) {
        const currentWorkspaceId = activeWorkspaceIdRef.current;
        const activeSummary = workspacesRef.current.find(
          (w) => w.id === currentWorkspaceId
        );
        const shouldTailorInPlace =
          Boolean(currentWorkspaceId) &&
          (activeSummary?.onboardingCompleted === false ||
            (activeSummary?.onboardingCompleted === undefined &&
              onboardingCompletedRef.current === false));

        try {
          const res = shouldTailorInPlace
            ? await apiRequest<{
                workspaceId?: string;
                state: SerializedWorkspaceState;
              }>(`/api/workspaces/${currentWorkspaceId}/onboarding`, {
                method: "POST",
                body: JSON.stringify({
                  ...data,
                  analysis,
                  replaceStarterPlan: true,
                }),
              })
            : await apiRequest<{
                workspaceId: string;
                state: SerializedWorkspaceState;
              }>("/api/workspaces", {
                method: "POST",
                body: JSON.stringify({
                  ...data,
                  analysis,
                }),
              });

          const resolvedWorkspaceId = res.workspaceId || currentWorkspaceId;
          if (resolvedWorkspaceId) {
            localStorage.setItem(ACTIVE_WORKSPACE_KEY, resolvedWorkspaceId);
            setActiveWorkspaceId(resolvedWorkspaceId);
          }
          skipNextMetricsRecalcRef.current = true;
          applyWorkspaceState({
            ...res.state,
            onboardingCompleted: true,
            tailoredAnalysis: analysis,
          });
          await refreshWorkspaceList();
          return { project: res.state.project, analysis };
        } catch (err) {
          if (!isOfflineDbApiError(err)) {
            throw err;
          }
          enterOfflineFallbackMode();
        }
      }

      // Unauthenticated Demo Mode: apply TailoredStartupAnalysis directly to client state
      const startupName = data.name.trim() || "My New Startup";
      const tagline = data.tagline.trim() || "Transforming vision into traction";
      const description = data.description.trim();
      const targetMarket =
        data.targetAudience.trim() || "Early market adopters & decision makers";
      const dateNow = new Date().toISOString().split("T")[0];
      const nowMs = Date.now();

      readinessBonusRef.current = 0;
      appliedScopeBonusRoutineIdsRef.current.clear();

      const newMilestones: Milestone[] = analysis.milestones.map((m) => ({
        id: `m-${m.month}`,
        month: m.month,
        monthName: m.monthName,
        title: m.title,
        description: m.description,
        targetDate: new Date(nowMs + m.month * 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        status: m.month === 1 ? "in_progress" : "planned",
        progressPercent: 0,
        keyDeliverables: m.keyDeliverables,
        metricTarget: m.metricTarget,
      }));

      const tempIdToRealId = new Map<string, string>();
      for (const taskPlan of analysis.tasks) {
        tempIdToRealId.set(taskPlan.tempId, createUniqueId("t"));
      }

      const newTasks: Task[] = analysis.tasks.map((taskPlan) => ({
        id: tempIdToRealId.get(taskPlan.tempId) ?? createUniqueId("t"),
        milestoneId: `m-${taskPlan.milestoneMonth}`,
        title: taskPlan.title,
        description: taskPlan.description,
        status: "todo",
        priority: taskPlan.priority,
        category: taskPlan.category,
        dueDate: taskPlan.dueDate,
        estimatedHours: taskPlan.estimatedHours,
        aiCoFounderTip: taskPlan.aiCoFounderTip,
        dependsOnTaskIds: taskPlan.dependsOnTempIds
          .map((depId) => tempIdToRealId.get(depId))
          .filter((id): id is string => Boolean(id)),
      }));

      const newBlockers: Blocker[] = analysis.blockers.map((b) => ({
        id: createUniqueId("b"),
        title: b.title,
        severity: b.severity,
        suggestedAction: b.suggestedAction,
        resolved: false,
      }));

      const tailoredProject: StartupProject = {
        id: createUniqueId("sp"),
        name: startupName,
        tagline,
        ...(description ? { description } : {}),
        targetMarket,
        stage: data.currentStage || "ideation",
        progressPercent: 0,
        readinessScore: analysis.calibratedReadinessScore,
        currentWeeklyGoal: analysis.weeklyGoal,
        createdAt: dateNow,
        updatedAt: dateNow,
        founder: {
          name: "Founder",
          role: "Founder & Lead Builder",
          avatarUrl: "",
        },
        metrics: {
          interviewsCompleted: 0,
          waitlistCount: 0,
          mvpProgress: 10,
          tasksRemainingThisWeek: newTasks.length,
        },
        ...(data.projectLinks ? { projectLinks: data.projectLinks } : {}),
        monitoringSnapshot: null,
        blockers: newBlockers,
      };

      const blueprintArtifact: Artifact = {
        id: createUniqueId("art"),
        title: `${startupName} — AI Co-Founder 90-Day Blueprint`,
        subtitle: analysis.recommendedStageAssessment,
        category: "strategy",
        authorAgentId: "vanguard-strategy",
        authorAgentName: "Alex Vanguard",
        authorAvatar: "⚡",
        format: "markdown",
        content: [
          `# ${startupName}: 90-Day Startup Blueprint`,
          "",
          `**Tagline:** ${tagline}`,
          `**Calibrated Readiness Score:** ${analysis.calibratedReadinessScore}/100 (${analysis.mode})`,
          "",
          `## Executive Diagnosis`,
          analysis.executiveDiagnosis,
          "",
          `## Strengths`,
          ...analysis.strengths.map((s) => `- ${s}`),
          "",
          `## Key Risks`,
          ...analysis.keyRisks.map((r) => `- ${r}`),
          "",
          `## Unverified Assumptions & Evidence Gaps`,
          ...analysis.unverifiedAssumptions.map((a) => `- Assumption: ${a}`),
          ...analysis.evidenceGaps.map((g) => `- Evidence Gap: ${g}`),
          "",
          `## Weekly Goal`,
          analysis.weeklyGoal,
        ].join("\n"),
        summary: analysis.executiveDiagnosis.slice(0, 240),
        tags: ["onboarding", "blueprint", "90-day-plan"],
        createdAt: dateNow,
        isPinned: true,
      };

      const syncedMilestones = recalculateMilestones(newMilestones, newTasks);

      skipNextMetricsRecalcRef.current = true;
      setProject(tailoredProject);
      setMilestones(syncedMilestones);
      setTasks(newTasks);
      setOnboardingData(data);
      setOnboardingCompleted(true);
      setTailoredAnalysis(analysis);
      setArtifacts([blueprintArtifact]);
      setExecutionLogs([]);
      setPendingActions([]);
      setIntelligenceReport(null);
      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          status: "idle",
          routines: a.routines.map((r) => ({
            ...r,
            status: "ready",
            lastRun: undefined,
          })),
        }))
      );
      setAiClone((prev) => ({
        ...prev,
        founderName: "Founder",
        founderRole: "Founder & Lead Builder",
      }));
      setOrgKnowledge({
        companyIdentity: analysis.orgKnowledge.companyIdentity,
        brandVoice: analysis.orgKnowledge.brandVoice,
        valueProposition: analysis.orgKnowledge.valueProposition,
        targetICP: analysis.orgKnowledge.targetICP,
        elevatorPitch: analysis.orgKnowledge.elevatorPitch,
        competitors: analysis.competitorHypotheses,
        pricingTiers: analysis.orgKnowledge.pricingTiers,
      });

      return { project: tailoredProject, analysis };
    },
    [applyWorkspaceState, enterOfflineFallbackMode, refreshWorkspaceList]
  );

  // Toggle agent active status
  const toggleAgentEnabled = useCallback((agentId: string) => {
    const prevAgents = agentsRef.current;
    const target = prevAgents.find((a) => a.id === agentId);
    if (!target) return;

    const nextEnabled = !target.enabled;
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, enabled: nextEnabled } : a))
    );

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/agents/${agentId}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: nextEnabled }),
      }).catch((err) => {
        if (isOfflineDbApiError(err)) {
          enterOfflineFallbackMode();
          return;
        }
        console.error("Failed to toggle agent status on server:", err);
        setAgents(prevAgents);
      });
    }
  }, [enterOfflineFallbackMode]);

  // Run autonomous standing routine via backend API (authenticated) or agent-runner fallback (demo mode)
  const runStandingRoutine = useCallback(
    async (routineId: string): Promise<RoutineExecutionResult> => {
      let foundAgent: Agent | undefined;
      let foundRoutine: StandingRoutine | undefined;

      for (const a of agentsRef.current) {
        const r = a.routines.find((item) => item.id === routineId);
        if (r) {
          foundAgent = a;
          foundRoutine = r;
          break;
        }
      }

      if (!foundAgent || !foundRoutine) {
        throw new Error(`Routine ${routineId} not found`);
      }

      if (!foundAgent.enabled) {
        throw new Error(
          `Agent ${foundAgent.displayName} is paused. Enable the agent before running routines.`
        );
      }

      const prevRoutineStatus = foundRoutine.status;
      setAgents((prev) =>
        prev.map((a) =>
          a.id === foundAgent!.id
            ? {
                ...a,
                status: "running",
                routines: a.routines.map((r) =>
                  r.id === routineId ? { ...r, status: "running" } : r
                ),
              }
            : a
        )
      );

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        try {
          const res = await apiRequest<{
            mode: "live" | "fallback";
            provider: string;
            executionLog: RoutineExecutionResult;
            artifact?: Artifact;
            tasksCreated?: Task[];
            pendingAction?: PendingActionItem | null;
            state?: SerializedWorkspaceState;
          }>(`/api/workspaces/${workspaceId}/agents/${foundAgent.id}/run`, {
            method: "POST",
            body: JSON.stringify({
              agentId: foundAgent.id,
              routineId,
              preferredProvider: integrationsRef.current.preferredLlmProvider,
            }),
          });

          if (res.state) {
            applyWorkspaceState(res.state);
          } else {
            if (res.artifact) {
              setArtifacts((prev) => [res.artifact!, ...prev]);
            }
            if (res.pendingAction) {
              setPendingActions((prev) => [res.pendingAction!, ...prev]);
            }
            if (res.executionLog) {
              setExecutionLogs((prev) => [res.executionLog, ...prev]);
            }
            setAgents((prev) =>
              prev.map((a) =>
                a.id === foundAgent!.id
                  ? {
                      ...a,
                      status: "idle",
                      routines: a.routines.map((r) =>
                        r.id === routineId ? { ...r, status: "completed" } : r
                      ),
                    }
                  : a
              )
            );
          }

          return res.executionLog;
        } catch (err) {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
          } else {
            setAgents((prev) =>
              prev.map((a) =>
                a.id === foundAgent!.id
                  ? {
                      ...a,
                      status: "idle",
                      routines: a.routines.map((r) =>
                        r.id === routineId ? { ...r, status: prevRoutineStatus } : r
                      ),
                    }
                  : a
              )
            );
            throw err;
          }
        }
      }

      try {
        const output = await executeAgentRoutine({
          project: projectRef.current,
          milestones: milestonesRef.current,
          tasks: tasksRef.current,
          blockers: projectRef.current.blockers,
          aiClone: aiCloneRef.current,
          orgKnowledge: orgKnowledgeRef.current,
          preferredProvider: "local_heuristic",
          agent: foundAgent,
          routine: foundRoutine,
        });

        const deliverablesCreated: string[] = [];
        if (output.deliverable) {
          const targetMilestone =
            milestonesRef.current.find(
              (m) => m.month === output.deliverable!.milestoneMonth
            ) ?? milestonesRef.current[0];
          if (targetMilestone) {
            addMilestoneDeliverable(
              targetMilestone.id,
              output.deliverable.deliverable
            );
          }
          deliverablesCreated.push(output.deliverable.deliverable);
        }

        const tasksAdded: string[] = [];
        for (const taskDraft of output.tasks) {
          tasksAdded.push(taskDraft.title);
          addTask({
            milestoneId: taskDraft.milestoneId,
            title: taskDraft.title,
            description: taskDraft.description,
            status: "todo",
            priority: taskDraft.priority,
            category: taskDraft.category,
            dueDate: taskDraft.dueDate,
            estimatedHours: taskDraft.estimatedHours,
            aiCoFounderTip: taskDraft.aiCoFounderTip,
          });
        }

        if (output.applyScopeReductionBonus) {
          const bonusResult = applyScopeReductionBonus(
            readinessBonusRef.current,
            appliedScopeBonusRoutineIdsRef.current,
            foundRoutine.id
          );
          readinessBonusRef.current = bonusResult.nextBonus;
          if (bonusResult.applied) {
            setProject((prev) =>
              recalculateProjectMetrics(
                prev,
                tasksRef.current,
                readinessBonusRef.current
              )
            );
          }
        }

        if (output.weeklyGoal) {
          updateProject({ currentWeeklyGoal: output.weeklyGoal });
        }

        addArtifact(output.artifact);

        if (
          output.outboundSummary &&
          (integrationsRef.current.telegramEnabled ||
            integrationsRef.current.discordEnabled)
        ) {
          const demoPendingAction: PendingActionItem = {
            id: createUniqueId("pa"),
            workspaceId: projectRef.current.id || "demo",
            agentId: foundAgent.id,
            actionType: "channel_dispatch",
            title: output.outboundSummary.title,
            description: output.outboundSummary.description,
            payload: output.outboundSummary.channelPayload,
            status: "pending",
            requestedAt: new Date().toISOString(),
          };
          setPendingActions((prev) => [demoPendingAction, ...prev]);
        }

        const timeStr = new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });

        const result: RoutineExecutionResult = {
          id: createUniqueId("exec"),
          routineId,
          agentId: foundAgent.id,
          agentName: foundAgent.displayName,
          agentAvatar: foundAgent.avatar,
          executedAt: `Today at ${timeStr}`,
          headline: output.headline,
          summary: output.summary,
          deliverablesCreated,
          tasksAdded,
          logSteps: output.logSteps,
        };

        setAgents((prev) =>
          prev.map((a) =>
            a.id === foundAgent!.id
              ? {
                  ...a,
                  status: "idle",
                  routines: a.routines.map((r) =>
                    r.id === routineId
                      ? { ...r, status: "completed", lastRun: `Today at ${timeStr}` }
                      : r
                  ),
                }
              : a
          )
        );

        setExecutionLogs((prev) => [result, ...prev]);

        return result;
      } catch (err) {
        setAgents((prev) =>
          prev.map((a) =>
            a.id === foundAgent!.id
              ? {
                  ...a,
                  status: "idle",
                  routines: a.routines.map((r) =>
                    r.id === routineId ? { ...r, status: prevRoutineStatus } : r
                  ),
                }
              : a
          )
        );
        throw err;
      }
    },
    [
      applyWorkspaceState,
      enterOfflineFallbackMode,
      addTask,
      addArtifact,
      addMilestoneDeliverable,
      updateProject,
    ]
  );

  // Execute specialized skill via backend API or client fallback runner
  const runSkill = useCallback(
    async (
      skillId: string
    ): Promise<{
      mode: "live" | "fallback";
      provider: string;
      artifact: Artifact;
      executionLog: RoutineExecutionResult;
    }> => {
      const skill = skillCatalog.find((s) => s.id === skillId);
      if (!skill) {
        throw new Error(`Skill ${skillId} not found`);
      }

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        try {
          const res = await apiRequest<{
            mode: "live" | "fallback";
            provider: string;
            artifact: Artifact;
            executionLog: RoutineExecutionResult;
            state?: SerializedWorkspaceState;
          }>(`/api/workspaces/${workspaceId}/skills/${skillId}/run`, {
            method: "POST",
            body: JSON.stringify({
              skillId,
              preferredProvider: integrationsRef.current.preferredLlmProvider,
            }),
          });

          if (res.state) {
            applyWorkspaceState(res.state);
          } else {
            setArtifacts((prev) => [res.artifact, ...prev]);
            setExecutionLogs((prev) => [res.executionLog, ...prev]);
          }

          return {
            mode: res.mode,
            provider: res.provider,
            artifact: res.artifact,
            executionLog: res.executionLog,
          };
        } catch (err) {
          if (!isOfflineDbApiError(err)) {
            throw err;
          }
          enterOfflineFallbackMode();
        }
      }

      const matchedAgent = agentsRef.current.find((a) =>
        skill.assignedAgent.toLowerCase().includes(a.displayName.split(" ")[0].toLowerCase())
      );

      const output = await executeSkill({
        project: projectRef.current,
        milestones: milestonesRef.current,
        tasks: tasksRef.current,
        blockers: projectRef.current.blockers,
        aiClone: aiCloneRef.current,
        orgKnowledge: orgKnowledgeRef.current,
        preferredProvider: "local_heuristic",
        skill,
        agent: matchedAgent,
      });

      if (output.deliverable) {
        const targetMilestone =
          milestonesRef.current.find(
            (m) => m.month === output.deliverable!.milestoneMonth
          ) ?? milestonesRef.current[0];
        if (targetMilestone) {
          addMilestoneDeliverable(
            targetMilestone.id,
            output.deliverable.deliverable
          );
        }
      }

      if (output.task) {
        addTask({
          milestoneId: output.task.milestoneId,
          title: output.task.title,
          description: output.task.description,
          status: "todo",
          priority: output.task.priority,
          category: output.task.category,
          dueDate: output.task.dueDate,
          estimatedHours: output.task.estimatedHours,
          aiCoFounderTip: output.task.aiCoFounderTip,
        });
      }

      const createdArtifact = addArtifact(output.artifact);
      const timeStr = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const createdLog: RoutineExecutionResult = {
        ...output.executionLog,
        id: output.executionLog.id ?? createUniqueId("exec"),
        executedAt: output.executionLog.executedAt ?? `Today at ${timeStr}`,
      };
      setExecutionLogs((prev) => [createdLog, ...prev]);

      return {
        mode: output.mode,
        provider: output.provider,
        artifact: createdArtifact,
        executionLog: createdLog,
      };
    },
    [
      applyWorkspaceState,
      enterOfflineFallbackMode,
      addMilestoneDeliverable,
      addTask,
      addArtifact,
    ]
  );

  // Generate Startup Intelligence Report (SWOT, positioning, pricing, risk matrix)
  const generateIntelligence = useCallback(
    async (focusArea?: string): Promise<StartupIntelligenceReport | null> => {
      setIsGeneratingIntelligence(true);
      try {
        const workspaceId = activeWorkspaceIdRef.current;
        if (isAuthenticatedRef.current && workspaceId) {
          try {
            const res = await apiRequest<{ report: StartupIntelligenceReport }>(
              `/api/workspaces/${workspaceId}/intelligence`,
              {
                method: "POST",
                body: JSON.stringify({
                  ...(focusArea?.trim() ? { focusArea: focusArea.trim() } : {}),
                  preferredProvider: integrationsRef.current.preferredLlmProvider,
                }),
              }
            );
            setIntelligenceReport(res.report);
            return res.report;
          } catch (err) {
            if (!isOfflineDbApiError(err)) {
              throw err;
            }
            enterOfflineFallbackMode();
          }
        }

        const report = await generateStartupIntelligence({
          project: projectRef.current,
          milestones: milestonesRef.current,
          tasks: tasksRef.current,
          blockers: projectRef.current.blockers,
          aiClone: aiCloneRef.current,
          orgKnowledge: orgKnowledgeRef.current,
          preferredProvider: "local_heuristic",
          focusArea,
        });
        setIntelligenceReport(report);
        return report;
      } finally {
        setIsGeneratingIntelligence(false);
      }
    },
    [enterOfflineFallbackMode]
  );

  // Adaptive Roadmap Reschedule
  const runAdaptiveReschedule = useCallback(async (): Promise<{
    adjustmentsSummary: string[];
    delayedCount: number;
  }> => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      try {
        const res = await apiRequest<{
          adjustmentsSummary: string[] | string;
          delayedCount: number;
          state?: SerializedWorkspaceState;
        }>(`/api/workspaces/${workspaceId}/planner/reschedule`, {
          method: "POST",
          body: JSON.stringify({}),
        });
        if (res.state) {
          applyWorkspaceState(res.state);
        }
        return {
          adjustmentsSummary: normalizeAdjustmentsSummary(res.adjustmentsSummary),
          delayedCount: typeof res.delayedCount === "number" ? res.delayedCount : 0,
        };
      } catch (err) {
        if (!isOfflineDbApiError(err)) {
          throw err;
        }
        enterOfflineFallbackMode();
      }
    }

    const result = computeAdaptiveReschedule(
      milestonesRef.current,
      tasksRef.current,
      projectRef.current.blockers
    );
    setMilestones(result.milestones);
    return {
      adjustmentsSummary: normalizeAdjustmentsSummary(result.adjustmentsSummary),
      delayedCount: result.delayedCount,
    };
  }, [applyWorkspaceState, enterOfflineFallbackMode]);

  // Resolve HITL Pending Action (approve or reject)
  const resolvePendingAction = useCallback(
    async (actionId: string, decision: "approve" | "reject"): Promise<void> => {
      const prevActions = pendingActionsRef.current;
      const nextStatus: PendingActionItem["status"] =
        decision === "approve" ? "approved" : "rejected";
      const resolvedAt = new Date().toISOString();

      setPendingActions((prev) =>
        prev.map((pa) =>
          pa.id === actionId ? { ...pa, status: nextStatus, resolvedAt } : pa
        )
      );

      const workspaceId = activeWorkspaceIdRef.current;
      if (isAuthenticatedRef.current && workspaceId) {
        try {
          const res = await apiRequest<{
            pendingAction?: PendingActionItem;
          }>(`/api/workspaces/${workspaceId}/pending-actions/${actionId}`, {
            method: "PATCH",
            body: JSON.stringify({ decision, action: decision }),
          });
          if (res.pendingAction) {
            setPendingActions((prev) =>
              prev.map((pa) => (pa.id === actionId ? res.pendingAction! : pa))
            );
          }
        } catch (err) {
          if (isOfflineDbApiError(err)) {
            enterOfflineFallbackMode();
            return;
          }
          setPendingActions(prevActions);
          throw err;
        }
      }
    },
    [enterOfflineFallbackMode]
  );

  const applyImportedAiProject = useCallback((imported: ImportedProjectData) => {
    const mappedStage =
      imported.currentStage === "idea"
        ? "ideation"
        : imported.currentStage === "launched"
        ? "launch"
        : imported.currentStage === "revenue"
        ? "growth"
        : imported.currentStage;

    setProject((prev) => ({
      ...prev,
      name: imported.name || prev.name,
      tagline: imported.tagline || prev.tagline,
      description: imported.description || prev.description,
      targetMarket: imported.targetAudience || prev.targetMarket,
      stage: mappedStage,
      currentWeeklyGoal: imported.primaryGoal90Days || prev.currentWeeklyGoal,
      projectLinks: {
        ...(prev.projectLinks ?? {}),
        ...(imported.projectLinks?.websiteUrl
          ? { websiteUrl: imported.projectLinks.websiteUrl }
          : {}),
        ...(imported.projectLinks?.githubRepoUrl
          ? { githubRepoUrl: imported.projectLinks.githubRepoUrl }
          : {}),
        ...(imported.projectLinks?.demoUrl
          ? { demoUrl: imported.projectLinks.demoUrl }
          : {}),
        ...(imported.projectLinks?.docsUrl
          ? { docsUrl: imported.projectLinks.docsUrl }
          : {}),
      },
    }));

    setOrgKnowledge((prev) => ({
      ...prev,
      companyIdentity: imported.orgKnowledge.companyIdentity || prev.companyIdentity,
      valueProposition: imported.orgKnowledge.valueProposition || prev.valueProposition,
      targetICP: imported.orgKnowledge.targetICP || prev.targetICP,
      brandVoice: imported.orgKnowledge.brandVoice || prev.brandVoice,
      elevatorPitch: imported.orgKnowledge.elevatorPitch || prev.elevatorPitch,
    }));

    setOnboardingData((prev) => ({
      ...(prev ?? {
        name: imported.name,
        tagline: imported.tagline,
        description: imported.description,
        targetAudience: imported.targetAudience,
        monetization: imported.monetization,
        currentStage: mappedStage,
        primaryGoal90Days: imported.primaryGoal90Days,
        biggestChallenge: imported.biggestChallenge,
      }),
      name: imported.name,
      tagline: imported.tagline,
      description: imported.description,
      proposedSolution: imported.proposedSolution,
      targetAudience: imported.targetAudience,
      monetization: imported.monetization,
      currentStage: mappedStage,
      primaryGoal90Days: imported.primaryGoal90Days,
      biggestChallenge: imported.biggestChallenge,
      ...(imported.industry ? { industry: imported.industry } : {}),
      ...(imported.geographicMarket
        ? { geographicMarket: imported.geographicMarket }
        : {}),
      ...(imported.currentTraction
        ? { currentTraction: imported.currentTraction }
        : {}),
      ...(imported.founderBackground
        ? { founderBackground: imported.founderBackground }
        : {}),
      ...(imported.founderSkills?.length
        ? { founderSkills: imported.founderSkills }
        : {}),
    }));
  }, []);

  // Reset to Demo Data (Live Demo Mode only)
  const resetToDemo = useCallback(() => {
    if (isAuthenticatedRef.current) return;
    readinessBonusRef.current = 0;
    appliedScopeBonusRoutineIdsRef.current.clear();
    setProject(initialStartupProject);
    setMilestones(initialMilestones);
    setTasks(initialTasks);
    setAgents(initialAgents);
    setExecutionLogs(initialExecutionLogs);
    setArtifacts(initialArtifacts);
    setAiClone(initialAiClone);
    setOrgKnowledge(initialOrgKnowledge);
    setIntegrations(initialChannelIntegrations);
    setOnboardingData(null);
    setOnboardingCompleted(true);
    setTailoredAnalysis(null);
    setPendingActions([]);
    setIntelligenceReport(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn("Could not remove localStorage key:", e);
    }
  }, []);

  // Export Blueprint as JSON
  const exportBlueprintJSON = useCallback(() => {
    try {
      const blueprint = {
        exportedAt: new Date().toISOString(),
        version: "2.0",
        startup: project,
        aiClone,
        orgKnowledge,
        milestones,
        tasks,
        agents,
        artifacts,
        executionLogs,
      };

      const safeName = sanitizeFilename(project.name, "startup");
      downloadBlobFile(
        JSON.stringify(blueprint, null, 2),
        `${safeName}-90day-blueprint.json`,
        "application/json;charset=utf-8"
      );
    } catch (err) {
      console.error("Failed to export blueprint:", err);
    }
  }, [
    project,
    aiClone,
    orgKnowledge,
    milestones,
    tasks,
    agents,
    artifacts,
    executionLogs,
  ]);

  // Export Investor Update Markdown
  const exportInvestorUpdateMarkdown = useCallback(() => {
    try {
      const completedTasks = tasks.filter((t) => t.status === "completed");
      const activeMilestone =
        milestones.find((m) => m.status === "in_progress") || milestones[0];

      const content = `# Monthly Founder Update: ${project.name}
**Date**: ${new Date().toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        day: "numeric",
      })}  
**Founder**: ${project.founder.name} (${project.founder.role})  
**Phase**: Month ${activeMilestone?.month || 1} • Readiness Score ${
        project.readinessScore
      }/100

---

## 🚀 1. The One-Liner
> **${project.name}**: ${project.tagline}  
> Targeting: ${project.targetMarket}

---

## 📈 2. Velocity & Key Highlights
- **Readiness Score**: ${project.readinessScore} / 100
- **Overall Roadmap Progress**: ${project.progressPercent}%
- **Interviews Completed**: ${project.metrics.interviewsCompleted}
- **Tasks Executed**: ${completedTasks.length} / ${tasks.length}
- **Current Weekly Goal**: ${project.currentWeeklyGoal}

---

## 🎯 3. Current Sprint Focus (${activeMilestone?.monthName || "Active Month"})
- **Milestone**: ${activeMilestone?.title || "Validation Sprint"}
- **Target Deliverables**:
${
  activeMilestone?.keyDeliverables
    .map(
      (d) =>
        `  - [${activeMilestone.status === "completed" ? "x" : " "}] ${d}`
    )
    .join("\n") || "  - Active validation sprint"
}

---

## 🛑 4. Current Blockers & Asks
${
  project.blockers
    .map(
      (b) =>
        `- **${b.severity.toUpperCase()}**: ${b.title}\n  *Action*: ${
          b.suggestedAction
        }`
    )
    .join("\n\n") || "- None currently."
}

---
*Synthesized autonomously by AI Co-Founder Platform*
`;

      const safeName = sanitizeFilename(project.name, "startup");
      downloadBlobFile(
        content,
        `${safeName}-investor-update.md`,
        "text/markdown;charset=utf-8"
      );
    } catch (err) {
      console.error("Failed to export investor update:", err);
    }
  }, [project, milestones, tasks]);

  // Export GitHub Issues CSV with formula-injection neutralization
  const exportGitHubIssuesCSV = useCallback(() => {
    try {
      const csvContent = buildTasksCsv(tasks);
      const safeName = sanitizeFilename(project.name, "startup");
      downloadBlobFile(
        csvContent,
        `${safeName}-github-issues.csv`,
        "text/csv;charset=utf-8"
      );
    } catch (err) {
      console.error("Failed to export GitHub CSV:", err);
    }
  }, [project, tasks]);

  const contextValue = useMemo<StartupContextType>(
    () => ({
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
      onboardingCompleted,
      tailoredAnalysis,
      pendingActions,
      intelligenceReport,
      isGeneratingIntelligence,
      isHydrated,
      isAuthenticated,
      dbOfflineFallback,
      user,
      workspaces,
      activeWorkspaceId,
      hasLegacyLocalData,
      isImportingLocalData,
      retryDatabaseConnection,
      switchWorkspace,
      importLegacyLocalData,
      dismissLegacyLocalData,
      createProjectFromOnboarding,
      analyzeAndCreateProjectFromOnboarding,
      toggleTaskStatus,
      updateTaskDependencies,
      addTask,
      deleteTask,
      addMilestoneDeliverable,
      runAdaptiveReschedule,
      updateProject,
      saveAndRunProjectMonitor,
      addBlocker,
      toggleBlockerResolved,
      deleteBlocker,
      runStandingRoutine,
      runSkill,
      generateIntelligence,
      resolvePendingAction,
      toggleAgentEnabled,
      addCustomAgent,
      addArtifact,
      deleteArtifact,
      updateAiClone,
      updateOrgKnowledge,
      updateIntegrations,
      applyImportedAiProject,
      resetToDemo,
      exportBlueprintJSON,
      exportInvestorUpdateMarkdown,
      exportGitHubIssuesCSV,
    }),
    [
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
      onboardingCompleted,
      tailoredAnalysis,
      pendingActions,
      intelligenceReport,
      isGeneratingIntelligence,
      isHydrated,
      isAuthenticated,
      dbOfflineFallback,
      user,
      workspaces,
      activeWorkspaceId,
      hasLegacyLocalData,
      isImportingLocalData,
      retryDatabaseConnection,
      switchWorkspace,
      importLegacyLocalData,
      dismissLegacyLocalData,
      createProjectFromOnboarding,
      analyzeAndCreateProjectFromOnboarding,
      toggleTaskStatus,
      updateTaskDependencies,
      addTask,
      deleteTask,
      addMilestoneDeliverable,
      runAdaptiveReschedule,
      updateProject,
      saveAndRunProjectMonitor,
      addBlocker,
      toggleBlockerResolved,
      deleteBlocker,
      runStandingRoutine,
      runSkill,
      generateIntelligence,
      resolvePendingAction,
      toggleAgentEnabled,
      addCustomAgent,
      addArtifact,
      deleteArtifact,
      updateAiClone,
      updateOrgKnowledge,
      updateIntegrations,
      applyImportedAiProject,
      resetToDemo,
      exportBlueprintJSON,
      exportInvestorUpdateMarkdown,
      exportGitHubIssuesCSV,
    ]
  );

  return (
    <StartupContext.Provider value={contextValue}>
      {children}
    </StartupContext.Provider>
  );
};

export const StartupProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  return (
    <SessionProvider>
      <StartupProviderInner>{children}</StartupProviderInner>
    </SessionProvider>
  );
};

export function useStartup(): StartupContextType {
  const context = useContext(StartupContext);
  if (!context) {
    throw new Error("useStartup must be used within a StartupProvider");
  }
  return context;
}
