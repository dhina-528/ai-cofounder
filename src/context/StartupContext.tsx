"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { Blocker, StartupProject, OnboardingFormValues } from "@/types/startup";
import { Milestone } from "@/types/milestone";
import { Task } from "@/types/task";
import {
  Agent,
  StandingRoutine,
  RoutineExecutionResult,
  RoutineExecutionStep,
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
  readinessBonus?: number;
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
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.error === "string" && errBody.error.trim()) {
        message = errBody.error;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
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
  isHydrated: boolean;
  isAuthenticated: boolean;
  user: SessionUserSummary | null;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  hasLegacyLocalData: boolean;
  isImportingLocalData: boolean;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  importLegacyLocalData: () => Promise<void>;
  dismissLegacyLocalData: () => void;
  createProjectFromOnboarding: (data: OnboardingFormValues) => StartupProject;
  toggleTaskStatus: (taskId: string) => void;
  addTask: (newTask: Omit<Task, "id">) => void;
  deleteTask: (taskId: string) => void;
  addMilestoneDeliverable: (milestoneId: string, deliverable: string) => void;
  updateProject: (updates: Partial<StartupProject>) => void;
  addBlocker: (
    title: string,
    severity: "low" | "medium" | "high",
    suggestedAction: string
  ) => void;
  toggleBlockerResolved: (blockerId: string) => void;
  deleteBlocker: (blockerId: string) => void;
  runStandingRoutine: (routineId: string) => Promise<RoutineExecutionResult>;
  toggleAgentEnabled: (agentId: string) => void;
  addCustomAgent: (newAgent: Omit<Agent, "id" | "status">) => Agent;
  addArtifact: (newArtifact: Omit<Artifact, "id" | "createdAt">) => Artifact;
  deleteArtifact: (artifactId: string) => void;
  updateAiClone: (updates: Partial<AICloneProfile>) => void;
  updateOrgKnowledge: (updates: Partial<OrgKnowledgeBase>) => void;
  updateIntegrations: (updates: Partial<ChannelIntegrations>) => void;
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
        ? "in_progress"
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
  const user: SessionUserSummary | null =
    isAuthenticated && session?.user
      ? {
          id: session.user.id,
          name: session.user.name ?? null,
          email: session.user.email ?? null,
        }
      : null;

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
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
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
  const activeWorkspaceIdRef = useRef(activeWorkspaceId);
  activeWorkspaceIdRef.current = activeWorkspaceId;
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const applyWorkspaceState = useCallback((state: SerializedWorkspaceState) => {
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
  }, []);

  const refreshWorkspaceList = useCallback(async (): Promise<WorkspaceSummary[]> => {
    const res = await apiRequest<{ workspaces: WorkspaceSummary[] }>("/api/workspaces");
    const list = Array.isArray(res.workspaces) ? res.workspaces : [];
    setWorkspaces(list);
    return list;
  }, []);

  // 1. Hydrate based on auth session state
  useEffect(() => {
    if (sessionStatus === "loading") return;

    let cancelled = false;
    setIsHydrated(false);

    if (sessionStatus === "unauthenticated") {
      setWorkspaces([]);
      setActiveWorkspaceId(null);
      setHasLegacyLocalData(false);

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
      } finally {
        if (!cancelled) setIsHydrated(true);
      }

      return () => {
        cancelled = true;
      };
    }

    // Authenticated hydration from PostgreSQL APIs
    const hydrateAuthenticated = async () => {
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
        if (cancelled) return;

        if (list.length === 0) {
          const created = await apiRequest<{
            workspaceId: string;
            state: SerializedWorkspaceState;
          }>("/api/workspaces", {
            method: "POST",
            body: JSON.stringify(buildDefaultOnboardingPayload()),
          });
          if (cancelled) return;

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
        if (cancelled) return;

        if (detail.state) {
          applyWorkspaceState(detail.state);
        }
      } catch (err) {
        console.error("Failed to hydrate authenticated workspace:", err);
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    };

    void hydrateAuthenticated();

    return () => {
      cancelled = true;
    };
  }, [sessionStatus, applyWorkspaceState, refreshWorkspaceList]);

  // 2. Persist state changes to localStorage ONLY in unauthenticated Live Demo Mode
  useEffect(() => {
    if (!isHydrated || sessionStatus !== "unauthenticated") return;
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
    isHydrated,
    sessionStatus,
  ]);

  // 3. Keep derived progress and metrics in sync whenever tasks or interview count change
  useEffect(() => {
    if (!isHydrated) return;

    setMilestones((currentMilestones) => recalculateMilestones(currentMilestones, tasks));
    setProject((currentProject) =>
      recalculateProjectMetrics(currentProject, tasks, readinessBonusRef.current)
    );
  }, [tasks, project.metrics.interviewsCompleted, isHydrated]);

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!isAuthenticatedRef.current || !workspaceId) return;
      const detail = await apiRequest<{ state: SerializedWorkspaceState }>(
        `/api/workspaces/${workspaceId}`
      );
      if (detail.state) {
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
        setActiveWorkspaceId(workspaceId);
        applyWorkspaceState(detail.state);
      }
    },
    [applyWorkspaceState]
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
      console.error("Failed to import legacy local data:", err);
      throw err;
    } finally {
      setIsImportingLocalData(false);
    }
  }, [applyWorkspaceState, refreshWorkspaceList]);

  const dismissLegacyLocalData = useCallback(() => {
    setHasLegacyLocalData(false);
    try {
      sessionStorage.setItem(LEGACY_DISMISSED_KEY, "1");
    } catch {
      // ignore storage access issues
    }
  }, []);

  // Toggle task status
  const toggleTaskStatus = useCallback((taskId: string) => {
    const prevTasks = tasksRef.current;
    const target = prevTasks.find((t) => t.id === taskId);
    if (!target) return;

    const nextStatus: Task["status"] =
      target.status === "completed" ? "todo" : "completed";

    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, status: nextStatus } : task
      )
    );

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }).catch((err) => {
        console.error("Failed to toggle task status on server:", err);
        setTasks(prevTasks);
      });
    }
  }, []);

  // Add task
  const addTask = useCallback((newTaskData: Omit<Task, "id">) => {
    const prevTasks = tasksRef.current;
    const tempId = createUniqueId("task");
    const newTask: Task = {
      ...newTaskData,
      id: tempId,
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
          console.error("Failed to persist new task:", err);
          setTasks(prevTasks);
        });
    }
  }, []);

  // Delete task
  const deleteTask = useCallback((taskId: string) => {
    const prevTasks = tasksRef.current;
    setTasks((prev) => prev.filter((task) => task.id !== taskId));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
        method: "DELETE",
      }).catch((err) => {
        console.error("Failed to delete task on server:", err);
        setTasks(prevTasks);
      });
    }
  }, []);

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
          console.error("Failed to add milestone deliverable on server:", err);
          setMilestones(prevMilestones);
        });
      }
    },
    []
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
            console.error("Failed to update workspace project:", err);
            setProject(prevProject);
          });
      }
    }
  }, []);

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
            console.error("Failed to persist new blocker:", err);
            setProject(prevProject);
          });
      }
    },
    []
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
          console.error("Failed to toggle blocker status on server:", err);
          setProject(prevProject);
        });
    }
  }, []);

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
        console.error("Failed to delete blocker on server:", err);
        setProject(prevProject);
      });
    }
  }, []);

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
            console.error("Failed to persist artifact:", err);
            setArtifacts(prevArtifacts);
          });
      }

      return created;
    },
    []
  );

  const deleteArtifact = useCallback((artifactId: string) => {
    const prevArtifacts = artifactsRef.current;
    setArtifacts((prev) => prev.filter((a) => a.id !== artifactId));

    const workspaceId = activeWorkspaceIdRef.current;
    if (isAuthenticatedRef.current && workspaceId) {
      void apiRequest(`/api/workspaces/${workspaceId}/artifacts/${artifactId}`, {
        method: "DELETE",
      }).catch((err) => {
        console.error("Failed to delete artifact on server:", err);
        setArtifacts(prevArtifacts);
      });
    }
  }, []);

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
        console.error("Failed to update AI Clone on server:", err);
        setAiClone(prevClone);
      });
    }
  }, []);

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
        console.error("Failed to update Org Knowledge on server:", err);
        setOrgKnowledge(prevOrg);
      });
    }
  }, []);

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
            console.error("Failed to update channel integrations on server:", err);
            setIntegrations(prevIntegrations);
          });
      }
    },
    []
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
            console.error("Failed to persist custom agent:", err);
            setAgents(prevAgents);
          });
      }

      return fullAgent;
    },
    []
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
      setArtifacts([]);
      setExecutionLogs([]);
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

      if (isAuthenticatedRef.current) {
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
    [applyWorkspaceState, refreshWorkspaceList]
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
        console.error("Failed to toggle agent status on server:", err);
        setAgents(prevAgents);
      });
    }
  }, []);

  // Run autonomous standing routine and synthesize complete Artifact
  const runStandingRoutine = useCallback(
    async (routineId: string): Promise<RoutineExecutionResult> => {
      let foundAgent: Agent | undefined;
      let foundRoutine: StandingRoutine | undefined;

      for (const a of agents) {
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

      await new Promise((resolve) => setTimeout(resolve, 800));

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      let headline = "";
      let summary = "";
      let artifactContent = "";
      let artifactCategory: Artifact["category"] = "strategy";
      const deliverablesCreated: string[] = [];
      const tasksAdded: string[] = [];
      const logSteps: RoutineExecutionStep[] = [];

      const targetAudience = project.targetMarket || "target customers";
      const startupName = project.name || "Startup";

      const month1Id = milestones.find((m) => m.month === 1)?.id ?? "m-1";
      const month2Id = milestones.find((m) => m.month === 2)?.id ?? "m-2";
      const month3Id = milestones.find((m) => m.month === 3)?.id ?? "m-3";

      if (foundRoutine.actionType === "interview_generator") {
        headline = `Mom Test Customer Discovery Guide for ${startupName}`;
        summary = `Synthesized 5 unbiased discovery questions specifically designed for ${targetAudience}. Focused on extracting real past behaviors without pitching the solution prematurely.`;
        artifactCategory = "discovery";
        const newDeliverable = `Mom Test Discovery Questionnaire for ${targetAudience}`;
        deliverablesCreated.push(newDeliverable);
        addMilestoneDeliverable(month1Id, newDeliverable);

        const newTaskTitle = `Conduct 3 Mom Test interviews with ${targetAudience} using Scout's guide`;
        tasksAdded.push(newTaskTitle);
        addTask({
          milestoneId: month1Id,
          title: newTaskTitle,
          description: `Ask: "What do you currently spend in time or money to solve ${project.tagline}?" and observe friction points.`,
          status: "todo",
          priority: "urgent",
          category: "validation",
          dueDate: "This Week",
          estimatedHours: 2.0,
          aiCoFounderTip:
            "Never ask 'Do you think this is a good idea?' Instead ask 'When was the last time this problem occurred?'",
        });

        artifactContent = `# Mom Test Discovery Guide: ${startupName}

### Target Audience: ${targetAudience}
*Generated by Scout • Standing Job Execution*

1. **"Walk me through the last time your team had to manage ${project.tagline}."**
2. **"What have you tried or purchased to solve this in the past 60 days?"**
3. **"Who else in your organization got pulled into that problem?"**
4. **"What did that workaround cost you in either engineering hours or budget?"**
5. **"If we solve this with a 14-day prototype, can we set up a follow-up test with your team?"**
`;

        logSteps.push(
          {
            step: "Target Persona Modeling",
            timestamp: timeStr,
            detail: `Loaded ICP parameters: ${targetAudience}.`,
          },
          {
            step: "Hypothesis Inversion",
            timestamp: timeStr,
            detail: `Inverted "${project.tagline}" into non-leading behavioral discovery questions.`,
          },
          {
            step: "Artifact Deployment",
            timestamp: timeStr,
            detail: "Generated questionnaire & injected into Month 1 deliverables.",
          }
        );
      } else if (foundRoutine.actionType === "outbound_sequence") {
        headline = `Cold Discovery Outbound Sequence for ${startupName}`;
        summary = `Created 3 high-converting cold outbound templates tailored to ${targetAudience}. Features a 2-sentence value hook and low-friction 15-minute discovery call ask.`;
        artifactCategory = "growth";
        const newDeliverable = `Cold Outbound Multi-Touch Sequence for ${targetAudience}`;
        deliverablesCreated.push(newDeliverable);
        addMilestoneDeliverable(month1Id, newDeliverable);

        const newTaskTitle = `Dispatch 15 personalized cold messages using Pulse's outbound pack`;
        tasksAdded.push(newTaskTitle);
        addTask({
          milestoneId: month1Id,
          title: newTaskTitle,
          description: `Target verified ${targetAudience} on LinkedIn with zero-pitch problem inquiry.`,
          status: "todo",
          priority: "high",
          category: "marketing",
          dueDate: "Tomorrow",
          estimatedHours: 1.5,
          aiCoFounderTip:
            "Personalize the first 8 words with a specific observation about their company.",
        });

        artifactContent = `# 3-Touch Cold Discovery Sequence: ${startupName}
*Target Market: ${targetAudience} • Synthesized by Pulse*

### Touch 1 (Day 1 - Zero-Pitch Research Inquiry)
"Hey {FirstName} — noticed you lead {Area} at {Company}. We're assembling a benchmark on how teams handle ${project.tagline}. Not selling anything—just doing 15-minute perspective calls with 5 founders this week. Open to sharing your perspective?"

### Touch 2 (Day 4 - Nuance Follow-up)
"Hey {FirstName} — spoke with another leader yesterday who flagged that {Nuance} was their biggest roadblock. Curious if that matches your team's experience?"

### Touch 3 (Day 8 - Breakaway Close)
"Hey {FirstName} — closing our cohort this Friday. Happy to send over the synthesized findings document once complete. Wish you a great sprint!"
`;

        logSteps.push(
          {
            step: "Channel Optimization",
            timestamp: timeStr,
            detail: "Analyzed cold outreach open and reply benchmarks.",
          },
          {
            step: "Hook Crafting",
            timestamp: timeStr,
            detail: `Drafted 3-part sequence anchored on: "${project.tagline}".`,
          },
          {
            step: "Deliverable Sync",
            timestamp: timeStr,
            detail: "Injected sequence template and created outbound sprint task.",
          }
        );
      } else if (foundRoutine.actionType === "competitive_sweep") {
        headline = `Competitive Workaround & Pricing Sweep for ${startupName}`;
        summary = `Mapped incumbent alternatives, manual spreadsheet workarounds, and seat pricing anchors for ${targetAudience}. Isolated a defensible speed-to-value wedge.`;
        artifactCategory = "discovery";
        const newDeliverable = `Competitive Pricing & Wedge Matrix for ${startupName}`;
        deliverablesCreated.push(newDeliverable);
        addMilestoneDeliverable(month1Id, newDeliverable);

        const newTaskTitle = `Validate pricing anchor against top 2 incumbent workarounds with ${targetAudience}`;
        tasksAdded.push(newTaskTitle);
        addTask({
          milestoneId: month1Id,
          title: newTaskTitle,
          description: `Compare ${startupName} against manual workarounds and incumbent pricing tiers during upcoming discovery calls.`,
          status: "todo",
          priority: "high",
          category: "validation",
          dueDate: "This Week",
          estimatedHours: 1.5,
          aiCoFounderTip:
            "Price against the cost of the manual workaround (hours x hourly rate), not against software competitors.",
        });

        const competitorRows =
          orgKnowledge.competitors.length > 0
            ? orgKnowledge.competitors
                .map(
                  (c) => `| **${c.name}** | ${c.weakness} | ${c.ourAdvantage} |`
                )
                .join("\n")
            : `| **Spreadsheets / Manual Ops** | High manual effort, zero automation | Automated single-loop workflow |\n| **Legacy Incumbents** | Bloated setup & slow time-to-value | <60s onboarding for ${targetAudience} |`;

        artifactContent = `# Competitive Workaround & Pricing Sweep: ${startupName}
*Target Market: ${targetAudience} • Synthesized by ${foundAgent.displayName}*

### Alternative Landscape & Defensible Wedge
| Alternative | Primary Weakness | ${startupName} Advantage |
|---|---|---|
${competitorRows}

### Pricing Anchor Guidance
- **Anchor on time saved**: Quantify weekly hours lost to "${project.tagline}" workarounds before quoting price.
- **Pilot offer**: Start with a time-boxed paid design-partner tier rather than an open-ended free plan.
`;

        logSteps.push(
          {
            step: "Competitor Footprint Scan",
            timestamp: timeStr,
            detail: `Audited existing alternatives for ${targetAudience}.`,
          },
          {
            step: "Pricing & Friction Audit",
            timestamp: timeStr,
            detail: "Benchmarked manual workaround costs vs software seat tiers.",
          },
          {
            step: "Wedge Synthesis",
            timestamp: timeStr,
            detail: "Generated competitive matrix & added validation task.",
          }
        );
      } else if (foundRoutine.actionType === "launch_playbook") {
        headline = `Viral Waitlist & Community Launch Playbook for ${startupName}`;
        summary = `Constructed a multi-channel launch sequence across Product Hunt, founder communities, and LinkedIn tailored to ${targetAudience}.`;
        artifactCategory = "growth";
        const newDeliverable = `Multi-Channel Launch Playbook for ${startupName}`;
        deliverablesCreated.push(newDeliverable);
        addMilestoneDeliverable(month3Id, newDeliverable);

        const newTaskTitle = `Prepare launch assets and line up 15 early supporters for ${startupName} launch day`;
        tasksAdded.push(newTaskTitle);
        addTask({
          milestoneId: month3Id,
          title: newTaskTitle,
          description: `Finalize 60-second demo video, founder story post, and community outreach list targeting ${targetAudience}.`,
          status: "todo",
          priority: "high",
          category: "marketing",
          dueDate: "Next Sprint",
          estimatedHours: 2.5,
          aiCoFounderTip:
            "Lead with the concrete before/after workflow transformation rather than feature bullet lists.",
        });

        artifactContent = `# Community & Product Hunt Launch Playbook: ${startupName}
*Target Market: ${targetAudience} • Synthesized by ${foundAgent.displayName}*

### 1. Core Launch Hook
> **"${project.tagline}"** — built specifically for ${targetAudience}.

### 2. Channel Execution Sequence
- **T-7 Days (Warm Cohort)**: DM 15 discovery contacts and waitlist subscribers with early-access preview.
- **Launch Day (Product Hunt & X/LinkedIn)**: Publish founder problem-story post + 60-second unedited workflow demo.
- **T+2 Days (Conversion Follow-Up)**: Send personal onboarding invite to every signup who hit activation step 1.
`;

        logSteps.push(
          {
            step: "Channel Readiness Audit",
            timestamp: timeStr,
            detail: `Evaluated distribution channels for ${targetAudience}.`,
          },
          {
            step: "Launch Hook Sequencing",
            timestamp: timeStr,
            detail: `Anchored launch messaging on "${project.tagline}".`,
          },
          {
            step: "Playbook Deployment",
            timestamp: timeStr,
            detail:
              "Injected launch deliverable into Month 3 and scheduled prep task.",
          }
        );
      } else if (foundRoutine.actionType === "scope_reduction") {
        headline = `MVP Minimal-Loop De-risking Audit`;
        summary = `Audited planned feature backlog. Identified non-essential capabilities that would delay launch by 4 weeks. Recommended building strictly the core loop.`;
        artifactCategory = "architecture";
        const newDeliverable = `Nexus Ruthless MVP Scope Specification (14-Day Delivery Loop)`;
        deliverablesCreated.push(newDeliverable);
        addMilestoneDeliverable(month2Id, newDeliverable);

        const bonusResult = applyScopeReductionBonus(
          readinessBonusRef.current,
          appliedScopeBonusRoutineIdsRef.current,
          foundRoutine.id
        );
        readinessBonusRef.current = bonusResult.nextBonus;

        const newTaskTitle = `Strip secondary settings and defer custom team roles until after 10 paid pilots`;
        tasksAdded.push(newTaskTitle);
        addTask({
          milestoneId: month2Id,
          title: newTaskTitle,
          description: `Keep the MVP interface limited strictly to the primary outcome promise.`,
          status: "todo",
          priority: "high",
          category: "product",
          dueDate: "This Sprint",
          estimatedHours: 1.0,
          aiCoFounderTip:
            "Every feature you don't build is a feature you don't have to debug.",
        });

        if (bonusResult.applied) {
          setProject((prev) =>
            recalculateProjectMetrics(
              prev,
              tasksRef.current,
              readinessBonusRef.current
            )
          );
        }

        artifactContent = `# MVP Scope Reduction Specification: ${startupName}
*Nexus Product Architecture Audit*

### Features Stripped:
- ❌ Custom Team Permissions (Build single-user access only)
- ❌ Social Authentication Integrations (Use Magic Link only)
- ❌ Granular Dark/Light Theme Settings (Opinionated Navy design only)

### The Single Atomic Loop:
Input (${project.tagline}) ➔ Autonomous Processing ➔ Instant Executable Output.
`;

        logSteps.push(
          {
            step: "Backlog Complexity Analysis",
            timestamp: timeStr,
            detail: "Identified high-effort low-validation feature branches.",
          },
          {
            step: "Core Loop Isolation",
            timestamp: timeStr,
            detail: "Cut scope down to essential 1-person task resolution.",
          },
          {
            step: "Sprint Compression",
            timestamp: timeStr,
            detail: "Shortened launch timeline and boosted readiness score.",
          }
        );
      } else {
        headline = `Executive Sprint Triage & Focus Briefing`;
        summary = `Audited execution metrics for ${startupName}. Found ${project.metrics.tasksRemainingThisWeek} pending tasks. Prioritized immediate milestone focus.`;
        artifactCategory = "strategy";
        const newDeliverable = `Daily Strategic Triage Briefing (${timeStr})`;
        deliverablesCreated.push(newDeliverable);

        updateProject({
          currentWeeklyGoal: `Focus 100% on active milestone deliverables for ${startupName}`,
        });

        artifactContent = `# Daily Executive Triage Briefing: ${startupName}
*Generated by Alex Vanguard • ${timeStr}*

- **Active Goal**: ${project.currentWeeklyGoal}
- **Sprint Status**: Readiness Score ${project.readinessScore}/100
- **Action**: Execute remaining sprint tasks before introducing new feature ideas.
`;

        logSteps.push(
          {
            step: "Telemetry Sweep",
            timestamp: timeStr,
            detail: "Examined task statuses and current velocity.",
          },
          {
            step: "Risk Assessment",
            timestamp: timeStr,
            detail: "Cleared low-priority distractions.",
          },
          {
            step: "Weekly Target Alignment",
            timestamp: timeStr,
            detail: "Updated active weekly sprint target.",
          }
        );
      }

      // Add to Artifacts Hub
      addArtifact({
        title: headline,
        subtitle: `Generated by ${foundAgent.displayName} on standing schedule`,
        category: artifactCategory,
        authorAgentId: foundAgent.id,
        authorAgentName: foundAgent.displayName,
        authorAvatar: foundAgent.avatar,
        format: "markdown",
        content: artifactContent,
        summary,
        tags: [foundAgent.department, "Standing Routine", "Automated"],
        wordCount: artifactContent.split(/\s+/).length,
      });

      const result: RoutineExecutionResult = {
        id: createUniqueId("exec"),
        routineId,
        agentId: foundAgent.id,
        agentName: foundAgent.displayName,
        agentAvatar: foundAgent.avatar,
        executedAt: `Today at ${timeStr}`,
        headline,
        summary,
        deliverablesCreated,
        tasksAdded,
        logSteps,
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
    },
    [
      agents,
      project,
      milestones,
      orgKnowledge,
      addTask,
      addArtifact,
      addMilestoneDeliverable,
      updateProject,
    ]
  );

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

  return (
    <StartupContext.Provider
      value={{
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
        isHydrated,
        isAuthenticated,
        user,
        workspaces,
        activeWorkspaceId,
        hasLegacyLocalData,
        isImportingLocalData,
        switchWorkspace,
        importLegacyLocalData,
        dismissLegacyLocalData,
        createProjectFromOnboarding,
        toggleTaskStatus,
        addTask,
        deleteTask,
        addMilestoneDeliverable,
        updateProject,
        addBlocker,
        toggleBlockerResolved,
        deleteBlocker,
        runStandingRoutine,
        toggleAgentEnabled,
        addCustomAgent,
        addArtifact,
        deleteArtifact,
        updateAiClone,
        updateOrgKnowledge,
        updateIntegrations,
        resetToDemo,
        exportBlueprintJSON,
        exportInvestorUpdateMarkdown,
        exportGitHubIssuesCSV,
      }}
    >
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
