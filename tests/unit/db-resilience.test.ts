import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockPrisma, mockCheckRateLimit, mockGenerateStructuredAI } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    workspaceMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    channelIntegration: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    approvalRequest: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    automationRoutine: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    automationRun: {
      findMany: vi.fn(),
    },
    chatThread: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
    conversation: {
      findMany: vi.fn(),
    },
    leadContact: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    customerFeedback: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    decision: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    marketingCampaign: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    launchItem: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    investorRecord: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    integration: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    knowledgeDocument: {
      findMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    memory: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    notification: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    productFeature: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    milestone: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    agentExecution: {
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    agentExecutionLog: {
      create: vi.fn(),
    },
    usageRecord: {
      findMany: vi.fn(),
    },
    artifact: {
      count: vi.fn(),
      create: vi.fn(),
    },
    taskDependency: {
      findMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    agentConfig: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      createMany: vi.fn(),
    },
    roadmap: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    skillExecution: {
      findMany: vi.fn(),
    },
    workspace: {
      findUnique: vi.fn(),
    },
    startupProfile: {
      findUnique: vi.fn(),
    },
    founderProfile: {
      findUnique: vi.fn(),
    },
    orgKnowledge: {
      findUnique: vi.fn(),
    },
    aiClone: {
      findUnique: vi.fn(),
    },
    auditEvent: {
      create: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  mockCheckRateLimit: vi.fn(),
  mockGenerateStructuredAI: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: (...args: unknown[]) => mockAuth(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/ai/providers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/providers")>();
  return {
    ...actual,
    generateStructuredAI: (
      ...args: Parameters<typeof actual.generateStructuredAI>
    ) => mockGenerateStructuredAI(...args),
  };
});

import {
  DatabaseUnavailableSigninError,
  authorizeCredentials,
} from "@/lib/auth-credentials";
import {
  DATABASE_UNAVAILABLE_CODE,
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
} from "@/lib/db-errors";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { GET as getWorkspaces } from "@/app/api/workspaces/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getAiKeys } from "@/app/api/ai/keys/route";
import { POST as postRegister } from "@/app/api/auth/register/route";
import { POST as postTask } from "@/app/api/workspaces/[workspaceId]/tasks/route";
import {
  GET as getApprovals,
  POST as postApprovals,
  PATCH as patchApprovals,
} from "@/app/api/workspaces/[workspaceId]/approvals/route";
import {
  GET as getAutomations,
  POST as postAutomations,
  PATCH as patchAutomations,
} from "@/app/api/workspaces/[workspaceId]/automations/route";
import {
  GET as getWorkspaceChat,
  DELETE as deleteWorkspaceChat,
} from "@/app/api/workspaces/[workspaceId]/chat/route";
import { GET as getConversations } from "@/app/api/workspaces/[workspaceId]/conversations/route";
import {
  GET as getCrm,
  POST as postCrm,
  PATCH as patchCrm,
} from "@/app/api/workspaces/[workspaceId]/crm/route";
import {
  GET as getDecisions,
  POST as postDecisions,
  PATCH as patchDecisions,
} from "@/app/api/workspaces/[workspaceId]/decisions/route";
import {
  GET as getGrowth,
  POST as postGrowth,
  PATCH as patchGrowth,
} from "@/app/api/workspaces/[workspaceId]/growth/route";
import {
  GET as getIntegrations,
  PUT as putIntegrations,
  POST as postIntegrations,
  DELETE as deleteIntegrations,
} from "@/app/api/workspaces/[workspaceId]/integrations/route";
import { POST as postIntegrationsTest } from "@/app/api/workspaces/[workspaceId]/integrations/test/route";
import {
  GET as getKnowledge,
  POST as postKnowledge,
  DELETE as deleteKnowledge,
} from "@/app/api/workspaces/[workspaceId]/knowledge/route";
import {
  GET as getNotifications,
  PATCH as patchNotifications,
} from "@/app/api/workspaces/[workspaceId]/notifications/route";
import {
  GET as getProduct,
  POST as postProduct,
  PATCH as patchProduct,
  DELETE as deleteProduct,
} from "@/app/api/workspaces/[workspaceId]/product/route";
import { GET as getReports } from "@/app/api/workspaces/[workspaceId]/reports/route";
import {
  GET as getRoadmap,
  POST as postRoadmap,
} from "@/app/api/workspaces/[workspaceId]/roadmap/route";
import { GET as getSkills } from "@/app/api/workspaces/[workspaceId]/skills/route";
import {
  GET as getTaskDeps,
  POST as postTaskDeps,
  DELETE as deleteTaskDeps,
} from "@/app/api/workspaces/[workspaceId]/tasks/dependencies/route";
import { POST as postAgentsExecute } from "@/app/api/workspaces/[workspaceId]/agents/execute/route";
import { POST as postAgentsOrchestrate } from "@/app/api/workspaces/[workspaceId]/agents/orchestrate/route";
import { POST as postIntelligencePlan } from "@/app/api/workspaces/[workspaceId]/intelligence/plan/route";
import { encryptSecret } from "@/lib/crypto";

describe("database connectivity resilience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 9,
      resetAt: new Date(Date.now() + 60_000),
    });
  });

  describe("isDatabaseUnavailableError", () => {
    it("detects Prisma initialization errors, connectivity codes, and socket errors", () => {
      const initErr = Object.assign(
        new Error("Can't reach database server at `127.0.0.1:5432`"),
        { name: "PrismaClientInitializationError" }
      );
      expect(isDatabaseUnavailableError(initErr)).toBe(true);
      expect(isDatabaseUnavailableError({ code: "P1001" })).toBe(true);
      expect(isDatabaseUnavailableError({ code: "P1017" })).toBe(true);
      expect(
        isDatabaseUnavailableError(new Error("connect ECONNREFUSED 127.0.0.1:5432"))
      ).toBe(true);
      expect(
        isDatabaseUnavailableError({
          message: "Outer wrapper",
          cause: new Error("Connection terminated unexpectedly"),
        })
      ).toBe(true);
    });

    it("does not misclassify unique constraint or generic domain errors as DB outages", () => {
      expect(isDatabaseUnavailableError({ code: "P2002" })).toBe(false);
      expect(isDatabaseUnavailableError(new Error("Validation failed"))).toBe(false);
      expect(isDatabaseUnavailableError(null)).toBe(false);
    });

    it("builds a consistent HTTP 503 JSON response", async () => {
      const res = databaseUnavailableResponse();
      const body = await res.json();
      expect(res.status).toBe(503);
      expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      expect(body.error).toMatch(/unavailable/i);
    });
  });

  describe("requireWorkspaceAccess & route handlers", () => {
    it("returns 503 DATABASE_UNAVAILABLE when membership lookup fails due to offline Postgres", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", email: "f@example.com" } });
      mockPrisma.workspaceMember.findUnique.mockRejectedValue(
        Object.assign(new Error("Can't reach database server at `127.0.0.1:5432`"), {
          name: "PrismaClientInitializationError",
        })
      );

      const access = await requireWorkspaceAccess("ws-1", "VIEWER");
      expect(access.ok).toBe(false);
      if (!access.ok) {
        const body = await access.response.json();
        expect(access.response.status).toBe(503);
        expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      }
    });

    it("preserves 403 Forbidden when DB is online and membership does not exist", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue(null);

      const access = await requireWorkspaceAccess("ws-1", "VIEWER");
      expect(access.ok).toBe(false);
      if (!access.ok) {
        expect(access.response.status).toBe(403);
      }
    });

    it("returns 503 DATABASE_UNAVAILABLE from GET /api/workspaces when Postgres is down", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findMany.mockRejectedValue({
        code: "P1001",
        message: "Can't reach database server",
      });

      const res = await getWorkspaces();
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
    });

    it("returns 503 DATABASE_UNAVAILABLE from POST /api/auth/register when Postgres is down", async () => {
      mockPrisma.user.findUnique.mockRejectedValue(
        Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
          name: "PrismaClientInitializationError",
        })
      );

      const res = await postRegister(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Ada Founder",
            email: "ada@example.com",
            password: "StrongPassword123!",
          }),
        })
      );
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      expect(body.error).toMatch(/demo mode/i);
    });

    it("reports database health for ?check=db and enforces 503 only when ?strict=1", async () => {
      mockPrisma.$queryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
      const healthyRes = await getHealth(
        new Request("http://localhost/api/health?check=db")
      );
      const healthyBody = await healthyRes.json();
      expect(healthyRes.status).toBe(200);
      expect(healthyBody.status).toBe("ok");
      expect(healthyBody.database).toBe("connected");
      expect(healthyBody.mode).toBe("full-stack");

      mockPrisma.$queryRaw.mockRejectedValueOnce(new Error("ECONNREFUSED"));
      const degradedRes = await getHealth(
        new Request("http://localhost/api/health?check=db")
      );
      const degradedBody = await degradedRes.json();
      expect(degradedRes.status).toBe(200);
      expect(degradedBody.status).toBe("degraded");
      expect(degradedBody.database).toBe("unavailable");
      expect(degradedBody.mode).toBe("demo-fallback");

      mockPrisma.$queryRaw.mockRejectedValueOnce(new Error("ECONNREFUSED"));
      const strictRes = await getHealth(
        new Request("http://localhost/api/health?check=db&strict=1")
      );
      expect(strictRes.status).toBe(503);
    });

    it("throws DatabaseUnavailableSigninError from authorizeCredentials when Postgres is offline", async () => {
      mockPrisma.user.findUnique.mockRejectedValueOnce(
        Object.assign(new Error("Can't reach database server at `127.0.0.1:5432`"), {
          name: "PrismaClientInitializationError",
        })
      );

      await expect(
        authorizeCredentials({
          email: "founder@example.com",
          password: "StrongPassword123!",
        })
      ).rejects.toMatchObject({
        name: "DatabaseUnavailableSigninError",
        code: "database_unavailable",
      });

      const errInstance = new DatabaseUnavailableSigninError();
      expect(errInstance.code).toBe("database_unavailable");
    });

    it("returns 503 DATABASE_UNAVAILABLE from downstream workspace/BYOK queries if Postgres drops after auth check", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.$transaction.mockRejectedValueOnce(
        Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
          name: "PrismaClientInitializationError",
        })
      );

      const taskRes = await postTask(
        new Request("http://localhost/api/workspaces/ws-1/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Ship offline guard",
            status: "todo",
            priority: "high",
            category: "product",
            dueDate: "This Week",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const taskBody = await taskRes.json();
      expect(taskRes.status).toBe(503);
      expect(taskBody.code).toBe(DATABASE_UNAVAILABLE_CODE);

      mockPrisma.channelIntegration.findUnique.mockRejectedValueOnce({
        code: "P1001",
        message: "Can't reach database server",
      });

      const keysRes = await getAiKeys(
        new Request("http://localhost/api/ai/keys?workspaceId=ws-1")
      );
      const keysBody = await keysRes.json();
      expect(keysRes.status).toBe(503);
      expect(keysBody.code).toBe(DATABASE_UNAVAILABLE_CODE);
    });

    it("returns 503 DATABASE_UNAVAILABLE from all secondary workspace routes when Postgres drops after auth check", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });

      const offlineErr = Object.assign(
        new Error("Can't reach database server at `127.0.0.1:5432`"),
        { name: "PrismaClientInitializationError", code: "P1001" }
      );

      mockPrisma.approvalRequest.findMany.mockRejectedValue(offlineErr);
      mockPrisma.automationRoutine.findMany.mockRejectedValue(offlineErr);
      mockPrisma.automationRun.findMany.mockRejectedValue(offlineErr);
      mockPrisma.chatThread.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.conversation.findMany.mockRejectedValue(offlineErr);
      mockPrisma.leadContact.findMany.mockRejectedValue(offlineErr);
      mockPrisma.customerFeedback.findMany.mockRejectedValue(offlineErr);
      mockPrisma.decision.findMany.mockRejectedValue(offlineErr);
      mockPrisma.marketingCampaign.findMany.mockRejectedValue(offlineErr);
      mockPrisma.launchItem.findMany.mockRejectedValue(offlineErr);
      mockPrisma.investorRecord.findMany.mockRejectedValue(offlineErr);
      mockPrisma.channelIntegration.findUnique.mockRejectedValue(offlineErr);
      mockPrisma.integration.findMany.mockRejectedValue(offlineErr);
      mockPrisma.knowledgeDocument.findMany.mockRejectedValue(offlineErr);
      mockPrisma.memory.findMany.mockRejectedValue(offlineErr);
      mockPrisma.notification.findMany.mockRejectedValue(offlineErr);
      mockPrisma.productFeature.findMany.mockRejectedValue(offlineErr);
      mockPrisma.task.findMany.mockRejectedValue(offlineErr);
      mockPrisma.milestone.findMany.mockRejectedValue(offlineErr);
      mockPrisma.agentExecution.findMany.mockRejectedValue(offlineErr);
      mockPrisma.usageRecord.findMany.mockRejectedValue(offlineErr);
      mockPrisma.artifact.count.mockRejectedValue(offlineErr);
      mockPrisma.taskDependency.findMany.mockRejectedValue(offlineErr);
      mockPrisma.agentConfig.findMany.mockRejectedValue(offlineErr);
      mockPrisma.roadmap.findMany.mockRejectedValue(offlineErr);
      mockPrisma.skillExecution.findMany.mockRejectedValue(offlineErr);
      mockPrisma.workspace.findUnique.mockRejectedValue(offlineErr);

      const ctx = { params: Promise.resolve({ workspaceId: "ws-1" }) };

      const getResponses = await Promise.all([
        getApprovals(new Request("http://localhost/api/workspaces/ws-1/approvals"), ctx),
        getAutomations(new Request("http://localhost/api/workspaces/ws-1/automations"), ctx),
        getWorkspaceChat(new Request("http://localhost/api/workspaces/ws-1/chat"), ctx),
        getConversations(new Request("http://localhost/api/workspaces/ws-1/conversations"), ctx),
        getCrm(new Request("http://localhost/api/workspaces/ws-1/crm"), ctx),
        getDecisions(new Request("http://localhost/api/workspaces/ws-1/decisions"), ctx),
        getGrowth(new Request("http://localhost/api/workspaces/ws-1/growth"), ctx),
        getIntegrations(new Request("http://localhost/api/workspaces/ws-1/integrations"), ctx),
        getKnowledge(new Request("http://localhost/api/workspaces/ws-1/knowledge"), ctx),
        getNotifications(new Request("http://localhost/api/workspaces/ws-1/notifications"), ctx),
        getProduct(new Request("http://localhost/api/workspaces/ws-1/product"), ctx),
        getReports(new Request("http://localhost/api/workspaces/ws-1/reports"), ctx),
        getRoadmap(new Request("http://localhost/api/workspaces/ws-1/roadmap"), ctx),
        getSkills(new Request("http://localhost/api/workspaces/ws-1/skills"), ctx),
        getTaskDeps(new Request("http://localhost/api/workspaces/ws-1/tasks/dependencies"), ctx),
      ]);

      for (const res of getResponses) {
        expect(res.status).toBe(503);
        const body = await res.json();
        expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      }

      const postResponses = await Promise.all([
        postIntegrationsTest(
          new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ channel: "discord" }),
          }),
          ctx
        ),
        postAgentsExecute(
          new Request("http://localhost/api/workspaces/ws-1/agents/execute", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ agentId: "anu" }),
          }),
          ctx
        ),
        postAgentsOrchestrate(
          new Request("http://localhost/api/workspaces/ws-1/agents/orchestrate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ objective: "Launch GTM plan" }),
          }),
          ctx
        ),
        postIntelligencePlan(
          new Request("http://localhost/api/workspaces/ws-1/intelligence/plan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ focusArea: "pricing" }),
          }),
          ctx
        ),
      ]);

      for (const res of postResponses) {
        expect(res.status).toBe(503);
        const body = await res.json();
        expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      }
    });

    it("returns 503 DATABASE_UNAVAILABLE from POST/PUT/PATCH/DELETE mutations across secondary workspace routes when Postgres drops", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      process.env.ENCRYPTION_KEY =
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

      const offlineErr = Object.assign(
        new Error("Can't reach database server at `127.0.0.1:5432`"),
        { name: "PrismaClientInitializationError", code: "P1001" }
      );

      mockPrisma.approvalRequest.create.mockRejectedValue(offlineErr);
      mockPrisma.approvalRequest.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.automationRoutine.create.mockRejectedValue(offlineErr);
      mockPrisma.automationRoutine.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.chatThread.deleteMany.mockRejectedValue(offlineErr);
      mockPrisma.leadContact.create.mockRejectedValue(offlineErr);
      mockPrisma.leadContact.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.customerFeedback.create.mockRejectedValue(offlineErr);
      mockPrisma.productFeature.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.decision.create.mockRejectedValue(offlineErr);
      mockPrisma.decision.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.marketingCampaign.create.mockRejectedValue(offlineErr);
      mockPrisma.launchItem.create.mockRejectedValue(offlineErr);
      mockPrisma.launchItem.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.investorRecord.create.mockRejectedValue(offlineErr);
      mockPrisma.channelIntegration.findUnique.mockRejectedValue(offlineErr);
      mockPrisma.integration.upsert.mockRejectedValue(offlineErr);
      mockPrisma.integration.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.knowledgeDocument.create.mockRejectedValue(offlineErr);
      mockPrisma.knowledgeDocument.deleteMany.mockRejectedValue(offlineErr);
      mockPrisma.memory.create.mockRejectedValue(offlineErr);
      mockPrisma.memory.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.notification.updateMany.mockRejectedValue(offlineErr);
      mockPrisma.productFeature.create.mockRejectedValue(offlineErr);
      mockPrisma.productFeature.deleteMany.mockRejectedValue(offlineErr);
      mockPrisma.roadmap.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.task.findFirst.mockRejectedValue(offlineErr);
      mockPrisma.taskDependency.deleteMany.mockRejectedValue(offlineErr);

      const ctx = { params: Promise.resolve({ workspaceId: "ws-1" }) };
      const jsonInit = (method: string, payload: unknown): RequestInit => ({
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const mutationChecks: Array<[string, Promise<Response>]> = [
        [
          "POST approvals",
          postApprovals(
            new Request(
              "http://localhost/api/workspaces/ws-1/approvals",
              jsonInit("POST", {
                actionType: "discord_webhook",
                target: "#launches",
                reason: "Announce beta",
              })
            ),
            ctx
          ),
        ],
        [
          "PATCH approvals",
          patchApprovals(
            new Request(
              "http://localhost/api/workspaces/ws-1/approvals",
              jsonInit("PATCH", { id: "apr-1", decision: "REJECTED" })
            ),
            ctx
          ),
        ],
        [
          "POST automations",
          postAutomations(
            new Request(
              "http://localhost/api/workspaces/ws-1/automations",
              jsonInit("POST", { name: "Daily Check" })
            ),
            ctx
          ),
        ],
        [
          "PATCH automations",
          patchAutomations(
            new Request(
              "http://localhost/api/workspaces/ws-1/automations",
              jsonInit("PATCH", { id: "auto-1", enabled: false })
            ),
            ctx
          ),
        ],
        [
          "DELETE chat",
          deleteWorkspaceChat(
            new Request("http://localhost/api/workspaces/ws-1/chat?agentId=anu", {
              method: "DELETE",
            }),
            ctx
          ),
        ],
        [
          "POST crm lead",
          postCrm(
            new Request(
              "http://localhost/api/workspaces/ws-1/crm",
              jsonInit("POST", { kind: "lead", name: "Acme Corp" })
            ),
            ctx
          ),
        ],
        [
          "POST crm feedback",
          postCrm(
            new Request(
              "http://localhost/api/workspaces/ws-1/crm",
              jsonInit("POST", {
                kind: "feedback",
                title: "Need SSO",
                content: "Enterprise buyers ask for SAML",
                linkedFeatureId: "feat-1",
              })
            ),
            ctx
          ),
        ],
        [
          "PATCH crm",
          patchCrm(
            new Request(
              "http://localhost/api/workspaces/ws-1/crm",
              jsonInit("PATCH", { id: "lead-1", stage: "QUALIFIED" })
            ),
            ctx
          ),
        ],
        [
          "POST decisions",
          postDecisions(
            new Request(
              "http://localhost/api/workspaces/ws-1/decisions",
              jsonInit("POST", {
                title: "Price at $49/mo",
                description: "Align with B2B SaaS tier",
              })
            ),
            ctx
          ),
        ],
        [
          "PATCH decisions",
          patchDecisions(
            new Request(
              "http://localhost/api/workspaces/ws-1/decisions",
              jsonInit("PATCH", { id: "dec-1", status: "APPROVED" })
            ),
            ctx
          ),
        ],
        [
          "POST growth campaign",
          postGrowth(
            new Request(
              "http://localhost/api/workspaces/ws-1/growth",
              jsonInit("POST", {
                entity: "campaign",
                name: "Launch Week",
                channel: "twitter",
              })
            ),
            ctx
          ),
        ],
        [
          "POST growth launch",
          postGrowth(
            new Request(
              "http://localhost/api/workspaces/ws-1/growth",
              jsonInit("POST", {
                entity: "launch",
                title: "Publish changelog",
              })
            ),
            ctx
          ),
        ],
        [
          "POST growth investor",
          postGrowth(
            new Request(
              "http://localhost/api/workspaces/ws-1/growth",
              jsonInit("POST", {
                entity: "investor",
                name: "Seed Fund",
              })
            ),
            ctx
          ),
        ],
        [
          "PATCH growth",
          patchGrowth(
            new Request(
              "http://localhost/api/workspaces/ws-1/growth",
              jsonInit("PATCH", { entity: "launch", id: "lnch-1", status: "done" })
            ),
            ctx
          ),
        ],
        [
          "PUT integrations",
          putIntegrations(
            new Request(
              "http://localhost/api/workspaces/ws-1/integrations",
              jsonInit("PUT", { discordEnabled: true })
            ),
            ctx
          ),
        ],
        [
          "POST integrations",
          postIntegrations(
            new Request(
              "http://localhost/api/workspaces/ws-1/integrations",
              jsonInit("POST", {
                provider: "DISCORD",
                secret: "https://discord.com/api/webhooks/123456/abcdef123456",
              })
            ),
            ctx
          ),
        ],
        [
          "DELETE integrations",
          deleteIntegrations(
            new Request(
              "http://localhost/api/workspaces/ws-1/integrations?provider=DISCORD",
              { method: "DELETE" }
            ),
            ctx
          ),
        ],
        [
          "POST knowledge document",
          postKnowledge(
            new Request(
              "http://localhost/api/workspaces/ws-1/knowledge",
              jsonInit("POST", {
                kind: "document",
                title: "ICP Brief",
                content: "Seed-stage SaaS founders",
              })
            ),
            ctx
          ),
        ],
        [
          "POST knowledge memory",
          postKnowledge(
            new Request(
              "http://localhost/api/workspaces/ws-1/knowledge",
              jsonInit("POST", {
                kind: "memory",
                content: "Design partners want SOC2 readiness",
              })
            ),
            ctx
          ),
        ],
        [
          "DELETE knowledge document",
          deleteKnowledge(
            new Request(
              "http://localhost/api/workspaces/ws-1/knowledge?id=doc-1&kind=document",
              { method: "DELETE" }
            ),
            ctx
          ),
        ],
        [
          "DELETE knowledge memory",
          deleteKnowledge(
            new Request(
              "http://localhost/api/workspaces/ws-1/knowledge?id=mem-1&kind=memory",
              { method: "DELETE" }
            ),
            ctx
          ),
        ],
        [
          "PATCH notifications",
          patchNotifications(
            new Request(
              "http://localhost/api/workspaces/ws-1/notifications",
              jsonInit("PATCH", { markAllRead: true })
            ),
            ctx
          ),
        ],
        [
          "POST product",
          postProduct(
            new Request(
              "http://localhost/api/workspaces/ws-1/product",
              jsonInit("POST", { title: "Audit Trail" })
            ),
            ctx
          ),
        ],
        [
          "PATCH product",
          patchProduct(
            new Request(
              "http://localhost/api/workspaces/ws-1/product",
              jsonInit("PATCH", { id: "feat-1", status: "COMPLETED" })
            ),
            ctx
          ),
        ],
        [
          "DELETE product",
          deleteProduct(
            new Request("http://localhost/api/workspaces/ws-1/product?id=feat-1", {
              method: "DELETE",
            }),
            ctx
          ),
        ],
        [
          "POST roadmap",
          postRoadmap(
            new Request(
              "http://localhost/api/workspaces/ws-1/roadmap",
              jsonInit("POST", {
                monthNumber: 1,
                title: "First 5 paying pilots",
                targetDate: "2027-02-01",
              })
            ),
            ctx
          ),
        ],
        [
          "POST tasks/dependencies",
          postTaskDeps(
            new Request(
              "http://localhost/api/workspaces/ws-1/tasks/dependencies",
              jsonInit("POST", {
                predecessorId: "task-1",
                successorId: "task-2",
              })
            ),
            ctx
          ),
        ],
        [
          "DELETE tasks/dependencies",
          deleteTaskDeps(
            new Request(
              "http://localhost/api/workspaces/ws-1/tasks/dependencies?id=dep-1",
              { method: "DELETE" }
            ),
            ctx
          ),
        ],
      ];

      for (const [label, promise] of mutationChecks) {
        const res = await promise;
        const body = await res.json();
        expect({ label, status: res.status, code: body.code }).toEqual({
          label,
          status: 503,
          code: DATABASE_UNAVAILABLE_CODE,
        });
      }
    });

    it("handles approvals PATCH mid-flight DB drop cleanly and never misclassifies external webhook network failures as 503", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      process.env.ENCRYPTION_KEY =
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

      const encryptedWebhook = encryptSecret(
        "https://discord.com/api/webhooks/123456/abcdef123456"
      );

      mockPrisma.approvalRequest.findFirst.mockResolvedValue({
        id: "apr-1",
        workspaceId: "ws-1",
        status: "PENDING",
        actionType: "discord_webhook",
        target: "#launches",
        reason: "Ship v1",
        payloadJson: { message: "v1 live" },
      });
      mockPrisma.approvalRequest.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.integration.findUnique.mockResolvedValue({
        status: "CONNECTED",
        encryptedSecret: encryptedWebhook,
        configJson: {},
      });

      const originalFetch = globalThis.fetch;
      try {
        // Case 1: External webhook network failure (ECONNREFUSED) must NOT trigger 503 DATABASE_UNAVAILABLE
        globalThis.fetch = vi.fn().mockRejectedValueOnce(
          Object.assign(new TypeError("fetch failed"), {
            cause: Object.assign(new Error("connect ECONNREFUSED 162.159.135.232:443"), {
              code: "ECONNREFUSED",
            }),
          })
        ) as unknown as typeof fetch;
        mockPrisma.approvalRequest.update.mockResolvedValueOnce({
          id: "apr-1",
          actionType: "discord_webhook",
          status: "FAILED",
        });

        const ctx = { params: Promise.resolve({ workspaceId: "ws-1" }) };
        const networkFailRes = await patchApprovals(
          new Request("http://localhost/api/workspaces/ws-1/approvals", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: "apr-1", decision: "APPROVED" }),
          }),
          ctx
        );
        const networkFailBody = await networkFailRes.json();
        expect(networkFailRes.status).toBe(200);
        expect(networkFailBody.action.status).toBe("FAILED");
        expect(networkFailBody.dispatchResult.ok).toBe(false);

        // Case 2: External webhook succeeds, then PostgreSQL drops before final approvalRequest.update
        globalThis.fetch = vi.fn().mockResolvedValueOnce(
          new Response(null, { status: 204 })
        ) as unknown as typeof fetch;
        mockPrisma.approvalRequest.update.mockRejectedValueOnce(
          Object.assign(new Error("Connection terminated unexpectedly"), {
            code: "P1017",
          })
        );

        const dbDropRes = await patchApprovals(
          new Request("http://localhost/api/workspaces/ws-1/approvals", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: "apr-1", decision: "APPROVED" }),
          }),
          ctx
        );
        const dbDropBody = await dbDropRes.json();
        expect(dbDropRes.status).toBe(503);
        expect(dbDropBody.code).toBe(DATABASE_UNAVAILABLE_CODE);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("propagates mid-flight DB outage from executeAgent in orchestrate without attempting futile failure-log writes", async () => {
      mockAuth.mockResolvedValue({ user: { id: "user-1", name: "Founder" } });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.agentConfig.findMany.mockResolvedValue([
        { agentKey: "ALEX" },
        { agentKey: "SCOUT" },
        { agentKey: "NEXUS" },
        { agentKey: "FINN" },
        { agentKey: "PULSE" },
        { agentKey: "LEGALIS" },
      ]);
      mockPrisma.agentConfig.findUnique.mockResolvedValue({
        id: "cfg-1",
        workspaceId: "ws-1",
        agentKey: "ALEX",
        displayName: "Anu",
        department: "strategy",
        systemPrompt: "Be concise.",
        enabled: true,
      });
      mockPrisma.agentExecution.create.mockResolvedValue({ id: "exec-1" });
      mockPrisma.agentExecutionLog.create.mockResolvedValue({ id: "log-1" });
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        name: "Acme",
        tagline: "Fast",
        stage: "validation",
        targetMarket: "Founders",
        currentWeeklyGoal: "Ship",
      });
      mockPrisma.startupProfile.findUnique.mockResolvedValue(null);
      mockPrisma.orgKnowledge.findUnique.mockResolvedValue(null);
      mockPrisma.aiClone.findUnique.mockResolvedValue(null);
      mockPrisma.milestone.findMany.mockResolvedValue([]);
      mockPrisma.task.findMany.mockResolvedValue([]);
      mockPrisma.decision.findMany.mockResolvedValue([]);
      mockPrisma.memory.findMany.mockResolvedValue([]);
      mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);

      mockGenerateStructuredAI.mockResolvedValueOnce({
        provider: "google",
        model: "gemini-2.5-flash",
        promptTokens: 100,
        completionTokens: 50,
        estimatedCostUsd: 0.001,
        object: {
          headline: "Sprint Focus",
          executiveSummary: "Validate pricing",
          evidenceUsed: ["Workspace stage"],
          assumptions: ["Buyers pay monthly"],
          deliverableTitle: "Pricing Brief",
          deliverableMarkdown: "## Plan",
          recommendedTasks: [],
          proposedExternalActions: [],
          confidenceNote: "Initial",
        },
      });

      mockPrisma.artifact.create.mockRejectedValueOnce(
        Object.assign(new Error("Can't reach database server"), {
          name: "PrismaClientInitializationError",
          code: "P1001",
        })
      );

      const res = await postAgentsOrchestrate(
        new Request("http://localhost/api/workspaces/ws-1/agents/orchestrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            objective: "Launch GTM plan",
            agents: ["ALEX"],
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.code).toBe(DATABASE_UNAVAILABLE_CODE);
      expect(mockPrisma.agentExecution.update).not.toHaveBeenCalled();
      expect(mockPrisma.agentExecutionLog.create).toHaveBeenCalledTimes(1);
    });
  });
});
