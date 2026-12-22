import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  BYOK_HEADERS,
  discoverOpenAiAccountResources,
  extractByokKeysFromRequest,
  hasAnyByokKey,
  maskApiKeyHint,
  mergeByokKeys,
} from "@/lib/ai/byok";
import { getProviderStatus } from "@/lib/ai/providers";
import {
  extractExistingAiProject,
  fetchPublicUrlSnapshot,
  parseChatGptConversationsExport,
} from "@/lib/ai/project-importer";

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: vi.fn().mockResolvedValue(null),
  requireWorkspaceAccess: vi.fn().mockResolvedValue({
    ok: true,
    user: { id: "user-1", email: "founder@example.com" },
    role: "OWNER",
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 19,
    resetAt: new Date(Date.now() + 60_000),
  }),
  getClientIp: vi.fn().mockReturnValue("127.0.0.1"),
}));

import { GET as statusGet } from "@/app/api/ai/status/route";
import { POST as verifyPost } from "@/app/api/ai/keys/verify/route";
import { POST as importPost } from "@/app/api/ai/import-project/route";

describe("BYOK AI Key Helpers & Routing Status", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("extracts BYOK headers cleanly, masks hints, and overrides server status", async () => {
    const req = new Request("http://localhost:3000/api/ai/status", {
      headers: {
        [BYOK_HEADERS.google]: "AIzaSyTestGeminiKey12345678",
        [BYOK_HEADERS.openai]: "sk-test-openai-key-998877",
      },
    });

    const keys = extractByokKeysFromRequest(req);
    expect(keys.google).toBe("AIzaSyTestGeminiKey12345678");
    expect(keys.openai).toBe("sk-test-openai-key-998877");
    expect(keys.anthropic).toBeUndefined();
    expect(hasAnyByokKey(keys)).toBe(true);
    expect(maskApiKeyHint(keys.openai)).toBe("••••8877");

    const merged = mergeByokKeys(
      { google: "stored-gem-1111", anthropic: "sk-ant-stored-2222" },
      keys
    );
    expect(merged.google).toBe("AIzaSyTestGeminiKey12345678");
    expect(merged.anthropic).toBe("sk-ant-stored-2222");

    const status = getProviderStatus(keys);
    expect(status.anyConfigured).toBe(true);
    expect(status.configuredProviders).toContain("google");
    expect(status.configuredProviders).toContain("openai");

    const res = await statusGet(req);
    const body = (await res.json()) as { anyConfigured: boolean; configuredProviders: string[] };
    expect(res.status).toBe(200);
    expect(body.anyConfigured).toBe(true);
    expect(body.configuredProviders).toContain("openai");
  });

  it("rejects empty verification requests safely without leaking keys", async () => {
    const req = new Request("http://localhost:3000/api/ai/keys/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", apiKey: "short" }),
    });
    const res = await verifyPost(req);
    expect(res.status).toBe(400);
  });

  it("discovers OpenAI Assistants, Files, and Vector Stores when OpenAI key has resources", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/assistants")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "asst_abc123",
                name: "MediSync Planner",
                instructions: "Help clinics automate appointment triage and billing.",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/files")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "file_999", filename: "pitch-deck-v2.pdf", purpose: "assistants" }],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/vector_stores")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "vs_777", name: "Clinic Spec Docs", file_counts: { completed: 3 } }],
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const resources = await discoverOpenAiAccountResources("sk-test-openai-key-123456");
    expect(resources).toHaveLength(3);
    expect(resources.map((r) => r.kind)).toEqual(["assistant", "file", "vector_store"]);
    expect(resources[0]?.name).toBe("MediSync Planner");
  });
});

describe("Existing AI Project Importer", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("parses ChatGPT conversations.json exports into chronological thread snippets", () => {
    const sampleExport = JSON.stringify([
      {
        title: "FarmPulse IoT Soil Copilot",
        update_time: 1730000200,
        mapping: {
          n1: {
            message: {
              author: { role: "user" },
              create_time: 1730000100,
              content: {
                parts: [
                  "Project Name: FarmPulse AI\nTarget Audience: Mid-size vineyards in California",
                ],
              },
            },
          },
          n2: {
            message: {
              author: { role: "assistant" },
              create_time: 1730000150,
              content: {
                parts: [
                  "Pricing: $199/month per farm sensor hub. 90-Day Goal: Sign 5 paid pilot vineyards.",
                ],
              },
            },
          },
        },
      },
    ]);

    const parsed = parseChatGptConversationsExport(sampleExport);
    expect(parsed.wasStructuredJson).toBe(true);
    expect(parsed.conversationTitles).toContain("FarmPulse IoT Soil Copilot");
    expect(parsed.snippets[0]).toContain("FarmPulse AI");
    expect(parsed.snippets[0]).toContain("[ASSISTANT]:");
  });

  it("blocks private/SSRF URLs and extracts public GitHub metadata", async () => {
    expect(await fetchPublicUrlSnapshot("http://127.0.0.1:8080/secret")).toBeNull();
    expect(await fetchPublicUrlSnapshot("http://169.254.169.254/latest/meta-data")).toBeNull();

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://api.github.com/repos/acme/kural-ai") {
        return new Response(
          JSON.stringify({
            full_name: "acme/kural-ai",
            description: "Voice workflow automation for clinics",
            language: "TypeScript",
            topics: ["healthcare", "voice"],
            stargazers_count: 14,
          }),
          { status: 200 }
        );
      }
      if (url === "https://api.github.com/repos/acme/kural-ai/readme") {
        return new Response("# Kural AI\nTarget Audience: Dental clinics in Chennai", {
          status: 200,
        });
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const snapshot = await fetchPublicUrlSnapshot("https://github.com/acme/kural-ai");
    expect(snapshot?.sourceLabel).toBe("GitHub (acme/kural-ai)");
    expect(snapshot?.content).toContain("Voice workflow automation for clinics");
    expect(snapshot?.content).toContain("Dental clinics in Chennai");
  });

  it("extracts existing project fields heuristically via POST /api/ai/import-project without spending server keys", async () => {
    const req = new Request("http://localhost:3000/api/ai/import-project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rawNotes: [
          "Startup Name: KovaiPay",
          "Tagline: Automated GST invoicing for small manufacturers",
          "Target Audience: Textile MSMEs in Tamil Nadu",
          "Monetization: Rs 1499/mo SaaS subscription",
          "Goal: Launch beta MVP and onboard 10 paying factories",
        ].join("\n"),
      }),
    });

    const res = await importPost(req);
    const body = (await res.json()) as {
      mode: string;
      provider: string;
      project: { name: string; tagline: string; targetAudience: string; currentStage: string };
      sourcesUsed: string[];
    };

    expect(res.status).toBe(200);
    expect(body.mode).toBe("heuristic");
    expect(body.provider).toBe("local_heuristic");
    expect(body.project.name).toBe("KovaiPay");
    expect(body.project.targetAudience).toContain("Textile MSMEs");
    expect(body.sourcesUsed).toContain("Founder Project Notes");

    const directResult = await extractExistingAiProject({
      rawNotes: "Project: SoloDesk\nTagline: One-click client portal\nMVP is in progress.",
      preferredProvider: "local_heuristic",
    });
    expect(directResult.project.name).toBe("SoloDesk");
    expect(directResult.project.currentStage).toBe("mvp");
  });
});
