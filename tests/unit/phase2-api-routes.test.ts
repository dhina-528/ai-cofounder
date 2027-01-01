// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { SerializedWorkspaceState } from "@/lib/workspace-serializer";

const {
  mockGetSessionUser,
  mockRequireWorkspaceAccess,
  mockCheckRateLimit,
  mockLoadSerializedWorkspace,
  mockSyncWorkspaceProgress,
  mockSerializeWorkspaceState,
  mockExecuteAgentRoutine,
  mockExecuteSkill,
  mockGenerateStartupIntelligence,
  mockStreamTextWithFailover,
  mockHasAnyLlmKey,
  mockDispatchTelegramMessage,
  mockDispatchDiscordMessage,
  mockDecryptSecret,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetSessionUser: vi.fn(),
  mockRequireWorkspaceAccess: vi.fn(),
  mockCheckRateLimit: vi.fn(),
  mockLoadSerializedWorkspace: vi.fn(),
  mockSyncWorkspaceProgress: vi.fn(),
  mockSerializeWorkspaceState: vi.fn(),
  mockExecuteAgentRoutine: vi.fn(),
  mockExecuteSkill: vi.fn(),
  mockGenerateStartupIntelligence: vi.fn(),
  mockStreamTextWithFailover: vi.fn(),
  mockHasAnyLlmKey: vi.fn(),
  mockDispatchTelegramMessage: vi.fn(),
  mockDispatchDiscordMessage: vi.fn(),
  mockDecryptSecret: vi.fn(),
  mockPrisma: {
    workspace: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    agent: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    artifact: {
      create: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    milestone: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    executionLog: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    pendingAction: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    channelIntegration: {
      findUnique: vi.fn(),
    },
    chatThread: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    chatMessageRecord: {
      createMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: (...args: unknown[]) => mockGetSessionUser(...args),
  requireWorkspaceAccess: (...args: unknown[]) => mockRequireWorkspaceAccess(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/workspace-serializer", () => ({
  loadSerializedWorkspace: (...args: unknown[]) =>
    mockLoadSerializedWorkspace(...args),
  syncWorkspaceProgress: (...args: unknown[]) =>
    mockSyncWorkspaceProgress(...args),
  serializeWorkspaceState: (...args: unknown[]) =>
    mockSerializeWorkspaceState(...args),
}));

vi.mock("@/lib/ai/agent-runner", () => ({
  executeAgentRoutine: (...args: unknown[]) => mockExecuteAgentRoutine(...args),
  executeSkill: (...args: unknown[]) => mockExecuteSkill(...args),
  generateStartupIntelligence: (...args: unknown[]) =>
    mockGenerateStartupIntelligence(...args),
}));

vi.mock("@/lib/ai/providers", () => ({
  hasAnyLlmKey: (...args: unknown[]) => mockHasAnyLlmKey(...args),
  streamTextWithFailover: (...args: unknown[]) =>
    mockStreamTextWithFailover(...args),
  normalizeProviderName: (p?: string | null) => {
    if (!p) return null;
    const lower = p.toLowerCase();
    if (lower === "gemini" || lower === "google") return "google";
    if (lower === "openai" || lower === "anthropic") return lower;
    return null;
  },
  recordUsage: async () => undefined,
}));

vi.mock("@/lib/channels/dispatcher", async () => {
  const actual = await vi.importActual<typeof import("@/lib/channels/dispatcher")>(
    "@/lib/channels/dispatcher"
  );
  return {
    ...actual,
    dispatchTelegramMessage: (...args: unknown[]) =>
      mockDispatchTelegramMessage(...args),
    dispatchDiscordMessage: (...args: unknown[]) =>
      mockDispatchDiscordMessage(...args),
  };
});

vi.mock("@/lib/crypto", () => ({
  decryptSecret: (...args: unknown[]) => mockDecryptSecret(...args),
  safeDecryptSecret: (...args: unknown[]) => mockDecryptSecret(...args),
}));

import { POST as postCronRoutines } from "@/app/api/cron/routines/route";
import { POST as postAgentRun } from "@/app/api/workspaces/[workspaceId]/agents/[agentId]/run/route";
import { POST as postSkillRun } from "@/app/api/workspaces/[workspaceId]/skills/[skillId]/run/route";
import { POST as postIntelligence } from "@/app/api/workspaces/[workspaceId]/intelligence/route";
import { POST as postPlannerReschedule } from "@/app/api/workspaces/[workspaceId]/planner/reschedule/route";
import { GET as getPendingActions } from "@/app/api/workspaces/[workspaceId]/pending-actions/route";
import { PATCH as patchPendingAction } from "@/app/api/workspaces/[workspaceId]/pending-actions/[actionId]/route";
import { POST as postIntegrationTest } from "@/app/api/workspaces/[workspaceId]/integrations/test/route";
import { PATCH as patchTask } from "@/app/api/workspaces/[workspaceId]/tasks/[taskId]/route";
import { POST as postChat } from "@/app/api/chat/route";

function makeBaseState(overrides?: Partial<SerializedWorkspaceState>): SerializedWorkspaceState {
  return {
    project: {
      id: "ws-1",
      name: "Acme AI",
      tagline: "Automate compliance ops",
      targetMarket: "FinTech CTOs",
      stage: "validation",
      progressPercent: 40,
      readinessScore: 60,
      currentWeeklyGoal: "Book 5 calls",
      createdAt: "2026-10-01",
      updatedAt: "2026-10-15",
      founder: { name: "Alex", role: "Founder" },
      metrics: {
        interviewsCompleted: 4,
        waitlistCount: 45,
        mvpProgress: 45,
        tasksRemainingThisWeek: 2,
      },
      blockers: [
        {
          id: "blk-1",
          title: "Missing SOC2 readiness checklist",
          severity: "high",
          suggestedAction: "Send security questionnaire",
          resolved: false,
        },
      ],
    },
    milestones: [
      {
        id: "m-1",
        month: 1,
        monthName: "Month 1",
        title: "Customer Validation",
        description: "Validate problem",
        targetDate: "2026-10-30",
        status: "in_progress",
        progressPercent: 40,
        keyDeliverables: [],
      },
    ],
    tasks: [
      {
        id: "task-1",
        milestoneId: "m-1",
        title: "Interview FinTech CTO",
        status: "todo",
        priority: "high",
        category: "validation",
        dueDate: "Today",
        dependsOnTaskIds: [],
      },
    ],
    agents: [
      {
        id: "vanguard-strategy",
        displayName: "Alex Vanguard",
        role: "Chief of Staff",
        department: "strategy",
        avatar: "⚡",
        color: "#8b5cf6",
        model: "Claude 3.7 Sonnet",
        enabled: true,
        schedule: "Daily at 08:30 AM",
        status: "idle",
        skills: ["Sprint Blocker Triage"],
        systemPrompt: "Enforce discipline",
        routines: [
          {
            id: "routine-triage",
            agentId: "vanguard-strategy",
            name: "Morning Triage",
            description: "Prioritize tasks",
            schedule: "Daily at 08:30 AM",
            status: "ready",
            actionType: "triage_briefing",
          },
        ],
      },
      {
        id: "nexus-product",
        displayName: "Nexus",
        role: "Technical Architect",
        department: "product",
        avatar: "🛠️",
        color: "#10b981",
        model: "Claude 3.7 Sonnet",
        enabled: true,
        schedule: "Weekly",
        status: "idle",
        skills: ["Scope Cut"],
        systemPrompt: "Cut scope",
        routines: [
          {
            id: "routine-scope-reduction",
            agentId: "nexus-product",
            name: "Scope Audit",
            description: "Cut MVP scope",
            schedule: "On-Demand",
            status: "ready",
            actionType: "scope_reduction",
          },
        ],
      },
    ],
    executionLogs: [],
    artifacts: [],
    aiClone: {
      founderName: "Alex",
      founderRole: "Founder",
      decisionPrinciples: ["Charge early"],
      vetoRules: ["No custom SSO"],
      communicationTone: "concise",
      pastMistakes: [],
    },
    orgKnowledge: {
      companyIdentity: "Acme AI",
      brandVoice: "Direct",
      valueProposition: "Save 10h/week",
      targetICP: "FinTech CTOs",
      elevatorPitch: "Compliance autopilot",
      competitors: [],
      pricingTiers: [],
    },
    integrations: {
      telegramBotToken: "",
      telegramChatId: "",
      telegramEnabled: false,
      discordWebhookUrl: "",
      discordEnabled: false,
      preferredLlmProvider: "gemini",
      hasTelegramBotToken: false,
      hasDiscordWebhookUrl: false,
    },
    onboardingData: null,
    pendingActions: [],
    ...overrides,
  };
}

describe("Phase 2 API routes", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.CRON_SECRET;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    mockRequireWorkspaceAccess.mockResolvedValue({
      ok: true,
      user: { id: "user-1", email: "founder@acme.ai", name: "Alex" },
      role: "EDITOR",
    });
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 19,
      resetAt: new Date(Date.now() + 60_000),
    });
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma)
    );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("POST /api/cron/routines", () => {
    it("returns 503 when CRON_SECRET is not configured", async () => {
      const res = await postCronRoutines(
        new Request("http://localhost/api/cron/routines", { method: "POST" })
      );
      expect(res.status).toBe(503);
    });

    it("returns 401 when Bearer token is missing or mismatches", async () => {
      process.env.CRON_SECRET = "super-secret-cron-token";

      const noAuth = await postCronRoutines(
        new Request("http://localhost/api/cron/routines", { method: "POST" })
      );
      expect(noAuth.status).toBe(401);

      const badAuth = await postCronRoutines(
        new Request("http://localhost/api/cron/routines", {
          method: "POST",
          headers: { Authorization: "Bearer wrong-token" },
        })
      );
      expect(badAuth.status).toBe(401);
    });

    it("executes due non-On-Demand routines, queues PendingAction, and sets nextRun +24h", async () => {
      process.env.CRON_SECRET = "super-secret-cron-token";

      const state = makeBaseState({
        integrations: {
          telegramBotToken: "",
          telegramChatId: "12345",
          telegramEnabled: true,
          discordWebhookUrl: "",
          discordEnabled: false,
          preferredLlmProvider: "gemini",
          hasTelegramBotToken: true,
          hasDiscordWebhookUrl: false,
        },
      });

      mockPrisma.agent.findMany.mockResolvedValue([
        {
          id: "agent-db-1",
          workspaceId: "ws-1",
          slug: "vanguard-strategy",
          enabled: true,
          routines: [
            {
              id: "routine-triage",
              agentId: "vanguard-strategy",
              name: "Morning Triage",
              schedule: "Daily at 08:30 AM",
              status: "ready",
              actionType: "triage_briefing",
            },
          ],
        },
        {
          id: "agent-db-2",
          workspaceId: "ws-1",
          slug: "nexus-product",
          enabled: true,
          routines: [
            {
              id: "routine-scope-reduction",
              agentId: "nexus-product",
              name: "Scope Audit",
              schedule: "On-Demand",
              status: "ready",
              actionType: "scope_reduction",
            },
          ],
        },
      ]);
      mockLoadSerializedWorkspace.mockResolvedValue(state);
      mockExecuteAgentRoutine.mockResolvedValue({
        mode: "fallback",
        provider: "local_heuristic",
        headline: "Morning Triage Ready",
        summary: "Audited tasks.",
        artifact: {
          title: "Daily Briefing",
          category: "strategy",
          authorAgentId: "vanguard-strategy",
          authorAgentName: "Alex Vanguard",
          authorAvatar: "⚡",
          format: "markdown",
          content: "# Briefing",
          summary: "Summary",
          tags: ["Triage"],
          wordCount: 2,
          isPinned: true,
        },
        deliverable: { milestoneMonth: 1, deliverable: "Daily Briefing" },
        tasks: [
          {
            milestoneId: "m-1",
            title: "Unblock SOC2",
            description: "Send checklist",
            priority: "urgent",
            category: "validation",
            dueDate: "Today",
            estimatedHours: 1,
            aiCoFounderTip: "Act fast",
          },
        ],
        logSteps: [{ step: "Scan", timestamp: "08:30:00", detail: "Scanned" }],
        weeklyGoal: "Clear SOC2 blocker",
        outboundSummary: {
          title: "Send Daily Triage Digest",
          description: "Approve to dispatch",
          channelPayload: { channelMessage: "[Acme AI] Daily Triage" },
        },
      });
      mockPrisma.artifact.create.mockResolvedValue({ id: "art-1" });
      mockPrisma.task.create.mockResolvedValue({ id: "t-new", title: "Unblock SOC2" });
      mockPrisma.milestone.findFirst.mockResolvedValue({
        id: "m-1",
        keyDeliverables: [],
      });
      mockPrisma.executionLog.create.mockResolvedValue({ id: "log-1" });
      mockPrisma.pendingAction.create.mockResolvedValue({ id: "pa-1" });
      mockSyncWorkspaceProgress.mockResolvedValue({});

      const beforeMs = Date.now();
      const res = await postCronRoutines(
        new Request("http://localhost/api/cron/routines", {
          method: "POST",
          headers: { Authorization: "Bearer super-secret-cron-token" },
        })
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.processedCount).toBe(1);
      expect(body.results[0]).toMatchObject({
        workspaceId: "ws-1",
        agentId: "vanguard-strategy",
        routineId: "routine-triage",
        executionLogId: "log-1",
        artifactId: "art-1",
        pendingActionId: "pa-1",
      });

      const nextRunMs = Date.parse(body.results[0].nextRun);
      expect(nextRunMs).toBeGreaterThanOrEqual(beforeMs + 23.9 * 60 * 60 * 1000);
      expect(mockPrisma.pendingAction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "pending",
            actionType: "channel_dispatch",
          }),
        })
      );
      expect(mockPrisma.agent.update).toHaveBeenCalledTimes(1);
    });
  });

  describe("POST /api/workspaces/[workspaceId]/agents/[agentId]/run", () => {
    it("returns 409 when agent is paused (enabled=false)", async () => {
      const state = makeBaseState();
      state.agents[0].enabled = false;
      mockLoadSerializedWorkspace.mockResolvedValue(state);
      mockPrisma.agent.findFirst.mockResolvedValue({
        id: "agent-db-1",
        slug: "vanguard-strategy",
        enabled: false,
        routines: state.agents[0].routines,
      });

      const res = await postAgentRun(
        new Request("http://localhost/api/workspaces/ws-1/agents/vanguard-strategy/run", {
          method: "POST",
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", agentId: "vanguard-strategy" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.error).toBe("Agent is paused.");
      expect(mockExecuteAgentRoutine).not.toHaveBeenCalled();
    });

    it("caps readinessBonus at +10 max on scope_reduction and queues PendingAction when channels enabled", async () => {
      const state = makeBaseState({
        integrations: {
          telegramBotToken: "",
          telegramChatId: "",
          telegramEnabled: false,
          discordWebhookUrl: "",
          discordEnabled: true,
          preferredLlmProvider: "gemini",
          hasTelegramBotToken: false,
          hasDiscordWebhookUrl: true,
        },
      });
      mockLoadSerializedWorkspace.mockResolvedValue(state);
      mockPrisma.agent.findFirst.mockResolvedValue({
        id: "agent-db-2",
        slug: "nexus-product",
        enabled: true,
        routines: state.agents[1].routines,
      });
      mockExecuteAgentRoutine.mockResolvedValue({
        mode: "fallback",
        provider: "local_heuristic",
        headline: "Scope Reduced",
        summary: "Cut features.",
        artifact: {
          title: "Scope Spec",
          category: "architecture",
          authorAgentId: "nexus-product",
          authorAgentName: "Nexus",
          authorAvatar: "🛠️",
          format: "markdown",
          content: "# Scope",
          summary: "Spec",
          tags: ["MVP"],
          wordCount: 2,
          isPinned: true,
        },
        deliverable: { milestoneMonth: 1, deliverable: "MVP Scope Spec" },
        tasks: [],
        logSteps: [{ step: "Audit", timestamp: "09:00:00", detail: "Cut scope" }],
        applyScopeReductionBonus: true,
        outboundSummary: {
          title: "Scope Cut Digest",
          description: "Approve to post",
          channelPayload: { channelMessage: "Scope cut complete" },
        },
      });
      mockPrisma.artifact.create.mockResolvedValue({ id: "art-scope" });
      mockPrisma.milestone.findFirst.mockResolvedValue({ id: "m-1", keyDeliverables: [] });
      mockPrisma.workspace.findUnique.mockResolvedValue({ readinessBonus: 8 });
      mockPrisma.executionLog.findFirst.mockResolvedValue(null);
      mockPrisma.executionLog.create.mockResolvedValue({ id: "log-scope" });
      mockPrisma.pendingAction.create.mockResolvedValue({ id: "pa-scope" });

      const nextState = makeBaseState({
        executionLogs: [
          {
            id: "log-scope",
            routineId: "routine-scope-reduction",
            agentId: "nexus-product",
            agentName: "Nexus",
            agentAvatar: "🛠️",
            executedAt: "2026-10-15T12:00:00.000Z",
            headline: "Scope Reduced",
            summary: "Cut features.",
            deliverablesCreated: ["MVP Scope Spec"],
            tasksAdded: [],
            logSteps: [],
          },
        ],
        artifacts: [
          {
            id: "art-scope",
            title: "Scope Spec",
            category: "architecture",
            authorAgentId: "nexus-product",
            authorAgentName: "Nexus",
            authorAvatar: "🛠️",
            format: "markdown",
            content: "# Scope",
            summary: "Spec",
            tags: ["MVP"],
            createdAt: "2026-10-15",
            isPinned: true,
          },
        ],
        pendingActions: [
          {
            id: "pa-scope",
            workspaceId: "ws-1",
            agentId: "nexus-product",
            actionType: "channel_dispatch",
            title: "Scope Cut Digest",
            description: "Approve to post",
            payload: { channelMessage: "Scope cut complete" },
            status: "pending",
            requestedAt: "2026-10-15T12:00:00.000Z",
          },
        ],
      });
      mockSyncWorkspaceProgress.mockResolvedValue({});
      mockSerializeWorkspaceState.mockReturnValue(nextState);

      const res = await postAgentRun(
        new Request("http://localhost/api/workspaces/ws-1/agents/nexus-product/run", {
          method: "POST",
          body: JSON.stringify({ routineId: "routine-scope-reduction" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", agentId: "nexus-product" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(mockPrisma.workspace.update).toHaveBeenCalledWith({
        where: { id: "ws-1" },
        data: { readinessBonus: 10 },
      });
      expect(body.pendingAction?.id).toBe("pa-scope");
      expect(body.executionLog?.id).toBe("log-scope");
      expect(body.artifact?.id).toBe("art-scope");
    });
  });

  describe("Skills, Intelligence & Adaptive Planner routes", () => {
    it("runs skill and returns 404 for unknown skillId", async () => {
      const notFound = await postSkillRun(
        new Request("http://localhost/api/workspaces/ws-1/skills/nonexistent/run", {
          method: "POST",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", skillId: "nonexistent" }) }
      );
      expect(notFound.status).toBe(404);

      const state = makeBaseState();
      mockLoadSerializedWorkspace.mockResolvedValue(state);
      mockExecuteSkill.mockResolvedValue({
        mode: "fallback",
        provider: "local_heuristic",
        artifact: {
          title: "SEO Audit",
          category: "discovery",
          authorAgentId: "scout-validation",
          authorAgentName: "Scout",
          authorAvatar: "📊",
          format: "json",
          content: "{}",
          summary: "Audit",
          tags: ["seo-audit"],
        },
        executionLog: {
          routineId: "skill:seo-audit",
          agentId: "scout-validation",
          agentName: "Scout",
          agentAvatar: "📊",
          headline: "Executed SEO Audit",
          summary: "Done",
          deliverablesCreated: ["SEO Audit output"],
          tasksAdded: ["Review SEO"],
          logSteps: [],
        },
        deliverable: null,
        task: null,
      });
      mockPrisma.artifact.create.mockResolvedValue({ id: "art-skill" });
      mockPrisma.executionLog.create.mockResolvedValue({ id: "log-skill" });
      mockSyncWorkspaceProgress.mockResolvedValue({});
      mockSerializeWorkspaceState.mockReturnValue(
        makeBaseState({
          artifacts: [
            {
              id: "art-skill",
              title: "SEO Audit",
              category: "discovery",
              authorAgentId: "scout-validation",
              authorAgentName: "Scout",
              authorAvatar: "📊",
              format: "json",
              content: "{}",
              summary: "Audit",
              tags: ["seo-audit"],
              createdAt: "2026-10-15",
            },
          ],
          executionLogs: [
            {
              id: "log-skill",
              routineId: "skill:seo-audit",
              agentId: "scout-validation",
              agentName: "Scout",
              agentAvatar: "📊",
              executedAt: "2026-10-15T12:00:00.000Z",
              headline: "Executed SEO Audit",
              summary: "Done",
              deliverablesCreated: [],
              tasksAdded: [],
              logSteps: [],
            },
          ],
        })
      );

      const okRes = await postSkillRun(
        new Request("http://localhost/api/workspaces/ws-1/skills/seo-audit/run", {
          method: "POST",
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", skillId: "seo-audit" }) }
      );
      const okBody = await okRes.json();

      expect(okRes.status).toBe(200);
      expect(okBody.mode).toBe("fallback");
      expect(okBody.artifact.id).toBe("art-skill");
      expect(okBody.executionLog.id).toBe("log-skill");
    });

    it("generates intelligence report for EDITOR+", async () => {
      mockLoadSerializedWorkspace.mockResolvedValue(makeBaseState());
      mockGenerateStartupIntelligence.mockResolvedValue({
        swot: {
          strengths: ["s1", "s2"],
          weaknesses: ["w1", "w2"],
          opportunities: ["o1", "o2"],
          threats: ["t1", "t2"],
        },
        marketPositioning: "Fastest compliance pilot",
        pricingStrategy: "$199/mo design partner",
        riskOpportunityMatrix: [],
        generatedAt: "2026-10-15T12:00:00.000Z",
        mode: "fallback",
        provider: "local_heuristic",
      });

      const res = await postIntelligence(
        new Request("http://localhost/api/workspaces/ws-1/intelligence", {
          method: "POST",
          body: JSON.stringify({ focusArea: "Pricing" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(mockRequireWorkspaceAccess).toHaveBeenCalledWith("ws-1", "EDITOR");
      expect(body.report.marketPositioning).toBe("Fastest compliance pilot");
    });

    it("reschedules delayed milestones and persists status & targetDate", async () => {
      const state = makeBaseState();
      const updatedState = makeBaseState();
      updatedState.milestones[0] = {
        ...updatedState.milestones[0],
        status: "delayed",
        targetDate: "2026-11-13",
      };

      mockLoadSerializedWorkspace
        .mockResolvedValueOnce(state)
        .mockResolvedValueOnce(updatedState);

      const res = await postPlannerReschedule(
        new Request("http://localhost/api/workspaces/ws-1/planner/reschedule", {
          method: "POST",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.delayedCount).toBe(1);
      expect(body.adjustmentsSummary).toContain("delayed");
      expect(mockPrisma.milestone.update).toHaveBeenCalledWith({
        where: { id: "m-1" },
        data: { status: "delayed", targetDate: "2026-11-13" },
      });
    });
  });

  describe("HITL PendingActions & Channel Dispatch", () => {
    it("lists pending actions via GET", async () => {
      const now = new Date("2026-10-15T12:00:00.000Z");
      mockPrisma.pendingAction.findMany.mockResolvedValue([
        {
          id: "pa-1",
          workspaceId: "ws-1",
          agentId: "pulse-growth",
          actionType: "channel_dispatch",
          title: "Send outbound digest",
          description: "Approve to send",
          payload: { channelMessage: "Hello ICP" },
          status: "pending",
          requestedAt: now,
          resolvedAt: null,
        },
      ]);

      const res = await getPendingActions(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions"),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.pendingActions).toHaveLength(1);
      expect(body.pendingActions[0].id).toBe("pa-1");
    });

    it("rejects PendingAction without dispatching external channels", async () => {
      const now = new Date("2026-10-15T12:00:00.000Z");
      mockPrisma.pendingAction.findFirst.mockResolvedValue({
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "channel_dispatch",
        title: "Send outbound digest",
        description: "Approve to send",
        payload: { channelMessage: "Hello ICP" },
        status: "pending",
        requestedAt: now,
      });
      mockPrisma.pendingAction.update.mockResolvedValue({
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "channel_dispatch",
        title: "Send outbound digest",
        description: "Approve to send",
        payload: { channelMessage: "Hello ICP" },
        status: "rejected",
        requestedAt: now,
        resolvedAt: now,
      });

      const res = await patchPendingAction(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions/pa-1", {
          method: "PATCH",
          body: JSON.stringify({ decision: "reject" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", actionId: "pa-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.pendingAction.status).toBe("rejected");
      expect(body.dispatchResults).toEqual({});
      expect(mockDispatchTelegramMessage).not.toHaveBeenCalled();
      expect(mockDispatchDiscordMessage).not.toHaveBeenCalled();
    });

    it("approves PendingAction, decrypts credentials, and dispatches Telegram & Discord", async () => {
      const now = new Date("2026-10-15T12:00:00.000Z");
      mockPrisma.pendingAction.findFirst.mockResolvedValue({
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "channel_dispatch",
        title: "Send outbound digest",
        description: "Approve to send",
        payload: { channelMessage: "Hello ICP" },
        status: "pending",
        requestedAt: now,
      });
      mockPrisma.pendingAction.update.mockResolvedValue({
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "channel_dispatch",
        title: "Send outbound digest",
        description: "Approve to send",
        payload: { channelMessage: "Hello ICP" },
        status: "approved",
        requestedAt: now,
        resolvedAt: now,
      });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue({
        telegramEnabled: true,
        telegramBotTokenEncrypted: "enc:v1:tg",
        telegramChatId: "-100999",
        discordEnabled: true,
        discordWebhookUrlEncrypted: "enc:v1:dc",
      });
      mockDecryptSecret
        .mockReturnValueOnce("123456:TG_TOKEN")
        .mockReturnValueOnce("https://discord.com/api/webhooks/111/secret");
      mockDispatchTelegramMessage.mockResolvedValue({ ok: true, status: 200 });
      mockDispatchDiscordMessage.mockResolvedValue({ ok: true, status: 204 });

      const res = await patchPendingAction(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions/pa-1", {
          method: "PATCH",
          body: JSON.stringify({ decision: "approve" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", actionId: "pa-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.pendingAction.status).toBe("approved");
      expect(body.dispatchResults).toEqual({
        telegram: { ok: true, status: 200 },
        discord: { ok: true, status: 204 },
      });
      expect(mockDispatchTelegramMessage).toHaveBeenCalledWith(
        "123456:TG_TOKEN",
        "-100999",
        "Hello ICP"
      );
      expect(mockDispatchDiscordMessage).toHaveBeenCalledWith(
        "https://discord.com/api/webhooks/111/secret",
        "Hello ICP"
      );
    });
  });

  describe("POST /api/workspaces/[workspaceId]/integrations/test", () => {
    it("rejects invalid Discord webhook URLs with 400", async () => {
      const res = await postIntegrationTest(
        new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
          method: "POST",
          body: JSON.stringify({
            channel: "discord",
            discordWebhookUrl: "https://169.254.169.254/api/webhooks/1/2",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(res.status).toBe(400);
      expect(mockDispatchDiscordMessage).not.toHaveBeenCalled();
    });

    it("returns 400 when channel is not configured and 502 on upstream failure", async () => {
      mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);

      const unconfigured = await postIntegrationTest(
        new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
          method: "POST",
          body: JSON.stringify({ channel: "telegram" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(unconfigured.status).toBe(400);

      mockPrisma.channelIntegration.findUnique.mockResolvedValue({
        telegramBotTokenEncrypted: "enc:v1:tg",
        telegramChatId: "-100123",
      });
      mockDecryptSecret.mockReturnValue("123456:TG_TOKEN_1234567890_ABCDEF");
      mockDispatchTelegramMessage.mockResolvedValue({
        ok: false,
        status: 401,
        error: "Telegram API returned 401",
      });

      const upstreamFail = await postIntegrationTest(
        new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
          method: "POST",
          body: JSON.stringify({ channel: "telegram" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(upstreamFail.status).toBe(502);
    });

    it("returns 200 { ok: true } when stored encrypted Discord webhook succeeds", async () => {
      mockPrisma.channelIntegration.findUnique.mockResolvedValue({
        discordWebhookUrlEncrypted: "enc:v1:dc",
      });
      mockDecryptSecret.mockReturnValue(
        "https://discord.com/api/webhooks/111/abc_123"
      );
      mockDispatchDiscordMessage.mockResolvedValue({ ok: true, status: 204 });

      const res = await postIntegrationTest(
        new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
          method: "POST",
          body: JSON.stringify({ channel: "discord" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ ok: true });
    });
  });

  describe("PATCH /api/workspaces/[workspaceId]/tasks/[taskId]", () => {
    it("returns 400 when dependsOnTaskIds creates a cycle", async () => {
      mockPrisma.task.findMany.mockResolvedValue([
        { id: "t-1", title: "Task 1", status: "todo", dependsOnTaskIds: ["t-2"] },
        { id: "t-2", title: "Task 2", status: "todo", dependsOnTaskIds: [] },
      ]);

      const res = await patchTask(
        new Request("http://localhost/api/workspaces/ws-1/tasks/t-2", {
          method: "PATCH",
          body: JSON.stringify({ dependsOnTaskIds: ["t-1"] }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", taskId: "t-2" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(400);
      expect(body.error).toContain("Circular");
      expect(mockPrisma.task.update).not.toHaveBeenCalled();
    });

    it("returns 409 { error, blockingTasks } when completing a blocked task", async () => {
      mockPrisma.task.findMany.mockResolvedValue([
        { id: "t-1", title: "Prereq task", status: "in_progress", dependsOnTaskIds: [] },
        { id: "t-2", title: "Blocked task", status: "todo", dependsOnTaskIds: ["t-1"] },
      ]);

      const res = await patchTask(
        new Request("http://localhost/api/workspaces/ws-1/tasks/t-2", {
          method: "PATCH",
          body: JSON.stringify({ status: "completed" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", taskId: "t-2" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.blockingTasks).toEqual([
        { id: "t-1", title: "Prereq task", status: "in_progress" },
      ]);
      expect(mockPrisma.task.update).not.toHaveBeenCalled();
    });

    it("allows completing task when all dependencies are completed", async () => {
      mockPrisma.task.findMany.mockResolvedValue([
        { id: "t-1", title: "Prereq task", status: "completed", dependsOnTaskIds: [] },
        { id: "t-2", title: "Ready task", status: "todo", dependsOnTaskIds: ["t-1"] },
      ]);
      const updatedState = makeBaseState({
        tasks: [
          {
            id: "t-2",
            title: "Ready task",
            status: "completed",
            priority: "medium",
            category: "product",
            dueDate: "Today",
            dependsOnTaskIds: ["t-1"],
          },
        ],
      });
      mockSyncWorkspaceProgress.mockResolvedValue({});
      mockSerializeWorkspaceState.mockReturnValue(updatedState);

      const res = await patchTask(
        new Request("http://localhost/api/workspaces/ws-1/tasks/t-2", {
          method: "PATCH",
          body: JSON.stringify({ status: "completed" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", taskId: "t-2" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.task.status).toBe("completed");
    });
  });

  describe("POST /api/chat streaming support", () => {
    it("streams text and persists messages on finish when stream: true and live key exists", async () => {
      mockGetSessionUser.mockResolvedValue({
        id: "user-1",
        email: "founder@acme.ai",
        name: "Alex",
      });
      mockHasAnyLlmKey.mockReturnValue(true);
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        name: "Acme AI",
        tagline: "Compliance ops",
        targetMarket: "FinTech CTOs",
        stage: "validation",
        currentWeeklyGoal: "Book 5 calls",
        agents: [
          {
            id: "agent-db-1",
            slug: "vanguard-strategy",
            displayName: "Alex Vanguard",
            role: "Chief of Staff",
            avatar: "⚡",
            model: "Claude 3.7 Sonnet",
            systemPrompt: "Be concise.",
          },
        ],
        aiClone: null,
        orgKnowledge: null,
        channelIntegration: { preferredLlmProvider: "gemini" },
      });
      mockPrisma.chatThread.findFirst.mockResolvedValue(null);
      mockPrisma.chatThread.create.mockResolvedValue({ id: "thread-stream-1" });
      mockPrisma.chatMessageRecord.createMany.mockResolvedValue({ count: 2 });

      async function* mockChunks() {
        yield "Focus on ";
        yield "3 CTO calls.";
      }
      mockStreamTextWithFailover.mockReturnValue({
        ok: true,
        provider: "gemini",
        modelId: "gemini-1.5-flash",
        result: {
          textStream: mockChunks(),
        },
      });

      const res = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: "ws-1",
            message: "What is top priority?",
            stream: true,
          }),
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("X-Chat-Mode")).toBe("live_llm");
      expect(res.headers.get("X-Chat-Provider")).toBe("gemini");

      const text = await res.text();
      expect(text).toBe("Focus on 3 CTO calls.");
      expect(mockPrisma.chatMessageRecord.createMany).toHaveBeenCalledWith({
        data: [
          { threadId: "thread-stream-1", sender: "user", text: "What is top priority?" },
          expect.objectContaining({
            threadId: "thread-stream-1",
            sender: "ai",
            text: "Focus on 3 CTO calls.",
            mode: "live_llm",
            provider: "gemini",
          }),
        ],
      });
    });

    it("falls back to forbidden NextResponse if workspace access fails", async () => {
      mockGetSessionUser.mockResolvedValue({ id: "user-1" });
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      });

      const res = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: "ws-denied",
            message: "Hello",
            stream: true,
          }),
        })
      );
      expect(res.status).toBe(403);
    });
  });
});
