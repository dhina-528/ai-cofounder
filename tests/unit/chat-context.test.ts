import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const {
  mockGetSessionUser,
  mockRequireWorkspaceAccess,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetSessionUser: vi.fn(),
  mockRequireWorkspaceAccess: vi.fn(),
  mockPrisma: {
    rateLimitEntry: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    },
    workspace: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
    milestone: {
      update: vi.fn(),
    },
    chatThread: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    chatMessageRecord: {
      createMany: vi.fn(),
    },
    blocker: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: (...args: unknown[]) => mockGetSessionUser(...args),
  requireWorkspaceAccess: (...args: unknown[]) => mockRequireWorkspaceAccess(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as postChat } from "@/app/api/chat/route";
import {
  GET as getWorkspaceChat,
  DELETE as deleteWorkspaceChat,
} from "@/app/api/workspaces/[workspaceId]/chat/route";
import { POST as postBlocker } from "@/app/api/workspaces/[workspaceId]/blockers/route";
import {
  PATCH as patchBlocker,
  DELETE as deleteBlocker,
} from "@/app/api/workspaces/[workspaceId]/blockers/[blockerId]/route";
import { PATCH as patchWorkspace } from "@/app/api/workspaces/[workspaceId]/route";
import { resetInMemoryRateLimits } from "@/lib/rate-limit";
import {
  serializeWorkspaceState,
  workspaceWithRelationsInclude,
  type WorkspaceWithRelations,
} from "@/lib/workspace-serializer";

describe("chat-context, workspace chat, blockers, and serializer", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resetInMemoryRateLimits();
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    mockPrisma.rateLimitEntry.findUnique.mockResolvedValue(null);
    mockPrisma.rateLimitEntry.upsert.mockResolvedValue({
      key: "user:user-1",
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

  describe("POST /api/chat context formatting & local_heuristic", () => {
    const fullWorkspace = {
      id: "ws-1",
      name: "NovaFlow",
      tagline: "Zero-touch onboarding ops",
      targetMarket: "B2B RevOps leaders",
      stage: "validation",
      currentWeeklyGoal: "Run 8 buyer interviews",
      agents: [
        {
          id: "agent-db-1",
          slug: "vanguard-strategy",
          displayName: "Alex Vanguard",
          role: "Chief of Staff",
          avatar: "⚡",
          model: "Claude 3.7 Sonnet (Thinking)",
          systemPrompt: "Focus on ruthless prioritization.",
        },
      ],
      aiClone: {
        founderName: "Elena Rostova",
        founderRole: "CEO & Co-Founder",
        communicationTone: "direct",
        decisionPrinciples: ["Ship weekly", "Validate willingness to pay first"],
        vetoRules: ["No custom enterprise forks before $10k MRR"],
        pastMistakes: [
          "Spent 4 months building permissions before talking to buyers",
          "Underpriced initial annual contracts by 60%",
        ],
      },
      orgKnowledge: {
        companyIdentity: "NovaFlow Inc.",
        elevatorPitch: "We cut B2B customer onboarding from 3 weeks to 15 minutes.",
        targetICP: "Series A SaaS RevOps Directors",
        valueProposition: "Automated playbooks with zero engineering lift",
        brandVoice: "Crisp, metrics-backed, zero fluff",
        pricingTiers: [
          {
            name: "Growth",
            price: "$299/mo",
            features: "Unlimited playbooks, Slack alerts, CRM sync",
          },
        ],
        competitors: [
          {
            name: "LegacyBoard",
            weakness: "Requires 6-week services implementation",
            ourAdvantage: "Self-serve setup in under 15 minutes",
          },
        ],
      },
      channelIntegration: {
        preferredLlmProvider: "openai",
      },
    };

    it("includes founderName, founderRole, pastMistakes, elevatorPitch, pricingTiers[].features, competitors, and agent.model in system context", async () => {
      process.env.OPENAI_API_KEY = "test-openai-key";
      mockGetSessionUser.mockResolvedValue({
        id: "user-1",
        email: "elena@novaflow.io",
        name: "Elena Rostova",
      });
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "OWNER",
      });
      mockPrisma.workspace.findUnique.mockResolvedValue(fullWorkspace);
      mockPrisma.chatThread.findFirst.mockResolvedValue(null);
      mockPrisma.chatThread.create.mockResolvedValue({ id: "thread-99" });
      mockPrisma.chatMessageRecord.createMany.mockResolvedValue({ count: 2 });

      const fetchSpy = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "chatcmpl-test",
            object: "chat.completion",
            created: 1700000000,
            model: "gpt-4o-mini",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "Prioritize the 8 RevOps interviews.",
                },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const res = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: "ws-1",
            agentId: "vanguard-strategy",
            message: "Should we build SSO this sprint?",
          }),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.mode).toBe("live_llm");
      expect(body.agent.model).toBe("Claude 3.7 Sonnet (Thinking)");
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      const sentPayload = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      const systemInstruction = sentPayload.messages[0].content as string;

      expect(systemInstruction).toContain("Claude 3.7 Sonnet (Thinking)");
      expect(systemInstruction).toContain("<workspace_context>");
      expect(systemInstruction).toContain("Elena Rostova");
      expect(systemInstruction).toContain("CEO & Co-Founder");
      expect(systemInstruction).toContain(
        "Spent 4 months building permissions before talking to buyers"
      );
      expect(systemInstruction).toContain(
        "We cut B2B customer onboarding from 3 weeks to 15 minutes."
      );
      expect(systemInstruction).toContain("Unlimited playbooks, Slack alerts, CRM sync");
      expect(systemInstruction).toContain("LegacyBoard");
      expect(systemInstruction).toContain("Requires 6-week services implementation");
      expect(systemInstruction).toContain("Self-serve setup in under 15 minutes");
    });

    it("honors explicit preferredProvider === 'local_heuristic' for authenticated requests, skips external LLM fetch, and persists messages", async () => {
      process.env.GEMINI_API_KEY = "real-gemini-key";
      process.env.OPENAI_API_KEY = "real-openai-key";
      process.env.ANTHROPIC_API_KEY = "real-anthropic-key";
      mockGetSessionUser.mockResolvedValue({
        id: "user-1",
        email: "elena@novaflow.io",
        name: "Elena Rostova",
      });
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "OWNER",
      });
      mockPrisma.workspace.findUnique.mockResolvedValue(fullWorkspace);
      mockPrisma.chatThread.findFirst.mockResolvedValue(null);
      mockPrisma.chatThread.create.mockResolvedValue({ id: "thread-local-1" });
      mockPrisma.chatMessageRecord.createMany.mockResolvedValue({ count: 2 });

      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const res = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: "ws-1",
            agentId: "vanguard-strategy",
            preferredProvider: "local_heuristic",
            message: "Give me a fast sprint heuristic.",
          }),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.mode).toBe("local_heuristic");
      expect(body.provider).toBe("local_heuristic");
      expect(body.threadId).toBe("thread-local-1");
      expect(body.agent.model).toBe("Claude 3.7 Sonnet (Thinking)");
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockPrisma.chatThread.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.chatMessageRecord.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            threadId: "thread-local-1",
            sender: "user",
            text: "Give me a fast sprint heuristic.",
          }),
          expect.objectContaining({
            threadId: "thread-local-1",
            sender: "ai",
            mode: "local_heuristic",
            provider: "local_heuristic",
          }),
        ]),
      });
    });
  });

  describe("GET & DELETE /api/workspaces/[workspaceId]/chat", () => {
    it("enforces requireWorkspaceAccess on GET and DELETE", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      });

      const getRes = await getWorkspaceChat(
        new Request("http://localhost/api/workspaces/ws-1/chat?agentId=scout-validation"),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(getRes.status).toBe(403);
      expect(mockRequireWorkspaceAccess).toHaveBeenCalledWith("ws-1", "VIEWER");

      const delRes = await deleteWorkspaceChat(
        new Request("http://localhost/api/workspaces/ws-1/chat?agentId=scout-validation", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(delRes.status).toBe(403);
      expect(mockRequireWorkspaceAccess).toHaveBeenCalledWith("ws-1", "EDITOR");
    });

    it("loads ordered thread messages up to 100 and formats timestamp cleanly, defaulting agentId to vanguard-strategy", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "VIEWER",
      });
      mockPrisma.chatThread.findFirst.mockResolvedValue({
        id: "thread-1",
        messages: [
          {
            id: "m1",
            sender: "user",
            text: "Hello",
            agentId: null,
            agentName: null,
            agentRole: null,
            agentAvatar: null,
            mode: null,
            provider: null,
            suggestedAction: null,
            createdAt: new Date("2026-10-15T14:30:00.000Z"),
          },
          {
            id: "m2",
            sender: "ai",
            text: "Focus on interviews.",
            agentId: "vanguard-strategy",
            agentName: "Alex Vanguard",
            agentRole: "Chief of Staff",
            agentAvatar: "⚡",
            mode: "local_heuristic",
            provider: "local_heuristic",
            suggestedAction: { label: "Open Dashboard", route: "/dashboard" },
            createdAt: new Date("2026-10-15T14:31:00.000Z"),
          },
        ],
      });

      const res = await getWorkspaceChat(
        new Request("http://localhost/api/workspaces/ws-1/chat"),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(mockPrisma.chatThread.findFirst).toHaveBeenCalledWith({
        where: { workspaceId: "ws-1", agentId: "vanguard-strategy" },
        orderBy: { updatedAt: "desc" },
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
            take: 100,
          },
        },
      });
      expect(body.threadId).toBe("thread-1");
      expect(body.messages).toHaveLength(2);
      expect(body.messages[0]).toMatchObject({
        id: "m1",
        sender: "user",
        text: "Hello",
      });
      expect(typeof body.messages[0].timestamp).toBe("string");
      expect(body.messages[0].timestamp.length).toBeGreaterThan(0);
      expect(body.messages[1]).toMatchObject({
        id: "m2",
        sender: "ai",
        agentName: "Alex Vanguard",
        mode: "local_heuristic",
        provider: "local_heuristic",
        suggestedAction: { label: "Open Dashboard", route: "/dashboard" },
      });
    });

    it("deletes matching ChatThread on DELETE and returns { cleared: true }", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "EDITOR",
      });
      mockPrisma.chatThread.deleteMany.mockResolvedValue({ count: 1 });

      const res = await deleteWorkspaceChat(
        new Request("http://localhost/api/workspaces/ws-1/chat?agentId=scout-validation", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ cleared: true });
      expect(mockPrisma.chatThread.deleteMany).toHaveBeenCalledWith({
        where: { workspaceId: "ws-1", agentId: "scout-validation" },
      });
    });
  });

  describe("POST, PATCH, DELETE /api/workspaces/[workspaceId]/blockers", () => {
    it("enforces EDITOR access on POST, PATCH, and DELETE", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      });

      const postRes = await postBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Need interviews" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(postRes.status).toBe(403);
      expect(mockRequireWorkspaceAccess).toHaveBeenCalledWith("ws-1", "EDITOR");

      const patchRes = await patchBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: true }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-1" }) }
      );
      expect(patchRes.status).toBe(403);

      const delRes = await deleteBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-1", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-1" }) }
      );
      expect(delRes.status).toBe(403);
    });

    it("enforces Zod validation and creates blocker on POST", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "EDITOR",
      });

      const badRes = await postBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "   ", severity: "critical" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(badRes.status).toBe(400);
      expect(mockPrisma.blocker.create).not.toHaveBeenCalled();

      mockPrisma.blocker.create.mockResolvedValue({
        id: "b-10",
        workspaceId: "ws-1",
        title: "Stripe test webhook failing",
        severity: "high",
        suggestedAction: "Rotate local webhook signing secret",
        resolved: false,
      });

      const okRes = await postBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "  Stripe test webhook failing  ",
            severity: "high",
            suggestedAction: "Rotate local webhook signing secret",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await okRes.json();

      expect(okRes.status).toBe(201);
      expect(body.blocker).toEqual({
        id: "b-10",
        title: "Stripe test webhook failing",
        severity: "high",
        suggestedAction: "Rotate local webhook signing secret",
        resolved: false,
      });
    });

    it("enforces workspace scoping, Zod validation, and 404 on PATCH & DELETE", async () => {
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "EDITOR",
      });

      const invalidPatch = await patchBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: "yes" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-1" }) }
      );
      expect(invalidPatch.status).toBe(400);

      mockPrisma.blocker.findFirst.mockResolvedValue(null);
      const missingPatch = await patchBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-missing", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: true }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-missing" }) }
      );
      expect(missingPatch.status).toBe(404);

      const missingDel = await deleteBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-missing", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-missing" }) }
      );
      expect(missingDel.status).toBe(404);

      mockPrisma.blocker.findFirst.mockResolvedValue({ id: "b-1" });
      mockPrisma.blocker.update.mockResolvedValue({
        id: "b-1",
        title: "Resolved blocker",
        severity: "medium",
        suggestedAction: "Done",
        resolved: true,
      });

      const okPatch = await patchBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: true }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-1" }) }
      );
      const patchBody = await okPatch.json();
      expect(okPatch.status).toBe(200);
      expect(patchBody.blocker.resolved).toBe(true);

      mockPrisma.blocker.delete.mockResolvedValue({ id: "b-1" });
      const okDel = await deleteBlocker(
        new Request("http://localhost/api/workspaces/ws-1/blockers/b-1", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ workspaceId: "ws-1", blockerId: "b-1" }) }
      );
      const delBody = await okDel.json();
      expect(okDel.status).toBe(200);
      expect(delBody).toEqual({ deleted: true });
    });
  });

  describe("workspace serializer & PATCH syncWorkspaceProgress", () => {
    it("serializes both active and resolved blockers with resolved flag", () => {
      expect(workspaceWithRelationsInclude.blockers).not.toHaveProperty("where");

      const now = new Date("2026-10-15T12:00:00.000Z");
      const workspace = {
        id: "ws-1",
        name: "Acme",
        tagline: "Tag",
        description: null,
        targetMarket: "B2B",
        stage: "validation",
        progressPercent: 50,
        readinessScore: 65,
        readinessBonus: 0,
        currentWeeklyGoal: "Goal",
        founderName: "Alex",
        founderRole: "Founder",
        founderAvatarUrl: null,
        interviewsCompleted: 2,
        waitlistCount: 10,
        mvpProgress: 40,
        onboardingData: null,
        createdAt: now,
        updatedAt: now,
        milestones: [],
        tasks: [],
        blockers: [
          {
            id: "b-active",
            title: "Active blocker",
            severity: "high",
            suggestedAction: "Fix it",
            resolved: false,
          },
          {
            id: "b-done",
            title: "Resolved blocker",
            severity: "low",
            suggestedAction: "Already fixed",
            resolved: true,
          },
        ],
        agents: [],
        executionLogs: [],
        artifacts: [],
        aiClone: null,
        orgKnowledge: null,
        channelIntegration: null,
      } as unknown as WorkspaceWithRelations;

      const state = serializeWorkspaceState(workspace);
      expect(state.project.blockers).toEqual([
        {
          id: "b-active",
          title: "Active blocker",
          severity: "high",
          suggestedAction: "Fix it",
          resolved: false,
        },
        {
          id: "b-done",
          title: "Resolved blocker",
          severity: "low",
          suggestedAction: "Already fixed",
          resolved: true,
        },
      ]);
    });

    it("syncs readinessScore and progressPercent when PATCH updates interviewsCompleted", async () => {
      const now = new Date("2026-10-15T12:00:00.000Z");
      mockRequireWorkspaceAccess.mockResolvedValue({
        ok: true,
        user: { id: "user-1" },
        role: "EDITOR",
      });

      const baseWorkspace = {
        id: "ws-1",
        name: "Acme",
        tagline: "Tag",
        description: null,
        targetMarket: "B2B",
        stage: "validation",
        progressPercent: 0,
        readinessScore: 35,
        readinessBonus: 0,
        currentWeeklyGoal: "Goal",
        founderName: "Alex",
        founderRole: "Founder",
        founderAvatarUrl: null,
        interviewsCompleted: 5,
        waitlistCount: 10,
        mvpProgress: 0,
        onboardingData: null,
        createdAt: now,
        updatedAt: now,
        milestones: [],
        tasks: [
          {
            id: "t-1",
            milestoneId: null,
            title: "Done task",
            description: null,
            status: "completed",
            priority: "high",
            category: "validation",
            dueDate: "Today",
            estimatedHours: 1,
            aiCoFounderTip: null,
            assignedTo: null,
          },
          {
            id: "t-2",
            milestoneId: null,
            title: "Todo task",
            description: null,
            status: "todo",
            priority: "medium",
            category: "product",
            dueDate: "This Week",
            estimatedHours: 2,
            aiCoFounderTip: null,
            assignedTo: null,
          },
        ],
        blockers: [],
        agents: [],
        executionLogs: [],
        artifacts: [],
        aiClone: null,
        orgKnowledge: null,
        channelIntegration: null,
      };

      mockPrisma.workspace.findUnique.mockResolvedValue({ id: "ws-1" });
      mockPrisma.workspace.findUniqueOrThrow.mockResolvedValue(baseWorkspace);
      mockPrisma.workspace.update.mockImplementation(
        async (args: { data: Record<string, unknown> }) => ({
          ...baseWorkspace,
          ...args.data,
        })
      );

      const res = await patchWorkspace(
        new Request("http://localhost/api/workspaces/ws-1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interviewsCompleted: 5 }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      // 1/2 tasks = 50% progress; readiness = 35 + 0.5*45 (22.5) + min(20, 5*2=10) = 67.5 -> 68
      expect(body.state.project.progressPercent).toBe(50);
      expect(body.state.project.readinessScore).toBe(68);
      expect(mockPrisma.workspace.update).toHaveBeenCalledTimes(2);
    });
  });
});
