import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockPrisma, mockCheckRateLimit } = vi.hoisted(() => ({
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
    },
    task: {
      findMany: vi.fn(),
    },
    approvalRequest: {
      findMany: vi.fn(),
    },
    automationRoutine: {
      findMany: vi.fn(),
    },
    automationRun: {
      findMany: vi.fn(),
    },
    chatThread: {
      findFirst: vi.fn(),
    },
    conversation: {
      findMany: vi.fn(),
    },
    leadContact: {
      findMany: vi.fn(),
    },
    customerFeedback: {
      findMany: vi.fn(),
    },
    decision: {
      findMany: vi.fn(),
    },
    marketingCampaign: {
      findMany: vi.fn(),
    },
    launchItem: {
      findMany: vi.fn(),
    },
    investorRecord: {
      findMany: vi.fn(),
    },
    integration: {
      findMany: vi.fn(),
    },
    knowledgeDocument: {
      findMany: vi.fn(),
    },
    memory: {
      findMany: vi.fn(),
    },
    notification: {
      findMany: vi.fn(),
    },
    productFeature: {
      findMany: vi.fn(),
    },
    milestone: {
      findMany: vi.fn(),
    },
    agentExecution: {
      findMany: vi.fn(),
    },
    usageRecord: {
      findMany: vi.fn(),
    },
    artifact: {
      count: vi.fn(),
    },
    taskDependency: {
      findMany: vi.fn(),
    },
    agentConfig: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    roadmap: {
      findMany: vi.fn(),
    },
    skillExecution: {
      findMany: vi.fn(),
    },
    workspace: {
      findUnique: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  mockCheckRateLimit: vi.fn(),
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
import { GET as getApprovals } from "@/app/api/workspaces/[workspaceId]/approvals/route";
import { GET as getAutomations } from "@/app/api/workspaces/[workspaceId]/automations/route";
import { GET as getWorkspaceChat } from "@/app/api/workspaces/[workspaceId]/chat/route";
import { GET as getConversations } from "@/app/api/workspaces/[workspaceId]/conversations/route";
import { GET as getCrm } from "@/app/api/workspaces/[workspaceId]/crm/route";
import { GET as getDecisions } from "@/app/api/workspaces/[workspaceId]/decisions/route";
import { GET as getGrowth } from "@/app/api/workspaces/[workspaceId]/growth/route";
import { GET as getIntegrations } from "@/app/api/workspaces/[workspaceId]/integrations/route";
import { POST as postIntegrationsTest } from "@/app/api/workspaces/[workspaceId]/integrations/test/route";
import { GET as getKnowledge } from "@/app/api/workspaces/[workspaceId]/knowledge/route";
import { GET as getNotifications } from "@/app/api/workspaces/[workspaceId]/notifications/route";
import { GET as getProduct } from "@/app/api/workspaces/[workspaceId]/product/route";
import { GET as getReports } from "@/app/api/workspaces/[workspaceId]/reports/route";
import { GET as getRoadmap } from "@/app/api/workspaces/[workspaceId]/roadmap/route";
import { GET as getSkills } from "@/app/api/workspaces/[workspaceId]/skills/route";
import { GET as getTaskDeps } from "@/app/api/workspaces/[workspaceId]/tasks/dependencies/route";
import { POST as postAgentsExecute } from "@/app/api/workspaces/[workspaceId]/agents/execute/route";
import { POST as postAgentsOrchestrate } from "@/app/api/workspaces/[workspaceId]/agents/orchestrate/route";
import { POST as postIntelligencePlan } from "@/app/api/workspaces/[workspaceId]/intelligence/plan/route";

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
  });
});
