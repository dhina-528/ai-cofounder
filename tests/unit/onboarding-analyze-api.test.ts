// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntelligenceType, MemoryCategory, Prisma } from "@prisma/client";
import { buildHeuristicStartupAnalysis } from "@/lib/ai/startup-analyzer";
import type { OnboardingFormValues, TailoredStartupAnalysis } from "@/types/startup";

const {
  mockGetSessionUser,
  mockRequireAuth,
  mockRequireWorkspaceAccess,
  mockCheckRateLimit,
  mockAnalyzeStartupAndTailorPlan,
  mockRecordAuditEvent,
  mockBcryptHash,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetSessionUser: vi.fn(),
  mockRequireAuth: vi.fn(),
  mockRequireWorkspaceAccess: vi.fn(),
  mockCheckRateLimit: vi.fn(),
  mockAnalyzeStartupAndTailorPlan: vi.fn(),
  mockRecordAuditEvent: vi.fn(),
  mockBcryptHash: vi.fn(),
  mockPrisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    workspaceMember: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    workspace: {
      create: vi.fn(),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    roadmap: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    milestone: {
      create: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    task: {
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    taskDependency: {
      createMany: vi.fn(),
    },
    blocker: {
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    agent: {
      create: vi.fn(),
      createMany: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    agentConfig: {
      createMany: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    aiClone: {
      create: vi.fn(),
    },
    orgKnowledge: {
      create: vi.fn(),
      upsert: vi.fn(),
    },
    competitor: {
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    channelIntegration: {
      create: vi.fn(),
    },
    intelligenceReport: {
      create: vi.fn(),
    },
    artifact: {
      create: vi.fn(),
    },
    memory: {
      createMany: vi.fn(),
    },
    startupProfile: {
      findUnique: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
    founderProfile: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: (...args: unknown[]) => mockGetSessionUser(...args),
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
  requireWorkspaceAccess: (...args: unknown[]) => mockRequireWorkspaceAccess(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/security/audit", () => ({
  recordAuditEvent: (...args: unknown[]) => mockRecordAuditEvent(...args),
}));

vi.mock("bcryptjs", () => ({
  default: {
    hash: (...args: unknown[]) => mockBcryptHash(...args),
  },
}));

vi.mock("@/lib/ai/startup-analyzer", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/startup-analyzer")>(
    "@/lib/ai/startup-analyzer"
  );
  return {
    ...actual,
    analyzeStartupAndTailorPlan: (...args: unknown[]) =>
      mockAnalyzeStartupAndTailorPlan(...args),
  };
});

import { POST as postAnalyze } from "@/app/api/onboarding/analyze/route";
import { GET as getWorkspaces, POST as postWorkspaces } from "@/app/api/workspaces/route";
import { POST as postWorkspaceOnboarding } from "@/app/api/workspaces/[workspaceId]/onboarding/route";
import { POST as postRegister } from "@/app/api/auth/register/route";
import {
  seedDefaultWorkspaceRelations,
  serializeWorkspaceState,
  syncWorkspaceProgress,
  workspaceWithRelationsInclude,
  type WorkspaceWithRelations,
} from "@/lib/workspace-serializer";

const sampleOnboarding: OnboardingFormValues = {
  name: "PulseLedger",
  tagline: "Automated 13-week cash-flow forecasting for indie agencies",
  description: "Digital agencies struggle with lumpy client retainers and contractor payouts.",
  targetAudience: "5-25 person digital & creative agencies",
  monetization: "$79/month SaaS",
  currentStage: "validation",
  primaryGoal90Days: "Sign 5 paid design-partner agencies",
  biggestChallenge: "Getting founders to share QuickBooks data",
  proposedSolution: "Read-only QuickBooks & Stripe sync with rolling 13-week forecasts",
  industry: "FinTech / Agency Ops",
  geographicMarket: "North America & UK",
  currentTraction: "12 discovery interviews completed",
  teamSize: 1,
  founderBackground: "Former agency COO and TypeScript engineer",
  founderSkills: ["TypeScript", "Finance", "B2B Sales"],
  availableHoursPerWeek: 18,
  availableBudget: 1500,
  supportAreas: "Pricing validation and outbound messaging",
};

function makeTailoredAnalysis(): TailoredStartupAnalysis {
  return buildHeuristicStartupAnalysis(sampleOnboarding);
}

function makeWorkspaceRow(overrides?: Partial<WorkspaceWithRelations>): WorkspaceWithRelations {
  const now = new Date("2026-12-16T10:00:00.000Z");
  return {
    id: "ws-1",
    name: sampleOnboarding.name,
    slug: null,
    tagline: sampleOnboarding.tagline,
    description: sampleOnboarding.description,
    targetMarket: sampleOnboarding.targetAudience,
    stage: sampleOnboarding.currentStage,
    progressPercent: 0,
    readinessScore: 44,
    readinessBonus: 0,
    currentWeeklyGoal: "Complete 5 pricing interviews",
    founderName: "Alex",
    founderRole: "Founder",
    founderAvatarUrl: null,
    interviewsCompleted: 0,
    waitlistCount: 0,
    mvpProgress: 0,
    onboardingData: sampleOnboarding as unknown as Prisma.JsonValue,
    financials: null,
    createdById: null,
    createdAt: now,
    updatedAt: now,
    milestones: [],
    tasks: [],
    blockers: [],
    agents: [],
    executionLogs: [],
    artifacts: [],
    aiClone: null,
    orgKnowledge: null,
    channelIntegration: null,
    pendingActions: [],
    startupProfile: {
      id: "sp-1",
      workspaceId: "ws-1",
      name: sampleOnboarding.name,
      tagline: sampleOnboarding.tagline,
      idea: sampleOnboarding.description,
      problemStatement: sampleOnboarding.description,
      proposedSolution: sampleOnboarding.proposedSolution ?? null,
      industry: sampleOnboarding.industry ?? null,
      category: sampleOnboarding.industry ?? null,
      targetCustomers: sampleOnboarding.targetAudience,
      geographicMarket: sampleOnboarding.geographicMarket ?? null,
      businessModel: sampleOnboarding.monetization,
      stage: sampleOnboarding.currentStage,
      currentTraction: sampleOnboarding.currentTraction ?? null,
      teamSize: 1,
      budget: 1500,
      timeline: null,
      revenueGoals: sampleOnboarding.primaryGoal90Days,
      majorChallenges: sampleOnboarding.biggestChallenge,
      readinessScore: 44,
      healthBreakdownJson: null,
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
    },
    ...overrides,
  };
}

describe("Onboarding Analysis & Tailored Workspace Persistence", () => {
  let milestoneCounter = 0;
  let taskCounter = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    milestoneCounter = 0;
    taskCounter = 0;

    mockGetSessionUser.mockResolvedValue({
      id: "user-1",
      email: "founder@pulseledger.io",
      name: "Alex",
    });
    mockRequireAuth.mockResolvedValue({
      ok: true,
      user: { id: "user-1", email: "founder@pulseledger.io", name: "Alex" },
    });
    mockRequireWorkspaceAccess.mockResolvedValue({
      ok: true,
      user: { id: "user-1", email: "founder@pulseledger.io", name: "Alex" },
      role: "OWNER",
    });
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 19,
      resetAt: new Date(Date.now() + 60_000),
    });
    mockBcryptHash.mockResolvedValue("hashed-pw");

    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma)
    );
    mockPrisma.workspace.create.mockResolvedValue({ id: "ws-1" });
    mockPrisma.workspace.update.mockImplementation(async () => makeWorkspaceRow());
    mockPrisma.workspace.findUniqueOrThrow.mockImplementation(async () =>
      makeWorkspaceRow()
    );
    mockPrisma.roadmap.findFirst.mockResolvedValue(null);
    mockPrisma.roadmap.create.mockResolvedValue({ id: "rm-1" });
    mockPrisma.milestone.create.mockImplementation(async () => {
      milestoneCounter += 1;
      return { id: `ms-${milestoneCounter}` };
    });
    mockPrisma.task.create.mockImplementation(async () => {
      taskCounter += 1;
      return { id: `task-${taskCounter}` };
    });
    mockPrisma.startupProfile.upsert.mockResolvedValue({
      id: "sp-1",
      workspaceId: "ws-1",
      onboardingCompleted: true,
      readinessScore: 44,
    });
    mockPrisma.founderProfile.upsert.mockResolvedValue({
      id: "fp-1",
      workspaceId: "ws-1",
      userId: "user-1",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("POST /api/onboarding/analyze", () => {
    it("rate-limits by session user ID and returns tailored analysis", async () => {
      const analysis = makeTailoredAnalysis();
      mockAnalyzeStartupAndTailorPlan.mockResolvedValue(analysis);

      const res = await postAnalyze(
        new Request("http://localhost/api/onboarding/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sampleOnboarding),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(mockCheckRateLimit).toHaveBeenCalledWith(
        "onboarding-analyze:user:user-1",
        20,
        60_000
      );
      expect(mockAnalyzeStartupAndTailorPlan).toHaveBeenCalledWith(
        expect.objectContaining({
          name: sampleOnboarding.name,
          targetAudience: sampleOnboarding.targetAudience,
          currentStage: "validation",
        })
      );
      expect(body).toEqual({
        mode: analysis.mode,
        provider: analysis.provider,
        analysis,
      });
    });

    it("falls back to IP rate-limit key when unauthenticated and rejects 429 when exceeded", async () => {
      mockGetSessionUser.mockResolvedValue(null);
      mockCheckRateLimit.mockResolvedValue({
        allowed: false,
        remaining: 0,
        resetAt: new Date(Date.now() + 30_000),
      });

      const res = await postAnalyze(
        new Request("http://localhost/api/onboarding/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sampleOnboarding),
        })
      );

      expect(res.status).toBe(429);
      expect(mockCheckRateLimit).toHaveBeenCalledWith(
        "onboarding-analyze:ip:127.0.0.1",
        20,
        60_000
      );
      expect(res.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(res.headers.get("Retry-After")).toBeTruthy();
      expect(mockAnalyzeStartupAndTailorPlan).not.toHaveBeenCalled();
    });

    it("returns 400 for invalid JSON or invalid onboarding fields", async () => {
      const badJson = await postAnalyze(
        new Request("http://localhost/api/onboarding/analyze", {
          method: "POST",
          body: "{not-json",
        })
      );
      expect(badJson.status).toBe(400);

      const badSchema = await postAnalyze(
        new Request("http://localhost/api/onboarding/analyze", {
          method: "POST",
          body: JSON.stringify({ name: "" }),
        })
      );
      expect(badSchema.status).toBe(400);
    });
  });

  describe("workspace-serializer tailored seeding & serialization", () => {
    it("includes startupProfile in workspaceWithRelationsInclude and serializes onboardingCompleted", () => {
      expect(workspaceWithRelationsInclude.startupProfile).toBe(true);

      const incomplete = serializeWorkspaceState(
        makeWorkspaceRow({
          startupProfile: {
            ...makeWorkspaceRow().startupProfile!,
            onboardingCompleted: false,
          },
        })
      );
      expect(incomplete.onboardingCompleted).toBe(false);

      const legacyWithoutProfile = serializeWorkspaceState(
        makeWorkspaceRow({ startupProfile: null })
      );
      expect(legacyWithoutProfile.onboardingCompleted).toBe(true);
    });

    it("seeds tailored milestones, dependency-mapped tasks, blockers, orgKnowledge, competitors, report, artifact, memories, profiles, and agent prompts", async () => {
      const analysis = makeTailoredAnalysis();

      await seedDefaultWorkspaceRelations(
        mockPrisma as unknown as Prisma.TransactionClient,
        "ws-1",
        sampleOnboarding,
        {
          founderName: "Alex",
          founderRole: "Founder",
          analysis,
          userId: "user-1",
        }
      );

      expect(mockPrisma.milestone.create).toHaveBeenCalledTimes(3);
      expect(mockPrisma.task.create).toHaveBeenCalledTimes(analysis.tasks.length);

      // t2 depends on t1 -> task-2 must have dependsOnTaskIds: ["task-1"]
      const secondTaskCall = mockPrisma.task.create.mock.calls[1]?.[0];
      expect(secondTaskCall.data.dependsOnTaskIds).toEqual(["task-1"]);
      expect(secondTaskCall.data.milestoneId).toBe("ms-1");

      expect(mockPrisma.taskDependency.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skipDuplicates: true,
          data: expect.arrayContaining([
            expect.objectContaining({
              workspaceId: "ws-1",
              predecessorId: "task-1",
              successorId: "task-2",
            }),
          ]),
        })
      );

      expect(mockPrisma.blocker.create).toHaveBeenCalledTimes(analysis.blockers.length);
      expect(mockPrisma.orgKnowledge.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { workspaceId: "ws-1" },
          create: expect.objectContaining({
            companyIdentity: analysis.orgKnowledge.companyIdentity,
            competitors: analysis.competitorHypotheses,
          }),
        })
      );
      expect(mockPrisma.competitor.createMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.intelligenceReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            workspaceId: "ws-1",
            type: IntelligenceType.IDEA_VALIDATION,
            confidenceScore: analysis.calibratedReadinessScore,
          }),
        })
      );
      expect(mockPrisma.artifact.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            workspaceId: "ws-1",
            title: "Tailored Startup Analysis & 90-Day Blueprint",
          }),
        })
      );
      expect(mockPrisma.memory.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({ category: MemoryCategory.STARTUP }),
            expect.objectContaining({ category: MemoryCategory.CUSTOMER }),
            expect.objectContaining({ category: MemoryCategory.FOUNDER }),
          ]),
        })
      );
      expect(mockPrisma.startupProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { workspaceId: "ws-1" },
          create: expect.objectContaining({
            onboardingCompleted: true,
            readinessScore: analysis.calibratedReadinessScore,
            industry: sampleOnboarding.industry,
          }),
        })
      );
      expect(mockPrisma.founderProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { workspaceId_userId: { workspaceId: "ws-1", userId: "user-1" } },
          create: expect.objectContaining({
            background: sampleOnboarding.founderBackground,
            skills: sampleOnboarding.founderSkills,
            availableHoursPerWeek: 18,
            availableBudget: 1500,
          }),
        })
      );
      expect(mockPrisma.workspace.update).toHaveBeenCalledWith({
        where: { id: "ws-1" },
        data: {
          currentWeeklyGoal: analysis.weeklyGoal,
          readinessScore: analysis.calibratedReadinessScore,
        },
      });

      const firstAgentCall = mockPrisma.agent.create.mock.calls[0]?.[0];
      expect(firstAgentCall.data.systemPrompt).toContain(sampleOnboarding.name);
      expect(firstAgentCall.data.systemPrompt).toContain(analysis.weeklyGoal);
    });

    it("preserves legacy behavior when analysis is omitted and preserves calibrated readiness in syncWorkspaceProgress", async () => {
      await seedDefaultWorkspaceRelations(
        mockPrisma as unknown as Prisma.TransactionClient,
        "ws-1",
        sampleOnboarding,
        { founderName: "Alex", founderRole: "Founder" }
      );

      expect(mockPrisma.milestone.create).toHaveBeenCalledTimes(3);
      expect(mockPrisma.task.create).toHaveBeenCalledTimes(5);
      expect(mockPrisma.intelligenceReport.create).not.toHaveBeenCalled();

      const lowReadinessWorkspace = makeWorkspaceRow({
        readinessScore: 22,
        startupProfile: {
          ...makeWorkspaceRow().startupProfile!,
          readinessScore: 22,
        },
      });
      mockPrisma.workspace.findUniqueOrThrow.mockResolvedValueOnce(lowReadinessWorkspace);
      mockPrisma.workspace.update.mockResolvedValueOnce(lowReadinessWorkspace);

      await syncWorkspaceProgress(
        mockPrisma as unknown as Prisma.TransactionClient,
        "ws-1"
      );

      expect(mockPrisma.workspace.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: "ws-1" },
          data: expect.objectContaining({
            readinessScore: 22,
          }),
        })
      );
    });
  });

  describe("GET & POST /api/workspaces", () => {
    it("returns onboardingCompleted on workspace summaries in GET", async () => {
      const now = new Date("2026-12-16T10:00:00.000Z");
      mockPrisma.workspaceMember.findMany.mockResolvedValue([
        {
          role: "OWNER",
          workspace: {
            id: "ws-1",
            name: "Starter",
            tagline: "Idea",
            stage: "ideation",
            progressPercent: 0,
            readinessScore: 35,
            updatedAt: now,
            startupProfile: { onboardingCompleted: false },
          },
        },
        {
          role: "OWNER",
          workspace: {
            id: "ws-2",
            name: "Legacy",
            tagline: "Legacy",
            stage: "mvp",
            progressPercent: 50,
            readinessScore: 60,
            updatedAt: now,
            startupProfile: null,
          },
        },
      ]);

      const res = await getWorkspaces();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.workspaces).toEqual([
        expect.objectContaining({ id: "ws-1", onboardingCompleted: false }),
        expect.objectContaining({ id: "ws-2", onboardingCompleted: true }),
      ]);
    });

    it("runs analyzeStartupAndTailorPlan before transaction in POST when analysis is omitted", async () => {
      const analysis = makeTailoredAnalysis();
      const order: string[] = [];
      mockAnalyzeStartupAndTailorPlan.mockImplementation(async () => {
        order.push("analyze");
        return analysis;
      });
      mockPrisma.$transaction.mockImplementation(
        async (fn: (tx: typeof mockPrisma) => unknown) => {
          order.push("tx");
          return fn(mockPrisma);
        }
      );

      const res = await postWorkspaces(
        new Request("http://localhost/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sampleOnboarding),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(order).toEqual(["analyze", "tx"]);
      expect(body.workspaceId).toBe("ws-1");
      expect(body.state.project.id).toBe("ws-1");
      expect(mockPrisma.startupProfile.upsert).toHaveBeenCalledTimes(1);
      expect(mockPrisma.founderProfile.upsert).toHaveBeenCalledTimes(1);
    });

    it("uses valid client-supplied analysis without re-running analyzeStartupAndTailorPlan", async () => {
      const analysis = makeTailoredAnalysis();

      const res = await postWorkspaces(
        new Request("http://localhost/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...sampleOnboarding, analysis }),
        })
      );

      expect(res.status).toBe(201);
      expect(mockAnalyzeStartupAndTailorPlan).not.toHaveBeenCalled();
      expect(mockPrisma.intelligenceReport.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("POST /api/workspaces/[workspaceId]/onboarding", () => {
    it("replaces starter plan and returns { workspaceId, state, startupProfile, founderProfile } for OnboardingFormValues", async () => {
      const analysis = makeTailoredAnalysis();
      mockAnalyzeStartupAndTailorPlan.mockResolvedValue(analysis);
      mockPrisma.startupProfile.findUnique.mockResolvedValue({
        onboardingCompleted: false,
      });
      mockPrisma.agent.findMany.mockResolvedValue([
        { id: "ag-1", systemPrompt: "You are ALEX." },
      ]);
      mockPrisma.agentConfig.findMany.mockResolvedValue([
        { id: "cfg-1", systemPrompt: "You are ALEX." },
      ]);

      const res = await postWorkspaceOnboarding(
        new Request("http://localhost/api/workspaces/ws-1/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sampleOnboarding),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(mockAnalyzeStartupAndTailorPlan).toHaveBeenCalledTimes(1);
      expect(mockPrisma.task.deleteMany).toHaveBeenCalledWith({
        where: { workspaceId: "ws-1", status: { not: "completed" } },
      });
      expect(mockPrisma.milestone.deleteMany).toHaveBeenCalledWith({
        where: { workspaceId: "ws-1", status: { not: "completed" } },
      });
      expect(mockPrisma.blocker.deleteMany).toHaveBeenCalledWith({
        where: { workspaceId: "ws-1", resolved: false },
      });
      expect(mockPrisma.agent.update).toHaveBeenCalledWith({
        where: { id: "ag-1" },
        data: {
          systemPrompt: expect.stringContaining(sampleOnboarding.name),
        },
      });
      expect(body.workspaceId).toBe("ws-1");
      expect(body.state).toBeDefined();
      expect(body.startupProfile.onboardingCompleted).toBe(true);
      expect(body.founderProfile).toBeDefined();
    });

    it("also supports rich StartupProfile/FounderProfile payload and skips plan replacement if already completed unless replaceStarterPlan=true", async () => {
      const analysis = makeTailoredAnalysis();
      mockAnalyzeStartupAndTailorPlan.mockResolvedValue(analysis);
      mockPrisma.startupProfile.findUnique.mockResolvedValue({
        onboardingCompleted: true,
      });

      const res = await postWorkspaceOnboarding(
        new Request("http://localhost/api/workspaces/ws-1/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "PulseLedger",
            idea: "Cash-flow forecasting for agencies",
            targetCustomers: "Creative agencies",
            stage: "validation",
            background: "Former COO",
            skills: ["Finance"],
            availableHoursPerWeek: 20,
            availableBudget: 2000,
            revenueGoals: "$10k MRR",
            majorChallenges: "Data trust",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(mockPrisma.task.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.milestone.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.orgKnowledge.upsert).not.toHaveBeenCalled();
      expect(mockPrisma.startupProfile.upsert).toHaveBeenCalledTimes(1);
      expect(mockPrisma.founderProfile.upsert).toHaveBeenCalledTimes(1);
      expect(body.workspaceId).toBe("ws-1");
      expect(body.state).toBeDefined();
    });
  });

  describe("POST /api/auth/register", () => {
    it("creates StartupProfile with onboardingCompleted: false inside registration transaction", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: "user-new",
        name: "Maya",
        email: "maya@example.com",
      });
      mockPrisma.workspace.create.mockResolvedValue({ id: "ws-new" });

      const res = await postRegister(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            name: "Maya",
            email: "maya@example.com",
            password: "StrongPassword!123",
          }),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.workspaceId).toBe("ws-new");
      expect(mockPrisma.startupProfile.create).toHaveBeenCalledWith({
        data: {
          workspaceId: "ws-new",
          name: "Maya's Startup",
          tagline: "Turn unstructured ideas into a validated 90-day execution plan",
          idea: "Turn unstructured ideas into a validated 90-day execution plan",
          stage: "ideation",
          onboardingCompleted: false,
        },
      });
    });
  });
});
