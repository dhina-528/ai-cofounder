// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateInteraction,
  mockCreateAuthToken,
  mockCancelInteraction,
  mockGoogleGenAIConstructor,
  mockGetSessionUser,
  mockRequireWorkspaceAccess,
  mockPrisma,
} = vi.hoisted(() => {
  const create = vi.fn();
  const createToken = vi.fn();
  const cancel = vi.fn();
  const ctor = vi.fn();

  class MockGoogleGenAI {
    interactions = {
      create,
      authTokens: {
        create: createToken,
      },
      cancel,
    };
    constructor(opts: unknown) {
      ctor(opts);
    }
  }

  return {
    mockCreateInteraction: create,
    mockCreateAuthToken: createToken,
    mockCancelInteraction: cancel,
    mockGoogleGenAIConstructor: ctor,
    mockGoogleGenAIClass: MockGoogleGenAI,
    mockGetSessionUser: vi.fn(),
    mockRequireWorkspaceAccess: vi.fn(),
    mockPrisma: {
      $transaction: vi.fn(),
      channelIntegration: {
        findUnique: vi.fn(),
      },
    },
  };
});

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = {
      create: mockCreateInteraction,
      authTokens: {
        create: mockCreateAuthToken,
      },
      cancel: mockCancelInteraction,
    };
    constructor(opts: unknown) {
      mockGoogleGenAIConstructor(opts);
    }
  },
}));

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: (...args: unknown[]) => mockGetSessionUser(...args),
  requireWorkspaceAccess: (...args: unknown[]) =>
    mockRequireWorkspaceAccess(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST, DELETE } from "@/app/api/ai/genie-session/route";
import { resetInMemoryRateLimits } from "@/lib/rate-limit";

describe("/api/ai/genie-session", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    resetInMemoryRateLimits();
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    mockGetSessionUser.mockResolvedValue(null);
    mockPrisma.$transaction.mockRejectedValue(new Error("No DB in unit test"));
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns structured 503 JSON when no Gemini key is configured", async () => {
    const req = new Request("http://localhost/api/ai/genie-session", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.1" },
    });

    const res = await POST(req);
    const body = (await res.json()) as { error: string; code: string };

    expect(res.status).toBe(503);
    expect(body.code).toBe("GENIE_API_KEY_MISSING");
    expect(body.error).toContain("Gemini API key");
    expect(mockCreateInteraction).not.toHaveBeenCalled();
  });

  it("mints an interactionId and ephemeral authToken using x-byok-gemini-key over server GEMINI_API_KEY", async () => {
    process.env.GEMINI_API_KEY = "AIzaServerSecretKey12345";
    mockCreateInteraction.mockResolvedValue({ id: "int_genie_123" });
    mockCreateAuthToken.mockResolvedValue({
      auth_token: "auth_tokens/ephemeral_abc",
      expires_at: "2026-12-27T18:15:00Z",
    });

    const req = new Request("http://localhost/api/ai/genie-session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.2",
        "x-byok-gemini-key": "AIzaByokUserKey998877",
      },
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    const body = (await res.json()) as {
      interactionId: string;
      authToken: string;
      model: string;
      maxDurationSeconds: number;
    };

    expect(res.status).toBe(200);
    expect(body.interactionId).toBe("int_genie_123");
    expect(body.authToken).toBe("auth_tokens/ephemeral_abc");
    expect(body.model).toBe("models/genie-4");
    expect(body.maxDurationSeconds).toBe(120);
    expect(JSON.stringify(body)).not.toContain("AIzaByokUserKey998877");
    expect(JSON.stringify(body)).not.toContain("AIzaServerSecretKey12345");

    expect(mockGoogleGenAIConstructor).toHaveBeenCalledWith({
      apiKey: "AIzaByokUserKey998877",
      apiVersion: "v1beta",
    });
    expect(mockCreateInteraction).toHaveBeenCalledWith(
      { model: "models/genie-4", api_version: "v1beta" },
      { timeout_ms: 30_000 }
    );
    expect(mockCreateAuthToken).toHaveBeenCalledWith(
      "int_genie_123",
      { api_version: "v1beta" },
      { timeout_ms: 30_000 }
    );
  });

  it("cancels interaction and returns 402 when Genie 4 paid tier is not enabled", async () => {
    process.env.GEMINI_API_KEY = "AIzaServerKeyPaidTest123";
    mockCreateInteraction.mockResolvedValue({ id: "int_genie_tier_fail" });
    mockCreateAuthToken.mockRejectedValue(
      Object.assign(new Error("Free tier is not supported for models/genie-4"), {
        status: 402,
      })
    );
    mockCancelInteraction.mockResolvedValue({});

    const req = new Request("http://localhost/api/ai/genie-session", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.3" },
    });

    const res = await POST(req);
    const body = (await res.json()) as { error: string; code: string };

    expect(res.status).toBe(402);
    expect(body.code).toBe("GENIE_PAID_TIER_REQUIRED");
    expect(mockCancelInteraction).toHaveBeenCalledWith(
      "int_genie_tier_fail",
      { api_version: "v1beta" },
      { timeout_ms: 15_000 }
    );
  });

  it("returns 422 and scrubs secret keys if upstream rejects the key", async () => {
    mockCreateInteraction.mockRejectedValue(
      Object.assign(
        new Error("API_KEY_INVALID for key AIzaBadKeySecret99999"),
        { status: 401 }
      )
    );

    const req = new Request("http://localhost/api/ai/genie-session", {
      method: "POST",
      headers: {
        "x-forwarded-for": "198.51.100.4",
        "x-byok-gemini-key": "AIzaBadKeySecret99999",
      },
    });

    const res = await POST(req);
    const body = (await res.json()) as { error: string; code: string };

    expect(res.status).toBe(422);
    expect(body.code).toBe("GENIE_SESSION_REJECTED");
    expect(body.error).not.toContain("AIzaBadKeySecret99999");
    expect(body.error).toContain("[REDACTED]");
  });

  it("enforces rate limiting with 429 on excessive POST requests", async () => {
    process.env.GEMINI_API_KEY = "AIzaRateLimitKey12345";
    mockCreateInteraction.mockResolvedValue({ id: "int_ok" });
    mockCreateAuthToken.mockResolvedValue({ auth_token: "auth_tokens/ok" });

    for (let i = 0; i < 10; i++) {
      const okRes = await POST(
        new Request("http://localhost/api/ai/genie-session", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.88" },
        })
      );
      expect(okRes.status).toBe(200);
    }

    const throttled = await POST(
      new Request("http://localhost/api/ai/genie-session", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.88" },
      })
    );
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("Retry-After")).toBeTruthy();
  });

  it("supports DELETE cleanup endpoint and validates interactionId", async () => {
    process.env.GEMINI_API_KEY = "AIzaCancelKey12345";
    mockCancelInteraction.mockResolvedValue({});

    const badRes = await DELETE(
      new Request("http://localhost/api/ai/genie-session", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.5",
        },
        body: JSON.stringify({ interactionId: "../evil/path" }),
      })
    );
    expect(badRes.status).toBe(400);

    const okRes = await DELETE(
      new Request("http://localhost/api/ai/genie-session", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.5",
        },
        body: JSON.stringify({ interactionId: "int_genie_active_1" }),
      })
    );
    const body = (await okRes.json()) as {
      cancelled: boolean;
      interactionId: string;
    };

    expect(okRes.status).toBe(200);
    expect(body).toEqual({
      cancelled: true,
      interactionId: "int_genie_active_1",
    });
    expect(mockCancelInteraction).toHaveBeenCalledWith(
      "int_genie_active_1",
      { api_version: "v1beta" },
      { timeout_ms: 15_000 }
    );
  });

  it("returns 400 INVALID_JSON when POST receives malformed JSON and scrubs AIza patterns", async () => {
    process.env.GEMINI_API_KEY = "AIzaServerSecretKey55555";

    const badJsonRes = await POST(
      new Request("http://localhost/api/ai/genie-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.6",
        },
        body: "{not-valid-json",
      })
    );
    expect(badJsonRes.status).toBe(400);
    const badJsonBody = (await badJsonRes.json()) as { code: string };
    expect(badJsonBody.code).toBe("INVALID_JSON");

    mockCreateInteraction.mockRejectedValueOnce(
      new Error("Upstream failure mentioning AIzaLeakedDifferentKey987654321")
    );
    const errRes = await POST(
      new Request("http://localhost/api/ai/genie-session", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.6" },
      })
    );
    const errBody = (await errRes.json()) as { error: string; code: string };
    expect(errRes.status).toBe(503);
    expect(errBody.error).not.toContain("AIzaLeakedDifferentKey987654321");
    expect(errBody.error).toContain("[REDACTED]");
  });

  it("enforces workspace access on DELETE when workspaceId is passed in query params", async () => {
    mockRequireWorkspaceAccess.mockResolvedValueOnce({
      ok: false,
      response: new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
      }),
    });

    const res = await DELETE(
      new Request(
        "http://localhost/api/ai/genie-session?interactionId=int_ws_1&workspaceId=ws_forbidden",
        {
          method: "DELETE",
          headers: { "x-forwarded-for": "198.51.100.7" },
        }
      )
    );

    expect(res.status).toBe(403);
    expect(mockRequireWorkspaceAccess).toHaveBeenCalledWith(
      "ws_forbidden",
      "VIEWER"
    );
    expect(mockCancelInteraction).not.toHaveBeenCalled();
  });
});
