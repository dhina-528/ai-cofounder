import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import type { IncomingMessage } from "node:http";
import type { LookupFunction } from "node:net";
import {
  createPublicAddressLookup,
  parseGithubRepoSlug,
  runProjectMonitor,
  sanitizeExternalUrl,
} from "@/lib/monitoring/project-monitor";
import {
  getAgentVoiceProfile,
  pcm16ToWavBuffer,
  stripMarkdownForSpeech,
} from "@/lib/ai/voice";
import { stripSecretsFromOnboardingData } from "@/lib/workspace-serializer";

const monitorMocks = vi.hoisted(() => ({
  dnsLookup: vi.fn(),
  httpRequest: vi.fn(),
  httpsRequest: vi.fn(),
  receivedResponses: vi.fn(),
  connectedAddresses: vi.fn(),
}));

vi.mock("node:dns/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:dns/promises")>()),
  lookup: monitorMocks.dnsLookup,
}));

vi.mock("node:http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:http")>()),
  request: monitorMocks.httpRequest,
}));

vi.mock("node:https", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:https")>()),
  request: monitorMocks.httpsRequest,
}));

vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: vi.fn().mockResolvedValue({ id: "user-1", email: "test@example.com" }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 29, resetAt: new Date() }),
}));

import { POST as ttsPost } from "@/app/api/ai/tts/route";

describe("Project Monitor & Link Security", () => {
  const originalFetch = global.fetch;
  const monitorResponses = new Map<
    string,
    { statusCode: number; headers: Record<string, string>; body: string }
  >();

  function mockRequest(
    requestMock: typeof monitorMocks.httpRequest
  ) {
    requestMock.mockImplementation(
      (
        options: { hostname: string; lookup: LookupFunction },
        onResponse: (response: IncomingMessage) => void
      ) => {
        const request = Object.assign(new EventEmitter(), {
          end() {
            options.lookup(options.hostname, {}, (error, address) => {
              if (error) {
                request.emit("error", error);
                return;
              }

              monitorMocks.connectedAddresses(address);
              const responseConfig = monitorResponses.get(options.hostname) ?? {
                statusCode: 404,
                headers: { "content-type": "text/plain" },
                body: "Not Found",
              };
              monitorMocks.receivedResponses(options.hostname);
              const response = Object.assign(
                Readable.from([Buffer.from(responseConfig.body)]),
                {
                  statusCode: responseConfig.statusCode,
                  headers: responseConfig.headers,
                }
              ) as IncomingMessage;
              onResponse(response);
            });
            return request;
          },
          destroy(error?: Error) {
            if (error) request.emit("error", error);
            return request;
          },
        });
        return request;
      }
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    monitorResponses.clear();
    monitorMocks.dnsLookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
    ]);
    mockRequest(monitorMocks.httpRequest);
    mockRequest(monitorMocks.httpsRequest);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("blocks localhost/private SSRF targets and allows valid public URLs", () => {
    expect(sanitizeExternalUrl("http://localhost:3000")).toBeNull();
    expect(sanitizeExternalUrl("http://service.localhost")).toBeNull();
    expect(sanitizeExternalUrl("http://127.0.0.1:8080/health")).toBeNull();
    expect(sanitizeExternalUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(sanitizeExternalUrl("http://10.0.0.1/internal")).toBeNull();
    expect(sanitizeExternalUrl("http://100.64.0.1/internal")).toBeNull();
    expect(sanitizeExternalUrl("http://[fc00::1]/internal")).toBeNull();
    expect(sanitizeExternalUrl("http://[2001:db8::1]/internal")).toBeNull();
    expect(sanitizeExternalUrl("http://[3fff::1]/internal")).toBeNull();
    expect(sanitizeExternalUrl("http://[5f00::1]/internal")).toBeNull();
    expect(sanitizeExternalUrl("https://user:pass@example.com")).toBeNull();
    expect(sanitizeExternalUrl("ftp://example.com")).toBeNull();
    expect(sanitizeExternalUrl("https://medisyncops.in")).toBe("https://medisyncops.in/");
    expect(sanitizeExternalUrl("https://[2001:4860:4860::8888]")).toBe(
      "https://[2001:4860:4860::8888]/"
    );
  });

  it("pins a validated public DNS answer and rejects private or mixed DNS answers", async () => {
    const resolveLookup = async (answers: Array<{ address: string; family: number }>) => {
      const lookup = createPublicAddressLookup(async () => answers);
      return new Promise<{ error: NodeJS.ErrnoException | null; address?: string }>(
        (resolve) => {
          lookup("monitor.example", {}, (error, address) => {
            resolve({
              error,
              ...(typeof address === "string" ? { address } : {}),
            });
          });
        }
      );
    };

    await expect(resolveLookup([{ address: "203.0.113.8", family: 4 }])).resolves.toMatchObject({
      error: expect.objectContaining({ code: "EACCES" }),
    });

    await expect(
      resolveLookup([
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.8", family: 4 },
      ])
    ).resolves.toMatchObject({
      error: expect.objectContaining({ code: "EACCES" }),
    });

    await expect(resolveLookup([{ address: "93.184.216.34", family: 4 }])).resolves.toEqual({
      error: null,
      address: "93.184.216.34",
    });
  });

  it("parses GitHub repository slugs cleanly", () => {
    expect(parseGithubRepoSlug("https://github.com/acme/cofounder-app")).toBe(
      "acme/cofounder-app"
    );
    expect(parseGithubRepoSlug("https://github.com/acme/cofounder-app.git")).toBe(
      "acme/cofounder-app"
    );
    expect(parseGithubRepoSlug("https://gitlab.com/acme/repo")).toBeNull();
  });

  it("returns unconfigured when no links exist and monitors website + GitHub + health when configured", async () => {
    const empty = await runProjectMonitor({ projectLinks: {} });
    expect(empty.overallStatus).toBe("unconfigured");

    monitorResponses.set("startup.example.com", {
      statusCode: 200,
      headers: { "content-type": "text/html" },
      body: "<html><title>Startup Home</title></html>",
    });
    monitorResponses.set("api.startup.example.com", {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "ok" }),
    });

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://api.github.com/repos/acme/app") {
        return new Response(
          JSON.stringify({
            default_branch: "main",
            stargazers_count: 14,
            open_issues_count: 2,
            pushed_at: "2026-12-16T00:00:00Z",
            private: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "https://api.github.com/repos/acme/app/commits?per_page=1") {
        return new Response(
          JSON.stringify([{ commit: { message: "feat: launch monitor" } }]),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const snap = await runProjectMonitor({
      projectLinks: {
        websiteUrl: "https://startup.example.com",
        githubRepoUrl: "https://github.com/acme/app",
        monitoringHealthEndpoint: "https://api.startup.example.com/health",
      },
    });

    expect(snap.overallStatus).toBe("healthy");
    expect(snap.website?.title).toBe("Startup Home");
    expect(snap.github?.stars).toBe(14);
    expect(snap.github?.latestCommitMessage).toBe("feat: launch monitor");
    expect(snap.healthEndpoint?.reachable).toBe(true);
    expect(monitorMocks.connectedAddresses).toHaveBeenCalledWith(
      "93.184.216.34"
    );
  });

  it("does not make requests when a hostname resolves to a private address", async () => {
    monitorMocks.dnsLookup.mockResolvedValue([
      { address: "127.0.0.1", family: 4 },
    ]);

    const snapshot = await runProjectMonitor({
      projectLinks: { websiteUrl: "https://attacker-controlled.example" },
    });

    expect(snapshot.website?.reachable).toBe(false);
    expect(monitorMocks.receivedResponses).not.toHaveBeenCalled();
  });

  it("does not follow redirects to a new destination", async () => {
    monitorResponses.set("redirect.example.com", {
      statusCode: 302,
      headers: {
        "content-type": "text/plain",
        location: "http://127.0.0.1/admin",
      },
      body: "",
    });
    monitorResponses.set("health-redirect.example.com", {
      statusCode: 302,
      headers: {
        "content-type": "text/plain",
        location: "http://127.0.0.1/admin",
      },
      body: "",
    });

    const snapshot = await runProjectMonitor({
      projectLinks: {
        websiteUrl: "https://redirect.example.com",
        monitoringHealthEndpoint: "https://health-redirect.example.com/health",
      },
    });

    expect(snapshot.website?.statusCode).toBe(302);
    expect(snapshot.website?.reachable).toBe(false);
    expect(snapshot.healthEndpoint?.statusCode).toBe(302);
    expect(snapshot.healthEndpoint?.reachable).toBe(false);
    expect(monitorMocks.receivedResponses).toHaveBeenCalledTimes(2);
    expect(monitorMocks.receivedResponses).toHaveBeenCalledWith(
      "redirect.example.com"
    );
    expect(monitorMocks.receivedResponses).toHaveBeenCalledWith(
      "health-redirect.example.com"
    );
  });

  it("strips raw monitoring tokens from persisted onboarding JSON", () => {
    const cleaned = stripSecretsFromOnboardingData({
      name: "TestCo",
      tagline: "Fast ops",
      description: "",
      targetAudience: "B2B",
      monetization: "",
      currentStage: "validation",
      primaryGoal90Days: "5 pilots",
      biggestChallenge: "Outbound",
      githubAccessToken: "ghp_secret_123",
      monitoringApiKey: "mon_secret_456",
      projectLinks: {
        websiteUrl: "https://testco.io",
        hasGithubAccessToken: true,
      },
    });

    expect(cleaned.githubAccessToken).toBeUndefined();
    expect(cleaned.monitoringApiKey).toBeUndefined();
    expect(cleaned.projectLinks?.websiteUrl).toBe("https://testco.io");
    expect(cleaned.projectLinks?.hasGithubAccessToken).toBeUndefined();
  });
});

describe("AI Co-Founder Voice & Gemini TTS", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  it("maps distinct Gemini voice personas and builds valid WAV headers", () => {
    expect(getAgentVoiceProfile("vanguard-strategy").geminiVoiceName).toBe("Charon");
    expect(getAgentVoiceProfile("scout-validation").geminiVoiceName).toBe("Kore");
    expect(getAgentVoiceProfile("pulse-growth").geminiVoiceName).toBe("Puck");
    expect(getAgentVoiceProfile("nexus-product").geminiVoiceName).toBe("Orus");

    expect(stripMarkdownForSpeech("**Hello** [World](https://a.com) `code`")).toBe(
      "Hello World code"
    );

    const pcm = Buffer.from([1, 2, 3, 4]);
    const wav = pcm16ToWavBuffer(pcm, 24000);
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(wav.length).toBe(48);
  });

  it("returns browser_tts fallback when no Gemini key is set and gemini_tts WAV when Gemini responds", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    const fallbackRes = await ttsPost(
      new Request("http://localhost/api/ai/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Focus on discovery calls.", agentId: "scout-validation" }),
      })
    );
    const fallbackJson = await fallbackRes.json();
    expect(fallbackRes.status).toBe(200);
    expect(fallbackJson.mode).toBe("browser_tts");
    expect(fallbackJson.voiceName).toBe("Kore");

    process.env.GEMINI_API_KEY = "AQ.test-key";
    const fakePcm = Buffer.from([0, 1, 2, 3]).toString("base64");
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "audio/L16;codec=pcm;rate=24000",
                      data: fakePcm,
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    ) as typeof fetch;

    const liveRes = await ttsPost(
      new Request("http://localhost/api/ai/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Ship your core loop.", agentId: "nexus-product" }),
      })
    );
    const liveJson = await liveRes.json();
    expect(liveRes.status).toBe(200);
    expect(liveJson.mode).toBe("gemini_tts");
    expect(liveJson.voiceName).toBe("Orus");
    expect(liveJson.mimeType).toBe("audio/wav");
    const wavBuf = Buffer.from(liveJson.audioBase64, "base64");
    expect(wavBuf.subarray(0, 4).toString("ascii")).toBe("RIFF");
  });
});
