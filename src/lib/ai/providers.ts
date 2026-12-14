import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import {
  generateText,
  Output,
  streamText,
  type LanguageModel,
  type ModelMessage,
} from "ai";
import { z } from "zod";

export const aiProviderSchema = z.enum([
  "google",
  "gemini",
  "openai",
  "anthropic",
]);

export type CanonicalAiProvider = "google" | "openai" | "anthropic";
export type RequestedAiProvider =
  | CanonicalAiProvider
  | "gemini"
  | "auto"
  | "local_heuristic";

export interface ProviderStatus {
  google: boolean;
  openai: boolean;
  anthropic: boolean;
  configuredProviders: CanonicalAiProvider[];
  defaultProvider: CanonicalAiProvider | null;
  anyConfigured: boolean;
}

export interface ResolvedModel {
  provider: CanonicalAiProvider;
  /** Legacy-compatible provider identifier ("gemini" for google, else "openai"/"anthropic"). */
  legacyProviderName: "gemini" | "openai" | "anthropic";
  modelId: string;
  model: LanguageModel;
}

export class AiProviderNotConfiguredError extends Error {
  readonly code = "AI_PROVIDER_NOT_CONFIGURED";
  readonly statusCode = 503;

  constructor(
    message = "No AI provider API key is configured on the server. Set GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY), OPENAI_API_KEY, or ANTHROPIC_API_KEY."
  ) {
    super(message);
    this.name = "AiProviderNotConfiguredError";
  }
}

export class AiProviderExecutionError extends Error {
  readonly code = "AI_PROVIDER_EXECUTION_FAILED";
  readonly statusCode = 502;
  readonly attempts: Array<{ provider: CanonicalAiProvider; error: string }>;

  constructor(
    message: string,
    attempts: Array<{ provider: CanonicalAiProvider; error: string }>
  ) {
    super(message);
    this.name = "AiProviderExecutionError";
    this.attempts = attempts;
  }
}

const DEFAULT_ORDER: CanonicalAiProvider[] = ["google", "openai", "anthropic"];

export function normalizeProviderName(
  provider?: string | null
): CanonicalAiProvider | null {
  if (!provider) return null;
  const trimmed = provider.trim().toLowerCase();
  if (trimmed === "google" || trimmed === "gemini") return "google";
  if (trimmed === "openai") return "openai";
  if (trimmed === "anthropic") return "anthropic";
  return null;
}

export function toLegacyProviderName(
  provider: CanonicalAiProvider
): "gemini" | "openai" | "anthropic" {
  return provider === "google" ? "gemini" : provider;
}

function getServerApiKey(provider: CanonicalAiProvider): string | null {
  if (provider === "google") {
    const key =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      "";
    return key.length > 0 ? key : null;
  }
  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY?.trim() || "";
    return key.length > 0 ? key : null;
  }
  const key = process.env.ANTHROPIC_API_KEY?.trim() || "";
  return key.length > 0 ? key : null;
}

export function getDefaultModelId(provider: CanonicalAiProvider): string {
  if (provider === "google") {
    return process.env.AI_GOOGLE_MODEL?.trim() || "gemini-2.5-flash";
  }
  if (provider === "openai") {
    return process.env.AI_OPENAI_MODEL?.trim() || "gpt-4o-mini";
  }
  return process.env.AI_ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest";
}

export function getProviderStatus(): ProviderStatus {
  const google = getServerApiKey("google") !== null;
  const openai = getServerApiKey("openai") !== null;
  const anthropic = getServerApiKey("anthropic") !== null;

  const configuredProviders = DEFAULT_ORDER.filter((p) => {
    if (p === "google") return google;
    if (p === "openai") return openai;
    return anthropic;
  });

  return {
    google,
    openai,
    anthropic,
    configuredProviders,
    defaultProvider: configuredProviders[0] ?? null,
    anyConfigured: configuredProviders.length > 0,
  };
}

export function resolveProviderOrder(
  preferred?: RequestedAiProvider | string | null
): CanonicalAiProvider[] {
  const status = getProviderStatus();
  if (!status.anyConfigured) {
    return [];
  }

  const normalized = normalizeProviderName(preferred ?? undefined);
  const candidates: CanonicalAiProvider[] = normalized
    ? [normalized, ...DEFAULT_ORDER.filter((p) => p !== normalized)]
    : [...DEFAULT_ORDER];

  return candidates.filter((p) => status.configuredProviders.includes(p));
}

export function buildLanguageModel(
  provider: CanonicalAiProvider,
  modelIdOverride?: string
): ResolvedModel {
  const apiKey = getServerApiKey(provider);
  if (!apiKey) {
    throw new AiProviderNotConfiguredError(
      `API key for provider "${provider}" is not configured on the server.`
    );
  }

  const modelId = modelIdOverride?.trim() || getDefaultModelId(provider);

  if (provider === "google") {
    const google = createGoogleGenerativeAI({ apiKey });
    return {
      provider,
      legacyProviderName: "gemini",
      modelId,
      model: google(modelId),
    };
  }

  if (provider === "openai") {
    const openai = createOpenAI({ apiKey });
    return {
      provider,
      legacyProviderName: "openai",
      modelId,
      model: openai.chat(modelId),
    };
  }

  const anthropic = createAnthropic({ apiKey });
  return {
    provider,
    legacyProviderName: "anthropic",
    modelId,
    model: anthropic(modelId),
  };
}

export interface TextRoutingParams {
  preferredProvider?: RequestedAiProvider | string | null;
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface TextRoutingResult {
  text: string;
  provider: CanonicalAiProvider;
  legacyProviderName: "gemini" | "openai" | "anthropic";
  modelId: string;
}

export async function generateTextWithRouting(
  params: TextRoutingParams
): Promise<TextRoutingResult> {
  const order = resolveProviderOrder(params.preferredProvider);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const attempts: Array<{ provider: CanonicalAiProvider; error: string }> = [];

  for (const provider of order) {
    const resolved = buildLanguageModel(provider);
    try {
      const abortSignal = params.timeoutMs
        ? AbortSignal.timeout(params.timeoutMs)
        : undefined;

      const baseCall = {
        model: resolved.model,
        system: params.system,
        maxOutputTokens: params.maxOutputTokens ?? 1000,
        temperature: params.temperature ?? 0.6,
        maxRetries: 0,
        ...(abortSignal ? { abortSignal } : {}),
      };

      const result = params.messages
        ? await generateText({ ...baseCall, messages: params.messages })
        : await generateText({ ...baseCall, prompt: params.prompt ?? "" });

      const text = result.text?.trim();
      if (!text) {
        attempts.push({ provider, error: "Provider returned empty text." });
        continue;
      }

      return {
        text,
        provider,
        legacyProviderName: resolved.legacyProviderName,
        modelId: resolved.modelId,
      };
    } catch (err) {
      attempts.push({
        provider,
        error: err instanceof Error ? err.message : "Unknown provider error",
      });
    }
  }

  throw new AiProviderExecutionError(
    `All configured AI providers failed (${attempts.map((a) => `${a.provider}: ${a.error}`).join("; ")})`,
    attempts
  );
}

export function streamTextWithRouting(params: TextRoutingParams) {
  const order = resolveProviderOrder(params.preferredProvider);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const provider = order[0];
  const resolved = buildLanguageModel(provider);

  const baseCall = {
    model: resolved.model,
    system: params.system,
    maxOutputTokens: params.maxOutputTokens ?? 1000,
    temperature: params.temperature ?? 0.6,
  };

  const result = params.messages
    ? streamText({ ...baseCall, messages: params.messages })
    : streamText({ ...baseCall, prompt: params.prompt ?? "" });

  return {
    result,
    provider,
    legacyProviderName: resolved.legacyProviderName,
    modelId: resolved.modelId,
  };
}

export interface StructuredRoutingParams<TSchema extends z.ZodTypeAny> {
  schema: TSchema;
  preferredProvider?: RequestedAiProvider | string | null;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export async function generateStructuredWithRouting<TSchema extends z.ZodTypeAny>(
  params: StructuredRoutingParams<TSchema>
): Promise<{
  data: z.infer<TSchema>;
  provider: CanonicalAiProvider;
  legacyProviderName: "gemini" | "openai" | "anthropic";
  modelId: string;
}> {
  const order = resolveProviderOrder(params.preferredProvider);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const attempts: Array<{ provider: CanonicalAiProvider; error: string }> = [];

  for (const provider of order) {
    const resolved = buildLanguageModel(provider);
    try {
      const abortSignal = params.timeoutMs
        ? AbortSignal.timeout(params.timeoutMs)
        : undefined;

      const result = await generateText({
        model: resolved.model,
        system: params.system,
        prompt: params.prompt,
        output: Output.object({ schema: params.schema }),
        maxOutputTokens: params.maxOutputTokens ?? 1800,
        temperature: params.temperature ?? 0.4,
        maxRetries: 0,
        ...(abortSignal ? { abortSignal } : {}),
      });

      const parsed = params.schema.safeParse(result.output);
      if (!parsed.success) {
        attempts.push({
          provider,
          error: `Zod validation failed: ${parsed.error.issues[0]?.message ?? "invalid output"}`,
        });
        continue;
      }

      return {
        data: parsed.data,
        provider,
        legacyProviderName: resolved.legacyProviderName,
        modelId: resolved.modelId,
      };
    } catch (err) {
      attempts.push({
        provider,
        error: err instanceof Error ? err.message : "Unknown structured generation error",
      });
    }
  }

  throw new AiProviderExecutionError(
    `Structured generation failed across all configured providers (${attempts
      .map((a) => `${a.provider}: ${a.error}`)
      .join("; ")})`,
    attempts
  );
}

// --- Compatibility Failover API (Phase 2 Agent Runner & Streaming Chat) ---

export type LlmProvider = "gemini" | "openai" | "anthropic";
export type PreferredLlmProvider = LlmProvider | "google" | "local_heuristic" | "auto";

export const DEFAULT_PROVIDER_ORDER: readonly LlmProvider[] = [
  "gemini",
  "openai",
  "anthropic",
];

export const DEFAULT_MODEL_BY_PROVIDER: Record<LlmProvider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
};

const PROVIDER_TIMEOUT_MS = 15000;

export interface ProviderFailureDetail {
  provider: LlmProvider;
  error: string;
}

export type StructuredGenerationResult<T> =
  | { ok: true; data: T; provider: LlmProvider; modelId: string }
  | { ok: false; reason: string; errors?: ProviderFailureDetail[] };

export type TextGenerationResult =
  | { ok: true; text: string; provider: LlmProvider; modelId: string }
  | { ok: false; reason: string; errors?: ProviderFailureDetail[] };

export type TextStreamResult =
  | {
      ok: true;
      result: ReturnType<typeof streamText>;
      provider: LlmProvider;
      modelId: string;
    }
  | { ok: false; reason: string; errors?: ProviderFailureDetail[] };

export function hasAnyLlmKey(): boolean {
  return getProviderStatus().anyConfigured;
}

export function getOrderedProviders(
  preferred?: PreferredLlmProvider | string | null
): LlmProvider[] {
  if (preferred === "local_heuristic") return [];
  const normalized = normalizeProviderName(preferred ?? undefined);
  if (normalized) {
    const legacy = toLegacyProviderName(normalized);
    return [legacy, ...DEFAULT_PROVIDER_ORDER.filter((p) => p !== legacy)];
  }
  return [...DEFAULT_PROVIDER_ORDER];
}

const ANTHROPIC_HINTS: Array<[RegExp, string]> = [
  [/claude[\s-]*3\.7/i, "claude-3-7-sonnet-20250219"],
  [/claude[\s-]*3\.5[\s-]*sonnet/i, "claude-3-5-sonnet-20241022"],
  [/claude[\s-]*3\.5[\s-]*haiku/i, "claude-3-5-haiku-latest"],
];

const OPENAI_HINTS: Array<[RegExp, string]> = [
  [/gpt-4o-mini/i, "gpt-4o-mini"],
  [/gpt-4o/i, "gpt-4o"],
];

const GEMINI_HINTS: Array<[RegExp, string]> = [
  [/gemini[\s-]*2\.5[\s-]*pro/i, "gemini-2.5-pro"],
  [/gemini[\s-]*2\.5[\s-]*flash/i, "gemini-2.5-flash"],
  [/gemini[\s-]*2\.0[\s-]*flash/i, "gemini-2.0-flash"],
];

export function resolveModelIdForProvider(
  provider: LlmProvider,
  agentModelHint?: string | null
): string {
  const hint = agentModelHint?.trim() ?? "";
  if (hint) {
    const rules =
      provider === "anthropic"
        ? ANTHROPIC_HINTS
        : provider === "openai"
        ? OPENAI_HINTS
        : GEMINI_HINTS;
    for (const [pattern, modelId] of rules) {
      if (pattern.test(hint)) return modelId;
    }
  }
  return DEFAULT_MODEL_BY_PROVIDER[provider];
}

function toCanonical(provider: LlmProvider): CanonicalAiProvider {
  return provider === "gemini" ? "google" : provider;
}

export async function generateStructuredWithFailover<T extends z.ZodTypeAny>(options: {
  schema: T;
  system: string;
  prompt: string;
  preferredProvider?: PreferredLlmProvider | string | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<StructuredGenerationResult<z.infer<T>>> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter((p) => getServerApiKey(toCanonical(p)) !== null);
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const resolved = buildLanguageModel(toCanonical(provider), modelId);
      const response = await generateText({
        model: resolved.model,
        system: options.system,
        prompt: options.prompt,
        output: Output.object({ schema: options.schema }),
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 2500,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(timeoutMs),
      });
      const parsed = options.schema.safeParse(response.output);
      if (parsed.success) {
        return { ok: true, data: parsed.data, provider, modelId };
      }
      errors.push({ provider, error: "Structured output failed validation." });
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ok: false, reason: "all_providers_failed", errors };
}

export async function generateTextWithFailover(options: {
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  preferredProvider?: PreferredLlmProvider | string | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<TextGenerationResult> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter((p) => getServerApiKey(toCanonical(p)) !== null);
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const resolved = buildLanguageModel(toCanonical(provider), modelId);
      const baseCall = {
        model: resolved.model,
        system: options.system,
        temperature: options.temperature ?? 0.7,
        maxOutputTokens: options.maxOutputTokens ?? 1200,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(timeoutMs),
      };
      const response = options.messages
        ? await generateText({ ...baseCall, messages: options.messages })
        : await generateText({ ...baseCall, prompt: options.prompt ?? "" });
      const text = response.text?.trim();
      if (text) return { ok: true, text, provider, modelId };
      errors.push({ provider, error: "Generated text response was empty." });
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ok: false, reason: "all_providers_failed", errors };
}

export function streamTextWithFailover(options: {
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  preferredProvider?: PreferredLlmProvider | string | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): TextStreamResult {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter((p) => getServerApiKey(toCanonical(p)) !== null);
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const resolved = buildLanguageModel(toCanonical(provider), modelId);
      const baseCall = {
        model: resolved.model,
        system: options.system,
        temperature: options.temperature ?? 0.7,
        maxOutputTokens: options.maxOutputTokens ?? 1200,
        abortSignal: AbortSignal.timeout(timeoutMs),
      };
      const result = options.messages
        ? streamText({ ...baseCall, messages: options.messages })
        : streamText({ ...baseCall, prompt: options.prompt ?? "" });
      return { ok: true, result, provider, modelId };
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ok: false, reason: "all_providers_failed", errors };
}
