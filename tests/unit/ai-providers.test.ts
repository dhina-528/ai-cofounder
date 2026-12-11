import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AiProviderNotConfiguredError,
  getProviderStatus,
  normalizeProviderName,
  resolveProviderOrder,
  generateTextWithRouting,
  generateStructuredWithRouting,
  streamTextWithRouting,
} from "@/lib/ai/providers";

describe("Unified Vercel AI SDK Provider Routing", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
  });

  it("normalizes provider names including legacy 'gemini' alias", () => {
    expect(normalizeProviderName("gemini")).toBe("google");
    expect(normalizeProviderName("google")).toBe("google");
    expect(normalizeProviderName("openai")).toBe("openai");
    expect(normalizeProviderName("anthropic")).toBe("anthropic");
    expect(normalizeProviderName("unknown")).toBeNull();
  });

  it("reports zero configured providers and throws AiProviderNotConfiguredError when keys are missing", async () => {
    const status = getProviderStatus();
    expect(status.anyConfigured).toBe(false);
    expect(status.configuredProviders).toEqual([]);
    expect(status.defaultProvider).toBeNull();

    await expect(
      generateTextWithRouting({
        system: "You are a cofounder.",
        prompt: "Hello",
      })
    ).rejects.toBeInstanceOf(AiProviderNotConfiguredError);

    expect(() =>
      streamTextWithRouting({
        system: "You are a cofounder.",
        prompt: "Hello",
      })
    ).toThrow(AiProviderNotConfiguredError);

    await expect(
      generateStructuredWithRouting({
        schema: z.object({ ok: z.boolean() }),
        system: "Return JSON.",
        prompt: "Check.",
      })
    ).rejects.toBeInstanceOf(AiProviderNotConfiguredError);
  });

  it("orders configured providers with preferred provider first and falls back gracefully", () => {
    process.env.GEMINI_API_KEY = "gem-key";
    process.env.ANTHROPIC_API_KEY = "ant-key";

    expect(resolveProviderOrder("anthropic")).toEqual(["anthropic", "google"]);
    expect(resolveProviderOrder("openai")).toEqual(["google", "anthropic"]);
    expect(resolveProviderOrder("auto")).toEqual(["google", "anthropic"]);
  });

  it("falls back to secondary provider when primary provider returns an HTTP error", async () => {
    process.env.OPENAI_API_KEY = "openai-key";
    process.env.ANTHROPIC_API_KEY = "anthropic-key";

    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("openai.com")) {
        return new Response(JSON.stringify({ error: { message: "Rate limited" } }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-3-5-haiku-latest",
          content: [{ type: "text", text: "Fallback anthropic response." }],
          stop_reason: "end_turn",
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const result = await generateTextWithRouting({
      preferredProvider: "openai",
      system: "You are an executive partner.",
      prompt: "What should we prioritize?",
      maxOutputTokens: 200,
    });

    expect(result.provider).toBe("anthropic");
    expect(result.text).toBe("Fallback anthropic response.");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("validates structured Zod output from Vercel AI SDK", async () => {
    process.env.OPENAI_API_KEY = "openai-key";

    const schema = z.object({
      headline: z.string().min(1),
      tasks: z.array(z.string()).min(1),
    });

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "chatcmpl-1",
          object: "chat.completion",
          created: 1700000000,
          model: "gpt-4o-mini",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify({
                  headline: "Customer Discovery Sprint",
                  tasks: ["Interview 5 design partners"],
                }),
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 15, completion_tokens: 20, total_tokens: 35 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const out = await generateStructuredWithRouting({
      schema,
      preferredProvider: "openai",
      system: "Return structured sprint plan.",
      prompt: "Plan week 1.",
    });

    expect(out.provider).toBe("openai");
    expect(out.data.headline).toBe("Customer Discovery Sprint");
    expect(out.data.tasks).toEqual(["Interview 5 design partners"]);
  });
});
