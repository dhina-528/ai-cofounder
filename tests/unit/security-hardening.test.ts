// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntegrationProvider } from "@prisma/client";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    workspaceMember: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    workspace: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    milestone: {
      create: vi.fn(),
      createMany: vi.fn(),
    },
    agent: {
      createMany: vi.fn(),
    },
    aiClone: {
      create: vi.fn(),
    },
    orgKnowledge: {
      create: vi.fn(),
    },
    channelIntegration: {
      findUnique: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
    integration: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    roadmap: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    productFeature: {
      findFirst: vi.fn(),
    },
    customerFeedback: {
      create: vi.fn(),
    },
    chatThread: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    chatMessageRecord: {
      createMany: vi.fn(),
    },
    rateLimitEntry: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as postIntelligence } from "@/app/api/workspaces/[workspaceId]/intelligence/route";
import {
  POST as postIntegration,
  PUT as putChannelIntegration,
} from "@/app/api/workspaces/[workspaceId]/integrations/route";
import { POST as postIntegrationTest } from "@/app/api/workspaces/[workspaceId]/integrations/test/route";
import { PATCH as patchWorkspace } from "@/app/api/workspaces/[workspaceId]/route";
import { POST as postRegister } from "@/app/api/auth/register/route";
import { POST as postChat } from "@/app/api/chat/route";
import { POST as postRoadmapMilestone } from "@/app/api/workspaces/[workspaceId]/roadmap/route";
import { POST as postCrm } from "@/app/api/workspaces/[workspaceId]/crm/route";
import { dispatchIntegrationAction } from "@/lib/integrations/dispatch";
import {
  dispatchDiscordMessage,
  dispatchTelegramMessage,
} from "@/lib/channels/dispatcher";
import { sendDiscordWebhook, sendTelegramMessage } from "@/lib/integrations/channels";
import { encryptSecret, safeDecryptSecret } from "@/lib/crypto";
import { resetInMemoryRateLimits } from "@/lib/rate-limit";

const VALID_DISCORD_WEBHOOK =
  "https://discord.com/api/webhooks/123456789012345678/AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789";
const VALID_TELEGRAM_TOKEN =
  "123456789:AAH_abcdefghijklmnopqrstuvwxyz012345";
const VALID_TELEGRAM_CHAT_ID = "-1001234567890";
const TEST_ENCRYPTION_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_ENCRYPTION_KEY =
  "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

describe("Stage 6 Security Hardening Regression Suite", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resetInMemoryRateLimits();
    process.env = { ...originalEnv };
    process.env.ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    // Make DB rateLimitEntry reject cleanly only when explicitly testing fallback,
    // or default to an in-transaction counter that delegates to in-memory limiter via catch:
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => Promise<unknown>) => fn(mockPrisma)
    );
    mockPrisma.rateLimitEntry.findUnique.mockRejectedValue(
      new Error("No live DB for unit test rateLimit")
    );
    mockPrisma.auditEvent.create.mockResolvedValue({ id: "audit-1" });
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
  });

  describe("1. Intelligence & Chat RBAC enforcement (VIEWER denied, EDITOR & OWNER allowed)", () => {
    it("rejects VIEWER on POST /api/workspaces/[workspaceId]/intelligence with 403", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-viewer", email: "viewer@acme.ai", name: "Viewer" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "VIEWER" });

      const res = await postIntelligence(
        new Request("http://localhost/api/workspaces/ws-1/intelligence", {
          method: "POST",
          body: JSON.stringify({ focusArea: "Pricing" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );

      expect(res.status).toBe(403);
      expect(mockPrisma.workspace.findUnique).not.toHaveBeenCalled();
    });

    it("allows EDITOR and OWNER on POST /api/workspaces/[workspaceId]/intelligence", async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        name: "Acme AI",
        tagline: "AI workflows",
        description: "Desc",
        targetMarket: "B2B SaaS",
        stage: "validation",
        progressPercent: 30,
        readinessScore: 50,
        readinessBonus: 0,
        currentWeeklyGoal: "Validate willingness to pay",
        founderName: "Founder",
        founderRole: "CEO",
        founderAvatarUrl: null,
        interviewsCompleted: 2,
        waitlistCount: 10,
        mvpProgress: 20,
        onboardingData: null,
        financials: null,
        milestones: [],
        tasks: [],
        blockers: [],
        agents: [],
        executionLogs: [],
        artifacts: [],
        aiClone: null,
        orgKnowledge: null,
        channelIntegration: null,
      });

      for (const role of ["EDITOR", "OWNER"] as const) {
        mockAuth.mockResolvedValue({
          user: { id: `u-${role.toLowerCase()}`, email: `${role}@acme.ai`, name: role },
        });
        mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role });

        const res = await postIntelligence(
          new Request("http://localhost/api/workspaces/ws-1/intelligence", {
            method: "POST",
            body: JSON.stringify({ focusArea: "Positioning" }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(res.status).toBe(200);
      }
    });

    it("rejects VIEWER and permits EDITOR on authenticated POST /api/chat", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-viewer", email: "viewer@acme.ai", name: "Viewer" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "VIEWER" });

      const denied = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspaceId: "ws-1", message: "Summarize priorities" }),
        })
      );
      expect(denied.status).toBe(403);

      mockAuth.mockResolvedValue({
        user: { id: "u-editor", email: "editor@acme.ai", name: "Editor" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "EDITOR" });
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        name: "Acme AI",
        tagline: "AI workflows",
        targetMarket: "B2B SaaS",
        stage: "validation",
        currentWeeklyGoal: "Ship MVP",
        agents: [],
        aiClone: null,
        orgKnowledge: null,
        channelIntegration: { preferredLlmProvider: "local_heuristic" },
      });
      mockPrisma.chatThread.findFirst.mockResolvedValue(null);
      mockPrisma.chatThread.create.mockResolvedValue({ id: "thread-1" });
      mockPrisma.chatMessageRecord.createMany.mockResolvedValue({ count: 2 });

      const allowed = await postChat(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspaceId: "ws-1", message: "Summarize priorities" }),
        })
      );
      expect(allowed.status).toBe(200);
    });
  });

  describe("2. Strict Discord Webhook & Lookalike Domain Protection (API + Dispatch)", () => {
    const maliciousWebhooks = [
      "https://evil-discord.com/api/webhooks/123456/token_abc",
      "https://attackerdiscord.com/api/webhooks/123456/token_abc",
      "https://discord.com.attacker.com/api/webhooks/123456/token_abc",
      "https://169.254.169.254/api/webhooks/123456/token_abc",
      "http://discord.com/api/webhooks/123456/token_abc",
      "https://discord.com:8443/api/webhooks/123456/token_abc",
      "https://discord.com/channels/123456/7890",
      "not-a-url",
    ];

    it("rejects lookalike & SSRF Discord URLs across POST /integrations, PUT /integrations, and PATCH /workspace", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-owner", email: "owner@acme.ai", name: "Owner" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);

      for (const badUrl of maliciousWebhooks) {
        const postRes = await postIntegration(
          new Request("http://localhost/api/workspaces/ws-1/integrations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: IntegrationProvider.DISCORD,
              secret: badUrl,
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(postRes.status).toBe(400);

        const putRes = await putChannelIntegration(
          new Request("http://localhost/api/workspaces/ws-1/integrations", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              discordEnabled: true,
              discordWebhookUrl: badUrl,
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(putRes.status).toBe(400);

        const patchRes = await patchWorkspace(
          new Request("http://localhost/api/workspaces/ws-1", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              integrations: { discordWebhookUrl: badUrl },
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(patchRes.status).toBe(400);
      }

      expect(mockPrisma.integration.upsert).not.toHaveBeenCalled();
    });

    it("rejects lookalike Discord hostnames at the dispatch layer before fetch()", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      for (const badUrl of maliciousWebhooks) {
        mockPrisma.integration.findUnique.mockResolvedValue({
          status: "CONNECTED",
          encryptedSecret: encryptSecret(badUrl, TEST_ENCRYPTION_KEY),
          configJson: {},
        });

        const dispatchRes = await dispatchIntegrationAction({
          workspaceId: "ws-1",
          provider: IntegrationProvider.DISCORD,
          payload: { message: "Test" },
        });
        expect(dispatchRes.ok).toBe(false);

        const directRes = await dispatchDiscordMessage(badUrl, "Test");
        expect(directRes.ok).toBe(false);
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("accepts, encrypts, and dispatches legitimate Discord webhook URLs", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-owner", email: "owner@acme.ai", name: "Owner" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.integration.upsert.mockResolvedValue({
        id: "int-dc",
        provider: IntegrationProvider.DISCORD,
        status: "CONNECTED",
        configJson: {},
        scopesJson: ["send_message"],
        lastVerifiedAt: new Date(),
      });

      const saveRes = await postIntegration(
        new Request("http://localhost/api/workspaces/ws-1/integrations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: IntegrationProvider.DISCORD,
            secret: VALID_DISCORD_WEBHOOK,
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(saveRes.status).toBe(201);
      const saveBody = await saveRes.json();
      expect(JSON.stringify(saveBody)).not.toContain(VALID_DISCORD_WEBHOOK);

      const encryptedArg = mockPrisma.integration.upsert.mock.calls[0]?.[0]?.create
        ?.encryptedSecret as string;
      expect(encryptedArg.startsWith("enc:v1:")).toBe(true);

      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response(null, { status: 204 }));
      mockPrisma.integration.findUnique.mockResolvedValue({
        status: "CONNECTED",
        encryptedSecret: encryptedArg,
        configJson: {},
      });

      const dispatched = await dispatchIntegrationAction({
        workspaceId: "ws-1",
        provider: IntegrationProvider.DISCORD,
        payload: { message: "Launch milestone complete" },
      });
      expect(dispatched).toEqual({
        ok: true,
        detail: "Dispatched to Discord webhook.",
      });
      expect(fetchMock).toHaveBeenCalledWith(
        VALID_DISCORD_WEBHOOK,
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  describe("3. Strict Telegram Bot Token Validation (API + Dispatch)", () => {
    const invalidTokens = [
      "bad-token",
      "123:short",
      "123456:../sendMessage?evil=1",
      "bot123456789:AAH_abcdefghijklmnopqrstuvwxyz012345",
      "123456789:AAH abcdefghijklmnopqrstuvwxyz0123",
    ];

    it("rejects malformed Telegram tokens across API endpoints and dispatch helpers", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-owner", email: "owner@acme.ai", name: "Owner" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue(null);
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      for (const badToken of invalidTokens) {
        const postRes = await postIntegration(
          new Request("http://localhost/api/workspaces/ws-1/integrations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: IntegrationProvider.TELEGRAM,
              secret: badToken,
              config: { chatId: VALID_TELEGRAM_CHAT_ID },
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(postRes.status).toBe(400);

        const putRes = await putChannelIntegration(
          new Request("http://localhost/api/workspaces/ws-1/integrations", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              telegramEnabled: true,
              telegramBotToken: badToken,
              telegramChatId: VALID_TELEGRAM_CHAT_ID,
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(putRes.status).toBe(400);

        const testRes = await postIntegrationTest(
          new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              channel: "telegram",
              telegramBotToken: badToken,
              telegramChatId: VALID_TELEGRAM_CHAT_ID,
            }),
          }),
          { params: Promise.resolve({ workspaceId: "ws-1" }) }
        );
        expect(testRes.status).toBe(400);

        mockPrisma.integration.findUnique.mockResolvedValue({
          status: "CONNECTED",
          encryptedSecret: encryptSecret(badToken, TEST_ENCRYPTION_KEY),
          configJson: { chatId: VALID_TELEGRAM_CHAT_ID },
        });
        const dispatchRes = await dispatchIntegrationAction({
          workspaceId: "ws-1",
          provider: IntegrationProvider.TELEGRAM,
          payload: { message: "Ping" },
        });
        expect(dispatchRes.ok).toBe(false);

        const directRes = await dispatchTelegramMessage(
          badToken,
          VALID_TELEGRAM_CHAT_ID,
          "Ping"
        );
        expect(directRes.ok).toBe(false);
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("accepts and dispatches valid Telegram bot credentials", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-owner", email: "owner@acme.ai", name: "Owner" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" });
      mockPrisma.integration.upsert.mockResolvedValue({
        id: "int-tg",
        provider: IntegrationProvider.TELEGRAM,
        status: "CONNECTED",
        configJson: { chatId: VALID_TELEGRAM_CHAT_ID },
        scopesJson: ["send_message"],
        lastVerifiedAt: new Date(),
      });

      const res = await postIntegration(
        new Request("http://localhost/api/workspaces/ws-1/integrations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: IntegrationProvider.TELEGRAM,
            secret: VALID_TELEGRAM_TOKEN,
            config: { chatId: VALID_TELEGRAM_CHAT_ID },
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(res.status).toBe(201);

      const encryptedToken = mockPrisma.integration.upsert.mock.calls[0]?.[0]
        ?.create?.encryptedSecret as string;
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

      mockPrisma.integration.findUnique.mockResolvedValue({
        status: "CONNECTED",
        encryptedSecret: encryptedToken,
        configJson: { chatId: VALID_TELEGRAM_CHAT_ID },
      });

      const dispatchRes = await dispatchIntegrationAction({
        workspaceId: "ws-1",
        provider: IntegrationProvider.TELEGRAM,
        payload: { message: "Daily brief ready" },
      });
      expect(dispatchRes).toEqual({
        ok: true,
        detail: "Dispatched to Telegram chat.",
      });
      expect(fetchMock).toHaveBeenCalledWith(
        `https://api.telegram.org/bot${encodeURIComponent(VALID_TELEGRAM_TOKEN)}/sendMessage`,
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  describe("4. Registration Rate Limiting (IP + Normalized Email)", () => {
    it("normalizes email casing/whitespace before email throttling and rejects excess requests with 429", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: "existing-user" });

      const emailVariants = [
        "Founder@Example.COM",
        "  founder@example.com  ",
        "FOUNDER@example.com",
        "founder@EXAMPLE.com",
        "Founder@example.com",
      ];

      for (let i = 0; i < emailVariants.length; i++) {
        const res = await postRegister(
          new Request("http://localhost/api/auth/register", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": `198.51.100.${i + 1}`,
            },
            body: JSON.stringify({
              name: "Founder",
              email: emailVariants[i],
              password: "StrongPassword!123",
            }),
          })
        );
        expect(res.status).toBe(409);
      }

      // 6th request with a fresh IP and mixed case must trigger per-normalized-email 429
      const throttled = await postRegister(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "203.0.113.99",
          },
          body: JSON.stringify({
            name: "Founder",
            email: "  FOUNDER@EXAMPLE.COM ",
            password: "StrongPassword!123",
          }),
        })
      );
      expect(throttled.status).toBe(429);
      expect(throttled.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(throttled.headers.get("Retry-After")).toBeTruthy();
    });

    it("enforces IP rate limit on /api/auth/register across distinct emails", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: "existing-user" });

      for (let i = 0; i < 10; i++) {
        const res = await postRegister(
          new Request("http://localhost/api/auth/register", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": "192.0.2.55",
            },
            body: JSON.stringify({
              name: `Founder ${i}`,
              email: `founder${i}@example.com`,
              password: "StrongPassword!123",
            }),
          })
        );
        expect(res.status).toBe(409);
      }

      const ipThrottled = await postRegister(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "192.0.2.55",
          },
          body: JSON.stringify({
            name: "Founder 11",
            email: "founder11@example.com",
            password: "StrongPassword!123",
          }),
        })
      );
      expect(ipThrottled.status).toBe(429);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(10);
    });
  });

  describe("5. Cross-Workspace Foreign Reference Isolation (roadmapId & linkedFeatureId)", () => {
    it("rejects cross-workspace roadmapId in POST /api/workspaces/[workspaceId]/roadmap with 404", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-editor", email: "editor@acme.ai", name: "Editor" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "EDITOR" });
      mockPrisma.roadmap.findFirst.mockResolvedValue(null);

      const res = await postRoadmapMilestone(
        new Request("http://localhost/api/workspaces/ws-1/roadmap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roadmapId: "roadmap-owned-by-ws-other",
            monthNumber: 1,
            title: "Launch Private Beta",
            targetDate: "2027-01-15",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );

      expect(res.status).toBe(404);
      expect(mockPrisma.roadmap.findFirst).toHaveBeenCalledWith({
        where: { id: "roadmap-owned-by-ws-other", workspaceId: "ws-1" },
        select: { id: true },
      });
      expect(mockPrisma.milestone.create).not.toHaveBeenCalled();
    });

    it("rejects cross-workspace linkedFeatureId in POST /api/workspaces/[workspaceId]/crm with 404", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "u-editor", email: "editor@acme.ai", name: "Editor" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "EDITOR" });
      mockPrisma.productFeature.findFirst.mockResolvedValue(null);

      const res = await postCrm(
        new Request("http://localhost/api/workspaces/ws-1/crm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "feedback",
            title: "Checkout friction",
            content: "Customer dropped during onboarding.",
            linkedFeatureId: "feature-owned-by-ws-other",
          }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );

      expect(res.status).toBe(404);
      expect(mockPrisma.productFeature.findFirst).toHaveBeenCalledWith({
        where: { id: "feature-owned-by-ws-other", workspaceId: "ws-1" },
        select: { id: true },
      });
      expect(mockPrisma.customerFeedback.create).not.toHaveBeenCalled();
    });
  });

  describe("6. safeDecryptSecret & Graceful Handling of Corrupted/Mismatched Encrypted Secrets", () => {
    it("returns null safely on corrupted ciphertext or mismatched ENCRYPTION_KEY", async () => {
      const ciphertextFromOtherKey = encryptSecret(
        VALID_DISCORD_WEBHOOK,
        OTHER_ENCRYPTION_KEY
      );

      expect(safeDecryptSecret(ciphertextFromOtherKey, TEST_ENCRYPTION_KEY)).toBeNull();
      expect(safeDecryptSecret("enc:v1:invalid:payload:data", TEST_ENCRYPTION_KEY)).toBeNull();
      expect(safeDecryptSecret("not-even-an-envelope", TEST_ENCRYPTION_KEY)).toBeNull();

      mockPrisma.integration.findUnique.mockResolvedValue({
        status: "CONNECTED",
        encryptedSecret: ciphertextFromOtherKey,
        configJson: {},
      });

      const dispatchRes = await dispatchIntegrationAction({
        workspaceId: "ws-1",
        provider: IntegrationProvider.DISCORD,
        payload: { message: "Test" },
      });
      expect(dispatchRes.ok).toBe(false);
      expect(dispatchRes.detail).toContain("Unable to decrypt credentials");

      await expect(
        sendDiscordWebhook({ encryptedWebhookUrl: ciphertextFromOtherKey, text: "Test" })
      ).rejects.toThrow("could not be decrypted");

      await expect(
        sendTelegramMessage({
          encryptedBotToken: "enc:v1:corrupted",
          chatId: VALID_TELEGRAM_CHAT_ID,
          text: "Test",
        })
      ).rejects.toThrow("could not be decrypted");

      mockAuth.mockResolvedValue({
        user: { id: "u-editor", email: "editor@acme.ai", name: "Editor" },
      });
      mockPrisma.workspaceMember.findUnique.mockResolvedValue({ role: "EDITOR" });
      mockPrisma.channelIntegration.findUnique.mockResolvedValue({
        discordWebhookUrlEncrypted: ciphertextFromOtherKey,
      });

      const testRouteRes = await postIntegrationTest(
        new Request("http://localhost/api/workspaces/ws-1/integrations/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "discord" }),
        }),
        { params: Promise.resolve({ workspaceId: "ws-1" }) }
      );
      expect(testRouteRes.status).toBe(400);
      const testBody = await testRouteRes.json();
      expect(testBody.ok).toBe(false);
      expect(testBody.error).toContain("could not be decrypted");
    });
  });
});
