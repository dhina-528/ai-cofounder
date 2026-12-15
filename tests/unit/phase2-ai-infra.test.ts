// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeAdaptiveReschedule,
  getBlockingDependencies,
  hasCircularDependency,
} from "@/lib/ai/adaptive-planner";
import {
  executeAgentRoutine,
  executeSkill,
  generateStartupIntelligence,
} from "@/lib/ai/agent-runner";
import {
  generateStructuredWithFailover,
  generateTextWithFailover,
  getOrderedProviders,
  hasAnyLlmKey,
  resolveModelIdForProvider,
} from "@/lib/ai/providers";
import { initialAgents } from "@/lib/agent-data";
import { initialMilestones, initialStartupProject, initialTasks } from "@/lib/mock-data";
import { initialAiClone, initialOrgKnowledge } from "@/lib/mock-knowledge";
import { skillCatalog } from "@/lib/skills";
import {
  dispatchDiscordMessage,
  dispatchTelegramMessage,
  validateDiscordWebhookUrl,
} from "@/lib/channels/dispatcher";
import {
  channelTestSchema,
  discordWebhookUrlSchema,
  intelligenceGenerateSchema,
  pendingActionResolveSchema,
  routineRunSchema,
  skillRunSchema,
  taskCreateSchema,
  taskUpdateSchema,
} from "@/lib/validation";
import {
  serializeWorkspaceState,
  type WorkspaceWithRelations,
} from "@/lib/workspace-serializer";
import { z } from "zod";

describe("Phase 2 validation schemas", () => {
  it("validates dependsOnTaskIds on taskCreateSchema and taskUpdateSchema", () => {
    const valid = taskCreateSchema.safeParse({
      title: "Ship checkout",
      dependsOnTaskIds: ["task-1", "task-2"],
    });
    expect(valid.success).toBe(true);

    const validPatch = taskUpdateSchema.safeParse({
      dependsOnTaskIds: ["task-1"],
    });
    expect(validPatch.success).toBe(true);

    const tooMany = taskCreateSchema.safeParse({
      title: "Too many deps",
      dependsOnTaskIds: Array.from({ length: 21 }, (_, i) => `t-${i}`),
    });
    expect(tooMany.success).toBe(false);
  });

  it("enforces strict HTTPS discord.com/discordapp.com /api/webhooks allowlist", () => {
    expect(
      discordWebhookUrlSchema.safeParse(
        "https://discord.com/api/webhooks/123456789/abc_DEF-123"
      ).success
    ).toBe(true);
    expect(
      discordWebhookUrlSchema.safeParse(
        "https://discordapp.com/api/webhooks/987654321/token.xyz"
      ).success
    ).toBe(true);

    expect(
      discordWebhookUrlSchema.safeParse(
        "http://discord.com/api/webhooks/123456789/token"
      ).success
    ).toBe(false);
    expect(
      discordWebhookUrlSchema.safeParse(
        "https://169.254.169.254/api/webhooks/1/2"
      ).success
    ).toBe(false);
    expect(
      discordWebhookUrlSchema.safeParse(
        "https://discord.com@evil.example/api/webhooks/1/2"
      ).success
    ).toBe(false);
    expect(
      discordWebhookUrlSchema.safeParse("https://discord.com/channels/1/2").success
    ).toBe(false);
  });

  it("validates routine, skill, intelligence, pendingAction, and channelTest schemas", () => {
    expect(
      routineRunSchema.safeParse({
        agentId: "vanguard-strategy",
        routineId: "routine-triage",
        preferredProvider: "gemini",
      }).success
    ).toBe(true);
    expect(routineRunSchema.safeParse({ agentId: "" }).success).toBe(false);

    expect(
      skillRunSchema.safeParse({
        skillId: "seo-audit",
        preferredProvider: "auto",
      }).success
    ).toBe(true);

    expect(
      intelligenceGenerateSchema.safeParse({ focusArea: "B2B pricing" }).success
    ).toBe(true);

    expect(
      pendingActionResolveSchema.safeParse({ action: "approve" }).success
    ).toBe(true);
    expect(
      pendingActionResolveSchema.safeParse({ action: "delete" }).success
    ).toBe(false);

    expect(
      channelTestSchema.safeParse({
        channel: "discord",
        discordWebhookUrl: "https://discord.com/api/webhooks/123/abc",
      }).success
    ).toBe(true);
    expect(
      channelTestSchema.safeParse({
        channel: "discord",
        discordWebhookUrl: "https://evil.test/api/webhooks/123/abc",
      }).success
    ).toBe(false);
  });
});

describe("AI provider router", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("orders providers cleanly based on preference", () => {
    expect(getOrderedProviders()).toEqual(["gemini", "openai", "anthropic"]);
    expect(getOrderedProviders("auto")).toEqual(["gemini", "openai", "anthropic"]);
    expect(getOrderedProviders("openai")).toEqual(["openai", "gemini", "anthropic"]);
    expect(getOrderedProviders("anthropic")).toEqual(["anthropic", "gemini", "openai"]);
    expect(getOrderedProviders("local_heuristic")).toEqual([]);
  });

  it("detects configured API keys accurately", () => {
    expect(hasAnyLlmKey()).toBe(false);
    process.env.OPENAI_API_KEY = "sk-test";
    expect(hasAnyLlmKey()).toBe(true);
  });

  it("maps agent model hints safely per provider with defaults", () => {
    expect(
      resolveModelIdForProvider("anthropic", "Claude 3.7 Sonnet (Thinking)")
    ).toBe("claude-3-7-sonnet-20250219");
    expect(resolveModelIdForProvider("gemini", "Claude 3.7 Sonnet (Thinking)")).toBe(
      "gemini-2.5-flash"
    );
    expect(resolveModelIdForProvider("openai", "GPT-4o")).toBe("gpt-4o");
    expect(resolveModelIdForProvider("openai")).toBe("gpt-4o-mini");
    expect(resolveModelIdForProvider("anthropic")).toBe("claude-3-5-haiku-latest");
  });

  it("returns structured failure reason when no API keys exist", async () => {
    const structured = await generateStructuredWithFailover({
      schema: z.object({ ok: z.boolean() }),
      system: "sys",
      prompt: "test",
    });
    expect(structured).toEqual({ ok: false, reason: "no_api_keys_configured" });

    const textRes = await generateTextWithFailover({
      system: "sys",
      prompt: "test",
      preferredProvider: "local_heuristic",
    });
    expect(textRes).toEqual({ ok: false, reason: "local_heuristic_selected" });
  });
});

describe("Adaptive planner & task dependencies", () => {
  it("detects direct and transitive circular dependencies", () => {
    const tasks = [
      { id: "t1", dependsOnTaskIds: [] as string[] },
      { id: "t2", dependsOnTaskIds: ["t1"] },
      { id: "t3", dependsOnTaskIds: ["t2"] },
    ];

    expect(hasCircularDependency(tasks, "t1", ["t1"])).toBe(true);
    expect(hasCircularDependency(tasks, "t1", ["t3"])).toBe(true);
    expect(hasCircularDependency(tasks, "t4", ["t3"])).toBe(false);
  });

  it("returns only incomplete blocking dependencies", () => {
    const tasks = [
      { id: "t1", title: "Done dep", status: "completed" as const },
      { id: "t2", title: "Open dep", status: "in_progress" as const },
      {
        id: "t3",
        title: "Blocked task",
        status: "todo" as const,
        dependsOnTaskIds: ["t1", "t2"],
      },
    ];

    const blocking = getBlockingDependencies(tasks, tasks[2]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0].id).toBe("t2");
  });

  it("marks stalled/high-blocker milestones delayed and shifts targetDate", () => {
    const milestones = initialMilestones.map((m) => ({ ...m }));
    const tasks = initialTasks.map((t) => ({ ...t }));
    const blockers = [
      {
        id: "b-high",
        title: "Core API blocked",
        severity: "high" as const,
        suggestedAction: "Unblock immediately",
        resolved: false,
      },
    ];

    const result = computeAdaptiveReschedule(
      milestones,
      tasks,
      blockers,
      new Date("2026-10-15T12:00:00.000Z")
    );

    expect(result.delayedCount).toBeGreaterThanOrEqual(1);
    const m2 = result.milestones.find((m) => m.id === "m-2");
    expect(m2?.status).toBe("delayed");
    expect(m2?.targetDate).toBe("2026-11-14");
    const m1 = result.milestones.find((m) => m.id === "m-1");
    expect(m1?.status).toBe("completed");
  });
});

describe("Channel dispatcher", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates Discord webhook URLs and refuses SSRF targets before fetch", async () => {
    expect(
      validateDiscordWebhookUrl("https://discord.com/api/webhooks/111/secret")
    ).toBe(true);
    expect(validateDiscordWebhookUrl("http://127.0.0.1:3000/api/webhooks/1/2")).toBe(
      false
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const badResult = await dispatchDiscordMessage(
      "https://internal.local/api/webhooks/1/2",
      "hello"
    );
    expect(badResult.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("dispatches Telegram and Discord messages when valid", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const tg = await dispatchTelegramMessage(
      "123456:ABC_def_0123456789_XYZ",
      "-100123",
      "Ping"
    );
    expect(tg.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.telegram.org/bot123456%3AABC_def_0123456789_XYZ/sendMessage",
      expect.objectContaining({ method: "POST" })
    );

    const dc = await dispatchDiscordMessage(
      "https://discord.com/api/webhooks/111/token_1",
      "Ping"
    );
    expect(dc.ok).toBe(true);
  });
});

describe("Agent, skill, and intelligence runners (fallback mode)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("executes agent routine with contextual fallback and outbound HITL summary", async () => {
    const pulse = initialAgents.find((a) => a.id === "pulse-growth")!;
    const outboundRoutine = pulse.routines.find(
      (r) => r.actionType === "outbound_sequence"
    )!;

    const result = await executeAgentRoutine({
      project: initialStartupProject,
      milestones: initialMilestones,
      tasks: initialTasks,
      aiClone: initialAiClone,
      orgKnowledge: initialOrgKnowledge,
      agent: pulse,
      routine: outboundRoutine,
    });

    expect(result.mode).toBe("fallback");
    expect(result.artifact.title).toContain(initialStartupProject.name);
    expect(result.tasks.length).toBeGreaterThan(0);
    expect(result.outboundSummary).toBeDefined();
  });

  it("executes skill across output formats", async () => {
    const seoSkill = skillCatalog.find((s) => s.id === "seo-audit")!;
    const result = await executeSkill({
      project: initialStartupProject,
      milestones: initialMilestones,
      tasks: initialTasks,
      orgKnowledge: initialOrgKnowledge,
      skill: seoSkill,
    });

    expect(result.mode).toBe("fallback");
    expect(result.artifact.format).toBe("json");
    expect(() => JSON.parse(result.artifact.content)).not.toThrow();
    expect(result.executionLog.routineId).toBe("skill:seo-audit");
  });

  it("generates StartupIntelligenceReport in fallback mode", async () => {
    const report = await generateStartupIntelligence({
      project: initialStartupProject,
      milestones: initialMilestones,
      tasks: initialTasks,
      orgKnowledge: initialOrgKnowledge,
    });

    expect(report.mode).toBe("fallback");
    expect(report.swot.strengths.length).toBeGreaterThanOrEqual(2);
    expect(report.riskOpportunityMatrix.length).toBeGreaterThanOrEqual(3);
    expect(report.marketPositioning).toContain(initialStartupProject.name);
  });
});

describe("Workspace serializer Phase 2 fields", () => {
  it("serializes Task.dependsOnTaskIds and PendingAction items cleanly", () => {
    const now = new Date("2026-10-15T12:00:00.000Z");
    const mockWorkspace = {
      id: "ws-1",
      name: "Synthetix",
      tagline: "AI synthesis",
      description: null,
      targetMarket: "B2B SaaS",
      stage: "validation",
      progressPercent: 50,
      readinessScore: 70,
      readinessBonus: 0,
      currentWeeklyGoal: "Ship MVP",
      founderName: "Alex",
      founderRole: "Founder",
      founderAvatarUrl: null,
      interviewsCompleted: 5,
      waitlistCount: 100,
      mvpProgress: 55,
      onboardingData: null,
      createdAt: now,
      updatedAt: now,
      milestones: [],
      tasks: [
        {
          id: "t-2",
          workspaceId: "ws-1",
          milestoneId: null,
          title: "Dependent task",
          description: null,
          status: "todo",
          priority: "high",
          category: "product",
          dueDate: "Tomorrow",
          estimatedHours: 2,
          aiCoFounderTip: null,
          assignedTo: null,
          dependsOnTaskIds: ["t-1"],
          createdAt: now,
          updatedAt: now,
        },
      ],
      blockers: [],
      agents: [],
      executionLogs: [],
      artifacts: [],
      aiClone: null,
      orgKnowledge: null,
      channelIntegration: null,
      pendingActions: [
        {
          id: "pa-1",
          workspaceId: "ws-1",
          agentId: "pulse-growth",
          actionType: "outbound_sequence",
          title: "Send outreach",
          description: "Approve sequence",
          payload: { channelMessage: "Hello" },
          status: "pending",
          requestedAt: now,
          resolvedAt: null,
          resolvedByUserId: null,
        },
      ],
    } as unknown as WorkspaceWithRelations;

    const serialized = serializeWorkspaceState(mockWorkspace);
    expect(serialized.tasks[0].dependsOnTaskIds).toEqual(["t-1"]);
    expect(serialized.pendingActions).toEqual([
      {
        id: "pa-1",
        workspaceId: "ws-1",
        agentId: "pulse-growth",
        actionType: "outbound_sequence",
        title: "Send outreach",
        description: "Approve sequence",
        payload: { channelMessage: "Hello" },
        status: "pending",
        requestedAt: "2026-10-15T12:00:00.000Z",
      },
    ]);
  });
});
