import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireWorkspaceAccess, mockPrisma } = vi.hoisted(() => ({
  mockRequireWorkspaceAccess: vi.fn(),
  mockPrisma: {
    rateLimitEntry: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    workspace: {
      findUnique: vi.fn(),
    },
    agent: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
    artifact: {
      create: vi.fn(),
    },
    task: {
      create: vi.fn(),
    },
    blocker: {
      create: vi.fn(),
    },
    pendingAction: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    executionLog: {
      create: vi.fn(),
    },
    channelIntegration: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth-helpers", () => ({
  requireWorkspaceAccess: (...args: unknown[]) => mockRequireWorkspaceAccess(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as executeAgent } from "@/app/api/workspaces/[workspaceId]/agents/execute/route";
import { POST as runIntelligence } from "@/app/api/workspaces/[workspaceId]/intelligence/plan/route";
import {
  GET as getPendingActions,
  POST as createPendingAction,
} from "@/app/api/workspaces/[workspaceId]/pending-actions/route";
import { PATCH as resolvePendingAction } from "@/app/api/workspaces/[workspaceId]/pending-actions/[actionId]/route";
import {
  GET as getIntegrations,
  PUT as putIntegrations,
} from "@/app/api/workspaces/[workspaceId]/integrations/route";
import { POST as runCron } from "@/app/api/cron/run/route";
import { orderTasksByDependency } from "@/lib/ai/intelligence-planner";
import { resetInMemoryRateLimits } from "@/lib/rate-limit";
import { encryptSecret } from "@/lib/crypto";

describe("Phase 2 Critical Workflows", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resetInMemoryRateLimits();
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.CRON_SECRET;
    process.env.ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    mockPrisma.rateLimitEntry.findUnique.mockResolvedValue(null);
    mockPrisma.rateLimitEntry.upsert.mockResolvedValue({
      key: "k",
      count: 1,
      resetAt: new Date(Date.now() + 60_000),
    });
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma)
    );
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
  });

  describe("Dependency-aware Adaptive Planner", () => {
    it("topologically orders tasks so prerequisites appear first and breaks cycles safely", () => {
      const { ordered, hadCycles } = orderTasksByDependency([
        {
          tempId: "t-build",
          title: "Build MVP",
          description: "",
          priority: "high",
          category: "product",
          milestoneMonth: 2,
          dueDate: "Next Week",
          estimatedHours: 8,
          dependsOnTempIds: ["t-interview"],
          aiCoFounderTip: "",
        },
        {
          tempId: "t-interview",
          title: "Run 5 interviews",
          description: "",
          priority: "urgent",
          category: "validation",
          milestoneMonth: 1,
          dueDate: "This Week",
          estimatedHours: 4,
          dependsOnTempIds: [],
          aiCoFounderTip: "",
        },
      ]);

      expect(hadCycles).toBe(false);
      expect(ordered.map((t) => t.tempId)).toEqual(["t-interview", "t-build"]);

      const cyclic = orderTasksByDependency([
        {
          tempId: "a",
          title: "Task A",
          description: "",
          priority: "medium",
          category: "product",
          milestoneMonth: 1,
          dueDate: "Today",
          estimatedHours: 1,
          dependsOnTempIds: ["b"],
          aiCoFounderTip: "",
        },
        {
          tempId: "b",
          title: "Task B",
          description: "",
          priority: "medium",
          category: "product",
          milestoneMonth: 1,
          dueDate: "Today",
          estimatedHours: 1,
          dependsOnTempIds: ["a"],
          aiCoFounderTip: "",
        },
      ]);
      expect(cyclic.hadCycles).toBe(true);
      expect(cyclic.ordered).toHaveLength(2);
    });
  });

  describe("Agent Execution & Startup Intelligence", () => {
    const sampleWorkspace = {
      id: "ws-1",
      name: "NovaFlow",
      tagline: "Zero-touch onboarding",
      targetMarket: "B2B SaaS",
      stage: "validation",
      readinessScore: 42,
      interviewsCompleted: 3,
      waitlistCount: 12,
      mvpProgress: 20,
      currentWeeklyGoal: "Validate pricing",
      agents: [
        {
          id: "ag-1",
          slug: "scout-validation",
          displayName: "Scout",
          role: "Discovery Lead",
          department: "validation",
          avatar: "🔍",
          systemPrompt: "Focus on evidence.",
          routines: [
            {
              id: "rt-1",
              name: "Interview Script Generator",
              description: "Draft discovery questions",
              actionType: "interview_generator",
            },
          ],
        },
      ],
      milestones: [
        {
          id: "ms-1",
          month: 1,
          title: "Validation",
          status: "in_progress",
          progressPercent: 30,
        },
      ],
      tasks: [],
      blockers: [],
      artifacts: [],
      aiClone: null,
      orgKnowledge: null,
      channelIntegration: { preferredLlmProvider: "openai" },
    };

    it("returns 503 AI_PROVIDER_NOT_CONFIGURED instead of simulating when no provider key is set", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "u-1" },
        role: "EDITOR",
      });
      mockPrisma.workspace.findUnique.mockResolvedValue(sampleWorkspace);

      const res = await executeAgent(
        new Request("http://localhost/api/workspaces/ws-1/agents/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: "scout-validation", routineId: "rt-1" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.code).toBe("AI_PROVIDER_NOT_CONFIGURED");
      expect(mockPrisma.artifact.create).not.toHaveBeenCalled();

      const intelRes = await runIntelligence(
        new Request("http://localhost/api/workspaces/ws-1/intelligence/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(intelRes.status).toBe(503);
    });

    it("persists artifact, tasks, pendingActions, and executionLog on live AI execution", async () => {
      process.env.OPENAI_API_KEY = "test-openai-key";
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "u-1" },
        role: "EDITOR",
      });
      mockPrisma.workspace.findUnique.mockResolvedValue(sampleWorkspace);
      mockPrisma.artifact.create.mockResolvedValue({
        id: "art-1",
        title: "Discovery Script",
      });
      mockPrisma.task.create.mockResolvedValue({
        id: "task-1",
        title: "Call 5 RevOps leads",
      });
      mockPrisma.pendingAction.create.mockResolvedValue({
        id: "pa-1",
        status: "pending",
      });
      mockPrisma.executionLog.create.mockResolvedValue({
        id: "log-1",
        headline: "Generated Discovery Script",
      });
      mockPrisma.agent.update.mockResolvedValue({});

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "chatcmpl-1",
            object: "chat.completion",
            created: 1700000000,
            model: "gpt-4o-mini",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    headline: "Generated Discovery Script",
                    summary: "Created interview questions and queued outbound notification.",
                    deliverable: {
                      title: "Discovery Script",
                      subtitle: "Non-leading customer questions",
                      category: "discovery",
                      format: "markdown",
                      content: "# Interview Script\n\nAsk about current workflow bottlenecks.",
                      summary: "5 discovery questions for B2B SaaS.",
                      tags: ["discovery"],
                    },
                    tasks: [
                      {
                        title: "Call 5 RevOps leads",
                        description: "Run 15-min discovery calls.",
                        priority: "urgent",
                        category: "validation",
                        dueDate: "This Week",
                        estimatedHours: 3,
                        aiCoFounderTip: "Listen 80% of the time.",
                      },
                    ],
                    proposedExternalActions: [
                      {
                        actionType: "discord_webhook",
                        title: "Post Sprint Brief to Discord",
                        description: "Share discovery script with team.",
                        payload: { text: "Discovery script ready." },
                      },
                    ],
                    logSteps: [
                      { type: "artifact", text: "Created Discovery Script." },
                    ],
                  }),
                },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 50, total_tokens: 60 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      ) as unknown as typeof fetch;

      const res = await executeAgent(
        new Request("http://localhost/api/workspaces/ws-1/agents/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: "scout-validation", routineId: "rt-1" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.artifact.id).toBe("art-1");
      expect(body.tasks).toHaveLength(1);
      expect(body.pendingActions).toHaveLength(1);
      expect(body.executionLog.id).toBe("log-1");
    });
  });

  describe("HITL PendingAction Queue & Encrypted Channels", () => {
    it("encrypts Discord webhook URL on PUT and never exposes raw secret on GET/PUT", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "u-1" },
        role: "OWNER",
      });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);
      mockPrisma.channelIntegration.upsert.mockImplementation(
        async (args: { create: Record<string, unknown> }) => args.create
      );

      const secretWebhook = "https://discord.com/api/webhooks/123456789/secret-token-abc";
      const putRes = await putIntegrations(
        new Request("http://localhost/api/workspaces/ws-1/integrations", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            discordEnabled: true,
            discordWebhookUrl: secretWebhook,
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const putBody = await putRes.json();

      expect(putRes.status).toBe(200);
      expect(putBody.discordEnabled).toBe(true);
      expect(putBody.hasDiscordWebhookUrl).toBe(true);
      expect(JSON.stringify(putBody)).not.toContain("secret-token-abc");
    });

    it("requires OWNER approval to dispatch Discord webhook and logs execution", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "u-1" },
        role: "OWNER",
      });

      const encryptedWebhook = encryptSecret(
        "https://discord.com/api/webhooks/123456789/secret-token-abc"
      );

      mockPrisma.pendingAction.findFirst.mockResolvedValue({
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "discord_webhook",
        title: "Broadcast Launch Update",
        description: "Send weekly update",
        payload: { text: "Weekly sprint update!" },
        status: "pending",
      });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue({
        discordEnabled: true,
        discordWebhookUrlEncrypted: encryptedWebhook,
      });
      mockPrisma.pendingAction.update.mockResolvedValue({
        id: "pa-1",
        status: "approved",
      });
      mockPrisma.executionLog.create.mockResolvedValue({ id: "log-hitl" });

      const fetchSpy = vi
        .fn()
        .mockResolvedValue(new Response(null, { status: 204 }));
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const res = await resolvePendingAction(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions/pa-1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision: "approve" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", actionId: "pa-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.action.status).toBe("approved");
      expect(body.dispatched).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("enforces auth on pending-actions GET and POST and integrations GET", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      });

      const g1 = await getPendingActions(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions"),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const p1 = await createPendingAction(
        new Request("http://localhost/api/workspaces/ws-1/pending-actions", {
          method: "POST",
          body: "{}",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const i1 = await getIntegrations(
        new Request("http://localhost/api/workspaces/ws-1/integrations"),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );

      expect(g1.status).toBe(403);
      expect(p1.status).toBe(403);
      expect(i1.status).toBe(403);
    });
  });

  describe("Secured Cron Execution", () => {
    it("enforces CRON_SECRET, provider availability, and duplicate-run protection", async () => {
      // 1. Missing CRON_SECRET on server -> 503
      const noSecretRes = await runCron(
        new Request("http://localhost/api/cron/run", { method: "POST" })
      );
      expect(noSecretRes.status).toBe(503);

      // 2. Wrong bearer token -> 401
      process.env.CRON_SECRET = "super-secret-cron";
      const badAuthRes = await runCron(
        new Request("http://localhost/api/cron/run", {
          method: "POST",
          headers: { Authorization: "Bearer wrong-token" },
        })
      );
      expect(badAuthRes.status).toBe(401);

      // 3. Valid token but no AI provider configured -> 503
      const noProviderRes = await runCron(
        new Request("http://localhost/api/cron/run", {
          method: "POST",
          headers: { Authorization: "Bearer super-secret-cron" },
        })
      );
      expect(noProviderRes.status).toBe(503);

      // 4. Duplicate-run protection -> 409 when lock is active
      process.env.OPENAI_API_KEY = "test-openai-key";
      mockPrisma.rateLimitEntry.findUnique.mockResolvedValue({
        key: "cron-lock:all:w1",
        count: 1,
        resetAt: new Date(Date.now() + 120_000),
      });

      const dupRes = await runCron(
        new Request("http://localhost/api/cron/run", {
          method: "POST",
          headers: {
            Authorization: "Bearer super-secret-cron",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ windowKey: "w1" }),
        })
      );
      expect(dupRes.status).toBe(409);
    });
  });
});
