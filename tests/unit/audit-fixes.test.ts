// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    workspaceMember: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    workspace: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    channelIntegration: { findUnique: vi.fn(), upsert: vi.fn() },
    integration: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    startupProfile: { findUnique: vi.fn(), upsert: vi.fn() },
    milestone: { findMany: vi.fn(), update: vi.fn() },
    approvalRequest: { create: vi.fn() },
    pendingAction: { findFirst: vi.fn(), updateMany: vi.fn() },
    rateLimitEntry: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
    auditEvent: { create: vi.fn() },
    project: { findMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    conversation: { findFirst: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({ auth: () => mockAuth() }));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  DEFAULT_MODEL_BY_PROVIDER,
  getDefaultModelId,
  resolveModelIdForProvider,
} from "@/lib/ai/providers";
import { createEmbeddingAdapter, toDeterministicUuid } from "@/lib/ai/vector-memory";
import { computeStartupHealth } from "@/lib/workspace-data/health";
import { authorizeCredentials, TooManyAttemptsSigninError } from "@/lib/auth-credentials";
import { resetInMemoryRateLimits } from "@/lib/rate-limit";
import { PATCH as patchWorkspace } from "@/app/api/workspaces/[workspaceId]/route";
import { POST as postMonitor } from "@/app/api/workspaces/[workspaceId]/monitor/route";
import { GET as getIntegrations } from "@/app/api/workspaces/[workspaceId]/integrations/route";
import { POST as postVerifyKey } from "@/app/api/ai/keys/verify/route";
import { PATCH as patchPendingAction } from "@/app/api/workspaces/[workspaceId]/pending-actions/[actionId]/route";
import { POST as postMember } from "@/app/api/workspaces/[workspaceId]/members/route";
import { POST as postProject } from "@/app/api/workspaces/[workspaceId]/projects/route";
import { GET as getMe } from "@/app/api/me/route";
import { DELETE as deleteConversation } from "@/app/api/workspaces/[workspaceId]/conversations/[conversationId]/route";
import { runProjectMonitor } from "@/lib/monitoring/project-monitor";

describe("Audit Fixes Regression Suite", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resetInMemoryRateLimits();
    process.env = { ...originalEnv };
    delete process.env.AI_ANTHROPIC_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => Promise<unknown>) => fn(mockPrisma)
    );
    mockPrisma.rateLimitEntry.findUnique.mockRejectedValue(new Error("fallback"));
    mockPrisma.auditEvent.create.mockResolvedValue({ id: "audit-1" });
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
  });

  it("uses valid current Anthropic model IDs in @ai-sdk/anthropic v4", () => {
    expect(getDefaultModelId("anthropic")).toBe("claude-haiku-4-5");
    expect(DEFAULT_MODEL_BY_PROVIDER.anthropic).toBe("claude-haiku-4-5");
    expect(resolveModelIdForProvider("anthropic", "claude-3.7-sonnet")).toBe(
      "claude-sonnet-4-5"
    );
    expect(resolveModelIdForProvider("anthropic", "claude-sonnet-4-6")).toBe(
      "claude-sonnet-4-6"
    );
  });

  it("maps CUIDs deterministically to valid UUID strings for Qdrant", () => {
    const id1 = toDeterministicUuid("memory:cm4abc123def456");
    const id2 = toDeterministicUuid("memory:cm4abc123def456");
    expect(id1).toBe(id2);
    expect(id1).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/
    );
  });

  it("routes sk- keys to OpenAI and Gemini keys via x-goog-api-key header (never ?key=)", async () => {
    const fetchSpy = vi.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          embedding: { values: [0.1, 0.2] },
          data: [{ embedding: [0.3, 0.4] }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const openaiAdapter = createEmbeddingAdapter({ apiKey: "sk-test-openai-key" });
    expect(openaiAdapter.provider).toBe("openai");
    await openaiAdapter.embed("hello");
    expect(fetchSpy.mock.calls[0][0]).toBe("https://api.openai.com/v1/embeddings");

    const geminiAdapter = createEmbeddingAdapter({ apiKey: "AIzaTestGeminiKey" });
    expect(geminiAdapter.provider).toBe("gemini");
    await geminiAdapter.embed("hello");
    const geminiUrl = String(fetchSpy.mock.calls[1][0]);
    const geminiInit = fetchSpy.mock.calls[1][1] as RequestInit;
    expect(geminiUrl).toContain("gemini-embedding-001");
    expect(geminiUrl).not.toContain("?key=");
    expect((geminiInit.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "AIzaTestGeminiKey"
    );
  });

  it("does not inflate team_readiness on an empty un-onboarded solo workspace", () => {
    const health = computeStartupHealth({
      onboardingCompleted: false,
      hasProblemStatement: false,
      hasTargetCustomers: false,
      hasBusinessModel: false,
      totalTasks: 0,
      completedTasks: 0,
      blockedTasks: 0,
      overdueTasks: 0,
      milestonesCount: 0,
      completedMilestones: 0,
      intelligenceReportsCount: 0,
      competitorsCount: 0,
      financialRecordsCount: 0,
      leadsCount: 0,
      feedbackCount: 0,
      campaignsCount: 0,
      teamMembersCount: 1,
    });
    const teamDim = health.dimensions.find((d) => d.key === "team_readiness");
    expect(teamDim?.score).toBeNull();
    expect(health.overallScore).toBe(0);
  });

  it("refuses sending monitoring Bearer keys over cleartext HTTP", async () => {
    const res = await runProjectMonitor({
      projectLinks: { monitoringHealthEndpoint: "http://example.com/health" },
      monitoringApiKey: "secret-monitor-key",
    });
    expect(res.healthEndpoint?.reachable).toBe(false);
    expect(res.healthEndpoint?.error).toContain("https://");
  });

  it("blocks EDITOR from modifying integration credentials or monitor secrets", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u-editor", email: "editor@acme.ai", name: "Editor" },
    });
    mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "EDITOR" });

    const wsRes = await patchWorkspace(
      new Request("http://localhost/api/workspaces/ws-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integrations: { telegramEnabled: true } }),
      }),
      { params: Promise.resolve({ workspaceId: "ws-1" }) }
    );
    expect(wsRes.status).toBe(403);

    const monRes = await postMonitor(
      new Request("http://localhost/api/workspaces/ws-1/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          githubAccessToken: "ghp_secretToken123456",
          runCheck: false,
        }),
      }),
      { params: Promise.resolve({ workspaceId: "ws-1" }) }
    );
    expect(monRes.status).toBe(403);
  });

  it("blocks VIEWER from verifying stored workspace AI keys", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u-viewer", email: "viewer@acme.ai", name: "Viewer" },
    });
    mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "VIEWER" });

    const res = await postVerifyKey(
      new Request("http://localhost/api/ai/keys/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google", workspaceId: "ws-1" }),
      })
    );
    expect(res.status).toBe(403);
  });

  it("strips *Encrypted keys from GET /integrations configJson responses", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u-viewer", email: "viewer@acme.ai", name: "Viewer" },
    });
    mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "VIEWER" });
    mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);
    mockPrisma.integration.findMany.mockResolvedValue([
      {
        id: "int-gh",
        provider: "GITHUB",
        status: "CONNECTED",
        configJson: {
          repoUrl: "https://github.com/org/repo",
          monitoringApiKeyEncrypted: "enc:v1:abc:def:ghi",
        },
        scopesJson: [],
        lastVerifiedAt: null,
        lastError: null,
        updatedAt: new Date(),
      },
    ]);

    const res = await getIntegrations(
      new Request("http://localhost/api/workspaces/ws-1/integrations"),
      { params: Promise.resolve({ workspaceId: "ws-1" }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(JSON.stringify(json)).not.toContain("enc:v1:abc:def:ghi");
    expect(json.integrations[0].configJson.hasMonitoringApiKey).toBe(true);
    expect(json.integrations[0].configJson.repoUrl).toBe("https://github.com/org/repo");
  });

  it("rejects unsupported outbound_email pending actions honestly instead of faking approval", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u-owner", email: "owner@acme.ai", name: "Owner" },
    });
    mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
    mockPrisma.pendingAction.findFirst.mockResolvedValue({
      id: "pa-1",
      workspaceId: "ws-1",
      agentId: "pulse",
      actionType: "outbound_email",
      title: "Send cold pitch",
      description: "Pitch email body",
      payload: {},
      status: "pending",
      requestedAt: new Date(),
    });
    mockPrisma.pendingAction.updateMany.mockResolvedValue({ count: 1 });

    const res = await patchPendingAction(
      new Request("http://localhost/api/workspaces/ws-1/pending-actions/pa-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      }),
      { params: Promise.resolve({ workspaceId: "ws-1", actionId: "pa-1" }) }
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("outbound_email");
  });

  it("rate-limits repeated credentials sign-in attempts per normalized email", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) {
      const res = await authorizeCredentials({
        email: "Founder@Acme.AI",
        password: "wrong-password-123",
      });
      expect(res).toBeNull();
    }
    await expect(
      authorizeCredentials({
        email: "  founder@acme.ai  ",
        password: "wrong-password-123",
      })
    ).rejects.toBeInstanceOf(TooManyAttemptsSigninError);
  });

  it("enforces auth on /api/me, /members, /projects, and /conversations/[id]", async () => {
    mockAuth.mockResolvedValue(null);
    expect((await getMe()).status).toBe(401);
    expect(
      (
        await postMember(
          new Request("http://localhost/api/workspaces/ws-1/members", {
            method: "POST",
            body: JSON.stringify({ email: "a@b.com", role: "EDITOR" }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postProject(
          new Request("http://localhost/api/workspaces/ws-1/projects", {
            method: "POST",
            body: JSON.stringify({ name: "MVP" }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await deleteConversation(
          new Request("http://localhost/api/workspaces/ws-1/conversations/c1", {
            method: "DELETE",
          }),
          { params: Promise.resolve({ workspaceId: "ws-1", conversationId: "c1" }) }
        )
      ).status
    ).toBe(401);
  });
});
