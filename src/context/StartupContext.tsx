"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { StartupProject, OnboardingFormValues } from "@/types/startup";
import { Milestone } from "@/types/milestone";
import { Task } from "@/types/task";
import { Agent, PendingApproval, StandingRoutine, RoutineExecutionResult, RoutineExecutionStep } from "@/types/agent";
import { Artifact } from "@/types/artifact";
import { AICloneProfile, OrgKnowledgeBase, ChannelIntegrations } from "@/types/knowledge";
import { Skill } from "@/lib/skills";
import { computeEvidenceReadiness } from "@/lib/readiness";
import type { WorkspaceSummary } from "@/lib/db/workspace-store";
import {
  initialStartupProject,
  initialMilestones,
  initialTasks,
} from "@/lib/mock-data";
import { initialAgents, initialExecutionLogs } from "@/lib/agent-data";
import { initialArtifacts } from "@/lib/mock-artifacts";
import { initialAiClone, initialOrgKnowledge, initialChannelIntegrations } from "@/lib/mock-knowledge";

const STORAGE_KEY = "ai_cofounder_data_v2";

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
  workspaces: WorkspaceSummary[];
  pendingApprovals: PendingApproval[];
  approvalGateEnabled: boolean;
  isHydrated: boolean;
  createProjectFromOnboarding: (data: OnboardingFormValues) => StartupProject;
  applyGeneratedRoadmap: (newMilestones: Milestone[], newTasks: Task[]) => void;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  createNewWorkspace: (name?: string) => Promise<void>;
  toggleTaskStatus: (taskId: string) => void;
  addTask: (newTask: Omit<Task, "id">) => void;
  deleteTask: (taskId: string) => void;
  addMilestoneDeliverable: (milestoneId: string, deliverable: string) => void;
  updateProject: (updates: Partial<StartupProject>) => void;
  runStandingRoutine: (routineId: string) => Promise<RoutineExecutionResult>;
  executeSkill: (skill: Skill, targetUrl?: string) => Promise<{
    output: string;
    mode: string;
    model: string;
    sources?: Array<{ title: string; url: string }>;
  }>;
  toggleApprovalGate: () => void;
  resolveApproval: (approvalId: string, decision: 'approved' | 'rejected') => void;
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

function calculateDynamicMetrics(
  currentProject: StartupProject,
  currentTasks: Task[],
  currentMilestones: Milestone[],
  currentArtifacts: Artifact[] = []
): {
  project: StartupProject;
  milestones: Milestone[];
} {
  const totalTasks = currentTasks.length;
  const completedTasks = currentTasks.filter((t) => t.status === "completed").length;
  const tasksRemaining = currentTasks.filter((t) => t.status !== "completed").length;

  const taskCompletionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const progressPercent = Math.round(taskCompletionRatio * 100);

  const updatedMilestones = currentMilestones.map((m) => {
    const assignedTasks = currentTasks.filter((t) => t.milestoneId === m.id);
    if (assignedTasks.length > 0) {
      const mCompleted = assignedTasks.filter((t) => t.status === "completed").length;
      const mPercent = Math.round((mCompleted / assignedTasks.length) * 100);
      const mStatus =
        mPercent === 100
          ? "completed"
          : mPercent > 0
          ? "in_progress"
          : m.status === "completed"
          ? "in_progress"
          : m.status;
      return {
        ...m,
        progressPercent: mPercent,
        status: mStatus as Milestone["status"],
      };
    }
    return m;
  });

  const evidenceReport = computeEvidenceReadiness(currentProject, currentTasks, currentArtifacts);

  const updatedProject: StartupProject = {
    ...currentProject,
    progressPercent,
    readinessScore: evidenceReport.totalScore,
    updatedAt: new Date().toISOString().split("T")[0],
    metrics: {
      ...currentProject.metrics,
      tasksRemainingThisWeek: tasksRemaining,
      mvpProgress: Math.min(100, Math.max(currentProject.metrics.mvpProgress, Math.round(progressPercent * 0.9 + 10))),
    },
  };

  return { project: updatedProject, milestones: updatedMilestones };
}

export const StartupProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [project, setProject] = useState<StartupProject>(initialStartupProject);
  const [milestones, setMilestones] = useState<Milestone[]>(initialMilestones);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [agents, setAgents] = useState<Agent[]>(initialAgents);
  const [executionLogs, setExecutionLogs] = useState<RoutineExecutionResult[]>(initialExecutionLogs);
  const [artifacts, setArtifacts] = useState<Artifact[]>(initialArtifacts);
  const [aiClone, setAiClone] = useState<AICloneProfile>(initialAiClone);
  const [orgKnowledge, setOrgKnowledge] = useState<OrgKnowledgeBase>(initialOrgKnowledge);
  const [integrations, setIntegrations] = useState<ChannelIntegrations>(initialChannelIntegrations);
  const [onboardingData, setOnboardingData] = useState<OnboardingFormValues | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [approvalGateEnabled, setApprovalGateEnabled] = useState<boolean>(true);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const applyWorkspaceSnapshot = useCallback((parsed: Record<string, unknown>) => {
    if (parsed.project && Array.isArray(parsed.milestones) && Array.isArray(parsed.tasks)) {
      setProject(parsed.project as StartupProject);
      setMilestones(parsed.milestones as Milestone[]);
      setTasks(parsed.tasks as Task[]);
      if (Array.isArray(parsed.agents) && parsed.agents.length > 0) {
        setAgents(parsed.agents as Agent[]);
      }
      if (Array.isArray(parsed.executionLogs) && parsed.executionLogs.length > 0) {
        setExecutionLogs(parsed.executionLogs as RoutineExecutionResult[]);
      }
      if (Array.isArray(parsed.artifacts) && parsed.artifacts.length > 0) {
        setArtifacts(parsed.artifacts as Artifact[]);
      }
      if (parsed.aiClone) {
        setAiClone(parsed.aiClone as AICloneProfile);
      }
      if (parsed.orgKnowledge) {
        setOrgKnowledge(parsed.orgKnowledge as OrgKnowledgeBase);
      }
      if (parsed.integrations) {
        setIntegrations(parsed.integrations as ChannelIntegrations);
      }
      if (parsed.onboardingData) {
        setOnboardingData(parsed.onboardingData as OnboardingFormValues);
      }
      if (Array.isArray(parsed.pendingApprovals)) {
        setPendingApprovals(parsed.pendingApprovals as PendingApproval[]);
      }
      if (typeof parsed.approvalGateEnabled === "boolean") {
        setApprovalGateEnabled(parsed.approvalGateEnabled);
      }
    }
  }, []);

  // 1. Initial hydration from SQLite workspace API, falling back to localStorage
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/workspace");
        if (res.ok) {
          const data = (await res.json()) as {
            workspaces?: WorkspaceSummary[];
            state?: Record<string, unknown> | null;
          };
          if (active && Array.isArray(data.workspaces)) {
            setWorkspaces(data.workspaces);
          }
          if (active && data.state) {
            applyWorkspaceSnapshot(data.state);
            setIsHydrated(true);
            return;
          }
        }
      } catch {
        // Fallback to localStorage below
      }

      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && active) {
          const parsed = JSON.parse(saved) as Record<string, unknown>;
          applyWorkspaceSnapshot(parsed);
        }
      } catch (err) {
        console.warn("Failed to load startup state from localStorage, using defaults:", err);
      } finally {
        if (active) setIsHydrated(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyWorkspaceSnapshot]);

  // 2. Persist state changes to localStorage and debounced SQLite workspace API
  useEffect(() => {
    if (!isHydrated) return;
    const payload = {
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
      pendingApprovals,
      approvalGateEnabled,
      savedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error("Failed to save startup state to localStorage:", err);
    }

    const timer = setTimeout(() => {
      fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: project.id, state: payload, setActive: true }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { workspaces?: WorkspaceSummary[] } | null) => {
          if (data && Array.isArray(data.workspaces)) {
            setWorkspaces(data.workspaces);
          }
        })
        .catch(() => {});
    }, 600);

    return () => clearTimeout(timer);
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
    pendingApprovals,
    approvalGateEnabled,
    isHydrated,
  ]);

  // Keep derived progress and metrics in sync whenever tasks, artifacts, or financials change.
  useEffect(() => {
    if (!isHydrated) return;

    setMilestones((currentMilestones) => {
      const { milestones: updatedMilestones } = calculateDynamicMetrics(
        project,
        tasks,
        currentMilestones,
        artifacts
      );
      return updatedMilestones;
    });

    setProject((currentProject) => {
      const { project: updatedProject } = calculateDynamicMetrics(
        currentProject,
        tasks,
        [],
        artifacts
      );
      return updatedProject;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tasks,
    artifacts.length,
    project.metrics.interviewsCompleted,
    project.metrics.waitlistCount,
    project.metrics.mvpProgress,
    project.financials?.monthlyRevenue,
    isHydrated,
  ]);

  // Toggle task status
  const toggleTaskStatus = useCallback((taskId: string) => {
    setTasks((prevTasks) =>
      prevTasks.map((task) => {
        if (task.id !== taskId) return task;
        const nextStatus = task.status === "completed" ? "todo" : "completed";
        return { ...task, status: nextStatus };
      })
    );
  }, []);

  // Add task
  const addTask = useCallback((newTaskData: Omit<Task, "id">) => {
    const newTask: Task = {
      ...newTaskData,
      id: `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };

    setTasks((prev) => [newTask, ...prev]);
  }, []);

  // Delete task
  const deleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
  }, []);

  // Add deliverable to milestone
  const addMilestoneDeliverable = useCallback((milestoneId: string, deliverable: string) => {
    setMilestones((prev) =>
      prev.map((m) => {
        if (m.id === milestoneId) {
          return {
            ...m,
            keyDeliverables: [...m.keyDeliverables, deliverable.trim()],
          };
        }
        return m;
      })
    );
  }, []);

  // Update project fields
  const updateProject = useCallback((updates: Partial<StartupProject>) => {
    setProject((prev) => ({
      ...prev,
      ...updates,
      updatedAt: new Date().toISOString().split("T")[0],
    }));
  }, []);

  // Artifact management
  const addArtifact = useCallback(
    (newArtifact: Omit<Artifact, "id" | "createdAt">): Artifact => {
      const created: Artifact = {
        ...newArtifact,
        id: `art-${Date.now()}`,
        createdAt: new Date().toISOString().split("T")[0],
      };
      setArtifacts((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const deleteArtifact = useCallback((artifactId: string) => {
    setArtifacts((prev) => prev.filter((a) => a.id !== artifactId));
  }, []);

  // AI-Clone & Org updates
  const updateAiClone = useCallback((updates: Partial<AICloneProfile>) => {
    setAiClone((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateOrgKnowledge = useCallback((updates: Partial<OrgKnowledgeBase>) => {
    setOrgKnowledge((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateIntegrations = useCallback((updates: Partial<ChannelIntegrations>) => {
    setIntegrations((prev) => ({ ...prev, ...updates }));
  }, []);

  // Custom agent creator
  const addCustomAgent = useCallback((newAgent: Omit<Agent, "id" | "status">): Agent => {
    const agentId = `agent-${newAgent.displayName.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${Date.now().toString().slice(-4)}`;
    const fullAgent: Agent = {
      ...newAgent,
      id: agentId,
      status: "idle",
      routines: newAgent.routines.map((r) => ({
        ...r,
        agentId,
        id: r.id || `rt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        status: "ready",
      })),
    };
    setAgents((prev) => [...prev, fullAgent]);
    return fullAgent;
  }, []);

  // Create project from Onboarding form
  const createProjectFromOnboarding = useCallback((data: OnboardingFormValues): StartupProject => {
    const startupName = data.name.trim() || "My New Startup";
    const dateNow = new Date().toISOString().split("T")[0];

    const newProject: StartupProject = {
      id: `sp-${Date.now()}`,
      name: startupName,
      tagline: data.tagline.trim() || "Transforming vision into traction",
      targetMarket: data.targetAudience.trim() || "Early market adopters & decision makers",
      stage: data.currentStage || "ideation",
      progressPercent: 12,
      readinessScore: 48,
      currentWeeklyGoal: `Complete 5 customer discovery calls to validate: "${data.tagline || 'value proposition'}"`,
      createdAt: dateNow,
      updatedAt: dateNow,
      founder: {
        name: "Founder",
        role: "Founder & Lead Builder",
        avatarUrl: "/images/founder-avatar.png",
      },
      metrics: {
        interviewsCompleted: 0,
        waitlistCount: 0,
        mvpProgress: 10,
        tasksRemainingThisWeek: 4,
      },
      blockers: [
        {
          id: `b-${Date.now()}-1`,
          title: data.biggestChallenge || "Securing target customer discovery interviews",
          severity: "high",
          suggestedAction: "Run personalized cold outreach on LinkedIn with zero-pitch question framework.",
        },
      ],
    };

    const newMilestones: Milestone[] = [
      {
        id: `m-1`,
        month: 1,
        monthName: "Month 1: Problem & Customer Validation",
        title: `Validate Problem Space for ${startupName}`,
        description: `Conduct 15 customer discovery interviews with ${data.targetAudience || "target users"} and confirm willingness-to-pay.`,
        targetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        status: "in_progress",
        progressPercent: 20,
        metricTarget: "15 customer interviews completed, 100+ qualified waitlist signups",
        keyDeliverables: [
          `Buyer persona & pain point teardown for ${data.targetAudience || "core buyers"}`,
          `Landing page with waitlist funnel testing: "${data.tagline || 'core hook'}"`,
          `Customer interview synthesis ledger addressing: ${data.biggestChallenge || "core friction"}`,
        ],
      },
      {
        id: `m-2`,
        month: 2,
        monthName: "Month 2: Interactive MVP & Closed Beta",
        title: `Deploy Functional MVP to 5 Pilot Users`,
        description: `Deliver core solution addressing: ${data.biggestChallenge || "primary operational bottleneck"}.`,
        targetDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        status: "planned",
        progressPercent: 0,
        metricTarget: "5 active beta pilot teams providing weekly usage data",
        keyDeliverables: [
          "Interactive core workflow prototype solving primary user task",
          "Usage telemetry & automated feedback capture",
          "Weekly founder-led user walkthrough sessions",
        ],
      },
      {
        id: `m-3`,
        month: 3,
        monthName: "Month 3: Commercial Validation & Public Launch",
        title: `Commercial Rollout & Target: ${data.primaryGoal90Days || "Paid Customers"}`,
        description: `Implement monetization through ${data.monetization || "subscription model"} and drive public launch.`,
        targetDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        status: "planned",
        progressPercent: 0,
        metricTarget: data.primaryGoal90Days || "Convert initial paid design partners",
        keyDeliverables: [
          "Billing infrastructure & self-serve checkout flow",
          "Public launch distribution (Product Hunt, LinkedIn, Communities)",
          "Customer retention & referral tracking system",
        ],
      },
    ];

    const newTasks: Task[] = [
      {
        id: `t-${Date.now()}-1`,
        milestoneId: "m-1",
        title: `Conduct 5 discovery calls with ${data.targetAudience || "target users"}`,
        description: `Test whether "${data.tagline || 'the core problem'}" is an urgent hair-on-fire priority.`,
        status: "in_progress",
        priority: "urgent",
        category: "validation",
        dueDate: "Today",
        estimatedHours: 2.5,
        aiCoFounderTip: "Never pitch your solution first. Ask what they currently pay in time and money to deal with it.",
      },
      {
        id: `t-${Date.now()}-2`,
        milestoneId: "m-1",
        title: `Launch waitlist landing page for ${startupName}`,
        description: `Deploy clean landing page highlighting: "${data.tagline || 'the promise'}" and measure click-through rate.`,
        status: "todo",
        priority: "high",
        category: "marketing",
        dueDate: "This Week",
        estimatedHours: 2.0,
        aiCoFounderTip: "Keep form friction minimal: require only email and one qualifying question.",
      },
      {
        id: `t-${Date.now()}-3`,
        milestoneId: "m-1",
        title: `Map competitive alternatives and current workarounds`,
        description: `Analyze how prospective users currently solve ${data.biggestChallenge || 'this challenge'}.`,
        status: "todo",
        priority: "medium",
        category: "validation",
        dueDate: "This Week",
        estimatedHours: 1.5,
        aiCoFounderTip: "Your biggest competitor is almost always Excel or doing nothing.",
      },
      {
        id: `t-${Date.now()}-4`,
        milestoneId: "m-2",
        title: `Wireframe the core single-feature prototype loop`,
        description: `Deconstruct the workflow so users reach the 'aha' moment in under 60 seconds.`,
        status: "todo",
        priority: "high",
        category: "product",
        dueDate: "Next Week",
        estimatedHours: 3.0,
        aiCoFounderTip: "Kill every tertiary feature that doesn't directly solve the primary pain point.",
      },
      {
        id: `t-${Date.now()}-5`,
        milestoneId: "m-3",
        title: `Configure checkout & terms for ${data.monetization || "subscription tier"}`,
        description: `Set up initial payment collection and draft pilot agreement terms.`,
        status: "todo",
        priority: "medium",
        category: "tech",
        dueDate: "Month 3",
        estimatedHours: 2.0,
        aiCoFounderTip: "Charging even $99 in beta is the only honest validation of product value.",
      },
    ];

    setProject(newProject);
    setMilestones(newMilestones);
    setTasks(newTasks);
    setOnboardingData(data);

    return newProject;
  }, []);

  // Toggle agent active status
  const toggleAgentEnabled = useCallback((agentId: string) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, enabled: !a.enabled } : a))
    );
  }, []);

  const applyGeneratedRoadmap = useCallback(
    (newMilestones: Milestone[], newTasks: Task[]) => {
      if (newMilestones.length > 0) {
        setMilestones(newMilestones);
      }
      if (newTasks.length > 0) {
        setTasks(newTasks);
      }
    },
    []
  );

  // Run autonomous standing routine via /api/routines/run and synthesize complete Artifact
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

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      try {
        const res = await fetch("/api/routines/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            routine: foundRoutine,
            agent: {
              id: foundAgent.id,
              displayName: foundAgent.displayName,
              role: foundAgent.role,
              systemPrompt: foundAgent.systemPrompt,
            },
            project,
            milestones,
            tasks,
            aiClone,
            orgKnowledge,
            preferredProvider: integrations.preferredLlmProvider,
          }),
        });

        if (!res.ok) {
          throw new Error(`Routine execution failed (${res.status})`);
        }

        const payload = (await res.json()) as {
          mode?: string;
          model?: string;
          sources?: Array<{ title: string; url: string }>;
          result: {
            headline: string;
            summary: string;
            artifactTitle: string;
            artifactCategory: Artifact["category"];
            artifactContent: string;
            deliverableTitle: string;
            deliverableMonths: number[];
            suggestedTasks: Array<{
              milestoneMonth: number;
              title: string;
              description: string;
              priority: Task["priority"];
              category: Task["category"];
              dueDate: string;
              estimatedHours: number;
              aiCoFounderTip: string;
            }>;
            logSteps: RoutineExecutionStep[];
          };
        };

        const data = payload.result;
        const deliverablesCreated: string[] = [];
        const tasksAdded: string[] = [];

        if (data.deliverableTitle) {
          deliverablesCreated.push(data.deliverableTitle);
          const targetMonths =
            Array.isArray(data.deliverableMonths) && data.deliverableMonths.length > 0
              ? data.deliverableMonths
              : [1];
          setMilestones((prev) =>
            prev.map((m) =>
              targetMonths.includes(m.month)
                ? { ...m, keyDeliverables: [...m.keyDeliverables, data.deliverableTitle] }
                : m
            )
          );
        }

        for (const t of data.suggestedTasks ?? []) {
          if (approvalGateEnabled) {
            setPendingApprovals((prev) => [
              {
                id: `apr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                sourceName: foundRoutine!.name,
                agentName: foundAgent!.displayName,
                agentAvatar: foundAgent!.avatar,
                kind: foundRoutine!.actionType === "scope_reduction" ? "scope_cut" : "task",
                title: t.title,
                detail: t.description,
                milestoneMonth: t.milestoneMonth || 1,
                priority: t.priority,
                category: t.category,
                createdAt: `Today at ${timeStr}`,
                status: "pending",
              },
              ...prev,
            ]);
            tasksAdded.push(`[Awaiting Approval] ${t.title}`);
          } else {
            tasksAdded.push(t.title);
            addTask({
              milestoneId: `m-${t.milestoneMonth || 1}`,
              title: t.title,
              description: t.description,
              status: "todo",
              priority: t.priority,
              category: t.category,
              dueDate: t.dueDate,
              estimatedHours: t.estimatedHours,
              aiCoFounderTip: t.aiCoFounderTip,
            });
          }
        }

        if (foundRoutine.actionType === "scope_reduction") {
          setProject((prev) => ({
            ...prev,
            readinessScore: Math.min(99, prev.readinessScore + 5),
          }));
        } else if (foundRoutine.actionType === "triage_briefing") {
          setProject((prev) => ({
            ...prev,
            updatedAt: new Date().toISOString().split("T")[0],
          }));
        }

        const sourcesFooter =
          payload.sources && payload.sources.length > 0
            ? `\n\n### Grounded Sources\n${payload.sources
                .map((s) => `- [${s.title}](${s.url})`)
                .join("\n")}`
            : "";

        const fullArtifactContent = `${data.artifactContent}${sourcesFooter}`;

        addArtifact({
          title: data.artifactTitle || data.headline,
          subtitle: `Generated by ${foundAgent.displayName} (${payload.model || "AI"})`,
          category: data.artifactCategory || "strategy",
          authorAgentId: foundAgent.id,
          authorAgentName: foundAgent.displayName,
          authorAvatar: foundAgent.avatar,
          format: "markdown",
          content: fullArtifactContent,
          summary: data.summary,
          tags: [foundAgent.department, "Standing Routine", payload.mode || "ai"],
          wordCount: fullArtifactContent.split(/\s+/).length,
        });

        const result: RoutineExecutionResult = {
          id: `exec-${Date.now()}`,
          routineId,
          agentId: foundAgent.id,
          agentName: foundAgent.displayName,
          agentAvatar: foundAgent.avatar,
          executedAt: `Today at ${timeStr}`,
          headline: data.headline,
          summary: data.summary,
          deliverablesCreated,
          tasksAdded,
          logSteps: data.logSteps ?? [],
        };

        setExecutionLogs((prev) => [result, ...prev]);

        if (integrations.telegramEnabled && integrations.telegramBotToken && integrations.telegramChatId) {
          fetch("/api/integrations/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              channel: "telegram",
              telegramBotToken: integrations.telegramBotToken,
              telegramChatId: integrations.telegramChatId,
              message: `⚡ ${foundAgent.displayName} completed "${data.headline}" for ${project.name}:\n${data.summary}`,
            }),
          }).catch(() => {});
        }

        return result;
      } finally {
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
      }
    },
    [agents, project, milestones, tasks, aiClone, orgKnowledge, integrations, approvalGateEnabled, addTask, addArtifact]
  );

  const toggleApprovalGate = useCallback(() => {
    setApprovalGateEnabled((prev) => !prev);
  }, []);

  const resolveApproval = useCallback(
    (approvalId: string, decision: "approved" | "rejected") => {
      const target = pendingApprovals.find((p) => p.id === approvalId);
      if (!target || target.status !== "pending") return;

      if (decision === "approved") {
        if (target.kind === "deliverable") {
          addMilestoneDeliverable(`m-${target.milestoneMonth || 1}`, target.title);
        } else {
          addTask({
            milestoneId: `m-${target.milestoneMonth || 1}`,
            title: target.title,
            description: target.detail,
            status: "todo",
            priority: target.priority ?? "high",
            category: target.category ?? "validation",
            dueDate: "This Sprint",
          });
        }
      }

      setPendingApprovals((prev) =>
        prev.map((item) => (item.id === approvalId ? { ...item, status: decision } : item))
      );
    },
    [pendingApprovals, addMilestoneDeliverable, addTask]
  );

  const executeSkill = useCallback(
    async (skill: Skill, targetUrl?: string) => {
      const res = await fetch("/api/skills/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skill,
          targetUrl: targetUrl?.trim() || undefined,
          project,
          milestones,
          tasks,
          aiClone,
          orgKnowledge,
          preferredProvider: integrations.preferredLlmProvider,
        }),
      });

      if (!res.ok) {
        throw new Error(`Skill execution failed (${res.status})`);
      }

      const payload = (await res.json()) as {
        mode: string;
        model: string;
        sources?: Array<{ title: string; url: string }>;
        result: {
          output: string;
          deliverableTitle: string;
          milestoneMonth: number;
          suggestedTask?: {
            title: string;
            description: string;
            priority: Task["priority"];
            category: Task["category"];
            dueDate: string;
          };
        };
      };

      const { result } = payload;
      const monthId = `m-${result.milestoneMonth || 1}`;
      if (result.deliverableTitle) {
        addMilestoneDeliverable(monthId, result.deliverableTitle);
      }

      if (result.suggestedTask) {
        if (approvalGateEnabled) {
          setPendingApprovals((prev) => [
            {
              id: `apr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              sourceName: skill.displayName,
              agentName: skill.assignedAgent,
              agentAvatar: skill.icon,
              kind: "task",
              title: result.suggestedTask!.title,
              detail: result.suggestedTask!.description,
              milestoneMonth: result.milestoneMonth || 1,
              priority: result.suggestedTask!.priority,
              category: result.suggestedTask!.category,
              createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              status: "pending",
            },
            ...prev,
          ]);
        } else {
          addTask({
            milestoneId: monthId,
            title: result.suggestedTask.title,
            description: result.suggestedTask.description,
            status: "todo",
            priority: result.suggestedTask.priority,
            category: result.suggestedTask.category,
            dueDate: result.suggestedTask.dueDate,
          });
        }
      }

      addArtifact({
        title: result.deliverableTitle || skill.displayName,
        subtitle: `Skill: ${skill.name} (${payload.model})`,
        category:
          skill.category === "research" || skill.category === "analysis"
            ? "discovery"
            : skill.category === "growth" || skill.category === "writing"
            ? "growth"
            : "strategy",
        authorAgentId: skill.id,
        authorAgentName: skill.assignedAgent,
        authorAvatar: skill.icon,
        format: skill.outputFormat,
        content: result.output,
        summary: `Executed ${skill.displayName} for ${project.name}.`,
        tags: [skill.category, skill.name, payload.mode],
        wordCount: result.output.split(/\s+/).length,
      });

      return {
        output: result.output,
        mode: payload.mode,
        model: payload.model,
        sources: payload.sources,
      };
    },
    [
      project,
      milestones,
      tasks,
      aiClone,
      orgKnowledge,
      integrations.preferredLlmProvider,
      approvalGateEnabled,
      addMilestoneDeliverable,
      addTask,
      addArtifact,
    ]
  );

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      const res = await fetch(`/api/workspace?id=${encodeURIComponent(workspaceId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        workspaces?: WorkspaceSummary[];
        state?: Record<string, unknown> | null;
      };
      if (Array.isArray(data.workspaces)) {
        setWorkspaces(data.workspaces);
      }
      if (data.state) {
        applyWorkspaceSnapshot(data.state);
      }
    },
    [applyWorkspaceSnapshot]
  );

  const createNewWorkspace = useCallback(async (name?: string) => {
    const newId = `sp-${Date.now()}`;
    const cleanName = name?.trim() || "New Venture";
    const dateNow = new Date().toISOString().split("T")[0];
    const freshProject: StartupProject = {
      ...initialStartupProject,
      id: newId,
      name: cleanName,
      tagline: "Validating core customer pain and willingness-to-pay",
      stage: "ideation",
      progressPercent: 10,
      readinessScore: 35,
      createdAt: dateNow,
      updatedAt: dateNow,
      metrics: {
        interviewsCompleted: 0,
        waitlistCount: 0,
        mvpProgress: 10,
        tasksRemainingThisWeek: initialTasks.length,
      },
    };
    setProject(freshProject);
    setMilestones(initialMilestones);
    setTasks(initialTasks);
    setPendingApprovals([]);
    setExecutionLogs(initialExecutionLogs);
  }, []);

  // Reset to Demo Data
  const resetToDemo = useCallback(() => {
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

      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(blueprint, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `${project.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-90day-blueprint.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error("Failed to export blueprint:", err);
      alert("Failed to export blueprint. Please try again.");
    }
  }, [project, aiClone, orgKnowledge, milestones, tasks, agents, artifacts, executionLogs]);

  // Export Investor Update Markdown
  const exportInvestorUpdateMarkdown = useCallback(() => {
    try {
      const completedTasks = tasks.filter((t) => t.status === "completed");
      const activeMilestone = milestones.find((m) => m.status === "in_progress") || milestones[0];

      const content = `# Monthly Founder Update: ${project.name}
**Date**: ${new Date().toLocaleDateString("en-US", { month: "long", year: "numeric", day: "numeric" })}  
**Founder**: ${project.founder.name} (${project.founder.role})  
**Phase**: Month ${activeMilestone?.month || 1} • Readiness Score ${project.readinessScore}/100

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
${activeMilestone?.keyDeliverables.map((d) => `  - [${activeMilestone.status === "completed" ? "x" : " "}] ${d}`).join("\n") || "  - Active validation sprint"}

---

## 🛑 4. Current Blockers & Asks
${project.blockers.map((b) => `- **${b.severity.toUpperCase()}**: ${b.title}\n  *Action*: ${b.suggestedAction}`).join("\n\n") || "- None currently."}

---
*Synthesized autonomously by AI Co-Founder Platform*
`;

      const dataStr = "data:text/markdown;charset=utf-8," + encodeURIComponent(content);
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `${project.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-investor-update.md`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error("Failed to export investor update:", err);
    }
  }, [project, milestones, tasks]);

  // Export GitHub Issues CSV
  const exportGitHubIssuesCSV = useCallback(() => {
    try {
      const headers = ["Title", "Description", "Priority", "Category", "Status", "Milestone"];
      const rows = tasks.map((t) => [
        `"${t.title.replace(/"/g, '""')}"`,
        `"${(t.description || "").replace(/"/g, '""')}"`,
        t.priority,
        t.category,
        t.status,
        t.milestoneId || "",
      ]);

      const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
      const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csvContent);
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `${project.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-github-issues.csv`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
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
        workspaces,
        pendingApprovals,
        approvalGateEnabled,
        isHydrated,
        createProjectFromOnboarding,
        applyGeneratedRoadmap,
        switchWorkspace,
        createNewWorkspace,
        toggleTaskStatus,
        addTask,
        deleteTask,
        addMilestoneDeliverable,
        updateProject,
        runStandingRoutine,
        executeSkill,
        toggleApprovalGate,
        resolveApproval,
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

export function useStartup(): StartupContextType {
  const context = useContext(StartupContext);
  if (!context) {
    throw new Error("useStartup must be used within a StartupProvider");
  }
  return context;
}
