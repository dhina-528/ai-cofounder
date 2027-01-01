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
import { prisma } from "@/lib/prisma";
import type { ByokKeyOverrides } from "@/lib/ai/byok";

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
const GOOGLE_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
] as const;

function getCandidateModelIds(
  provider: CanonicalAiProvider,
  primaryModelId: string
): string[] {
  if (provider !== "google") {
    return [primaryModelId];
  }
  const seen = new Set<string>([primaryModelId]);
  const candidates = [primaryModelId];
  for (const fallback of GOOGLE_FALLBACK_MODELS) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      candidates.push(fallback);
    }
  }
  return candidates;
}

function isGoogleModelFallbackError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const statusCode =
    "statusCode" in err && typeof err.statusCode === "number"
      ? err.statusCode
      : undefined;
  if (statusCode === 404 || statusCode === 503) return true;
  const message =
    err instanceof Error
      ? err.message
      : "message" in err && typeof err.message === "string"
      ? err.message
      : "";
  return /no longer available|not found|not_found|not supported|high demand/i.test(
    message
  );
}

function isTransientProviderError(
  err: unknown,
  allowRateLimit: boolean
): boolean {
  if (!err || typeof err !== "object") return false;
  const statusCode =
    "statusCode" in err && typeof err.statusCode === "number"
      ? err.statusCode
      : undefined;
  if (statusCode === 502 || statusCode === 503 || statusCode === 504) {
    return true;
  }
  if (allowRateLimit && statusCode === 429) {
    return true;
  }
  const message =
    err instanceof Error
      ? err.message
      : "message" in err && typeof err.message === "string"
      ? err.message
      : "";
  if (allowRateLimit && /rate limit|too many requests|quota/i.test(message)) {
    return true;
  }
  return /econnreset|etimedout|bad gateway|gateway timeout|temporarily unavailable|overloaded/i.test(
    message
  );
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason ?? new Error("Operation aborted");
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Operation aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function runWithTransientRetry<T>(
  fn: () => Promise<T>,
  options: {
    allowRateLimit: boolean;
    abortSignal?: AbortSignal;
    retryDelayMs?: number;
  }
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (
      options.abortSignal?.aborted ||
      !isTransientProviderError(err, options.allowRateLimit)
    ) {
      throw err;
    }
    await sleepWithAbort(options.retryDelayMs ?? 200, options.abortSignal);
    return await fn();
  }
}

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

function getServerApiKey(
  provider: CanonicalAiProvider,
  byokKeys?: ByokKeyOverrides | null
): string | null {
  const override = byokKeys?.[provider]?.trim();
  if (override && override.length > 0) {
    return override;
  }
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
  return process.env.AI_ANTHROPIC_MODEL?.trim() || "claude-haiku-4-5";
}

export function getProviderStatus(
  byokKeys?: ByokKeyOverrides | null
): ProviderStatus {
  const google = getServerApiKey("google", byokKeys) !== null;
  const openai = getServerApiKey("openai", byokKeys) !== null;
  const anthropic = getServerApiKey("anthropic", byokKeys) !== null;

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
  preferred?: RequestedAiProvider | string | null,
  byokKeys?: ByokKeyOverrides | null
): CanonicalAiProvider[] {
  const status = getProviderStatus(byokKeys);
  if (!status.anyConfigured) {
    return [];
  }

  const normalized = normalizeProviderName(preferred ?? undefined);
  const byokFirst = DEFAULT_ORDER.filter((p) => Boolean(byokKeys?.[p]?.trim()));
  const baseOrder: CanonicalAiProvider[] =
    byokFirst.length > 0
      ? [...byokFirst, ...DEFAULT_ORDER.filter((p) => !byokFirst.includes(p))]
      : [...DEFAULT_ORDER];

  const candidates: CanonicalAiProvider[] = normalized
    ? [normalized, ...baseOrder.filter((p) => p !== normalized)]
    : baseOrder;

  return candidates.filter((p) => status.configuredProviders.includes(p));
}

export function buildLanguageModel(
  provider: CanonicalAiProvider,
  modelIdOverride?: string,
  byokKeys?: ByokKeyOverrides | null
): ResolvedModel {
  const apiKey = getServerApiKey(provider, byokKeys);
  if (!apiKey) {
    throw new AiProviderNotConfiguredError(
      `API key for provider "${provider}" is not configured.`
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
  byokKeys?: ByokKeyOverrides | null;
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
  const order = resolveProviderOrder(params.preferredProvider, params.byokKeys);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const attempts: Array<{ provider: CanonicalAiProvider; error: string }> = [];

  for (const provider of order) {
    const primaryModelId = getDefaultModelId(provider);
    const candidateModels = getCandidateModelIds(provider, primaryModelId);
    for (const modelId of candidateModels) {
      const resolved = buildLanguageModel(provider, modelId, params.byokKeys);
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

        const result = await runWithTransientRetry(
          () =>
            params.messages
              ? generateText({ ...baseCall, messages: params.messages })
              : generateText({ ...baseCall, prompt: params.prompt ?? "" }),
          {
            allowRateLimit: order.length === 1,
            abortSignal,
          }
        );

        const text = result.text?.trim();
        if (!text) {
          attempts.push({ provider, error: "Provider returned empty text." });
          break;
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
        if (provider !== "google" || !isGoogleModelFallbackError(err)) {
          break;
        }
      }
    }
  }

  throw new AiProviderExecutionError(
    `All configured AI providers failed (${attempts.map((a) => `${a.provider}: ${a.error}`).join("; ")})`,
    attempts
  );
}

export function streamTextWithRouting(params: TextRoutingParams) {
  const order = resolveProviderOrder(params.preferredProvider, params.byokKeys);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const provider = order[0];
  const resolved = buildLanguageModel(provider, undefined, params.byokKeys);
  const abortSignal = params.timeoutMs
    ? AbortSignal.timeout(params.timeoutMs)
    : undefined;

  const baseCall = {
    model: resolved.model,
    system: params.system,
    maxOutputTokens: params.maxOutputTokens ?? 1000,
    temperature: params.temperature ?? 0.6,
    ...(abortSignal ? { abortSignal } : {}),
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
  byokKeys?: ByokKeyOverrides | null;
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
  const order = resolveProviderOrder(params.preferredProvider, params.byokKeys);
  if (order.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  const attempts: Array<{ provider: CanonicalAiProvider; error: string }> = [];

  for (const provider of order) {
    const primaryModelId = getDefaultModelId(provider);
    const candidateModels = getCandidateModelIds(provider, primaryModelId);
    for (const modelId of candidateModels) {
      const resolved = buildLanguageModel(provider, modelId, params.byokKeys);
      try {
        const abortSignal = params.timeoutMs
          ? AbortSignal.timeout(params.timeoutMs)
          : undefined;

        const result = await runWithTransientRetry(
          () =>
            generateText({
              model: resolved.model,
              system: params.system,
              prompt: params.prompt,
              output: Output.object({ schema: params.schema }),
              maxOutputTokens: params.maxOutputTokens ?? 1800,
              temperature: params.temperature ?? 0.4,
              maxRetries: 0,
              ...(abortSignal ? { abortSignal } : {}),
            }),
          {
            allowRateLimit: order.length === 1,
            abortSignal,
          }
        );

        const parsed = params.schema.safeParse(result.output);
        if (!parsed.success) {
          attempts.push({
            provider,
            error: `Zod validation failed: ${parsed.error.issues[0]?.message ?? "invalid output"}`,
          });
          break;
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
        if (provider !== "google" || !isGoogleModelFallbackError(err)) {
          break;
        }
      }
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
  anthropic: "claude-haiku-4-5",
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

export function hasAnyLlmKey(byokKeys?: ByokKeyOverrides | null): boolean {
  return getProviderStatus(byokKeys).anyConfigured;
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
  [/claude[\s-]*sonnet[\s-]*4[\s.-]*6/i, "claude-sonnet-4-6"],
  [/claude[\s-]*sonnet[\s-]*4[\s.-]*5|claude[\s-]*3\.7/i, "claude-sonnet-4-5"],
  [/claude[\s-]*3\.5[\s-]*sonnet/i, "claude-sonnet-4-5"],
  [/claude[\s-]*haiku[\s-]*4[\s.-]*5|claude[\s-]*3\.5[\s-]*haiku/i, "claude-haiku-4-5"],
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
  byokKeys?: ByokKeyOverrides | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<StructuredGenerationResult<z.infer<T>>> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter(
    (p) => getServerApiKey(toCanonical(p), options.byokKeys) !== null
  );
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const canonical = toCanonical(provider);
    const primaryModelId = resolveModelIdForProvider(provider, options.agentModel);
    for (const modelId of getCandidateModelIds(canonical, primaryModelId)) {
      try {
        const resolved = buildLanguageModel(canonical, modelId, options.byokKeys);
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
        break;
      } catch (error) {
        errors.push({
          provider,
          error: error instanceof Error ? error.message : String(error),
        });
        if (canonical !== "google" || !isGoogleModelFallbackError(error)) {
          break;
        }
      }
    }
  }
  return { ok: false, reason: "all_providers_failed", errors };
}

export async function generateTextWithFailover(options: {
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  preferredProvider?: PreferredLlmProvider | string | null;
  byokKeys?: ByokKeyOverrides | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<TextGenerationResult> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter(
    (p) => getServerApiKey(toCanonical(p), options.byokKeys) !== null
  );
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const canonical = toCanonical(provider);
    const primaryModelId = resolveModelIdForProvider(provider, options.agentModel);
    for (const modelId of getCandidateModelIds(canonical, primaryModelId)) {
      try {
        const resolved = buildLanguageModel(canonical, modelId, options.byokKeys);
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
        break;
      } catch (error) {
        errors.push({
          provider,
          error: error instanceof Error ? error.message : String(error),
        });
        if (canonical !== "google" || !isGoogleModelFallbackError(error)) {
          break;
        }
      }
    }
  }
  return { ok: false, reason: "all_providers_failed", errors };
}

export function streamTextWithFailover(options: {
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  preferredProvider?: PreferredLlmProvider | string | null;
  byokKeys?: ByokKeyOverrides | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): TextStreamResult {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) return { ok: false, reason: "local_heuristic_selected" };
  const available = ordered.filter(
    (p) => getServerApiKey(toCanonical(p), options.byokKeys) !== null
  );
  if (available.length === 0) return { ok: false, reason: "no_api_keys_configured" };

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const provider of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const resolved = buildLanguageModel(
        toCanonical(provider),
        modelId,
        options.byokKeys
      );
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

// --- Platform Task-Tier Routing & Usage Metering API ---

export type AIProviderName = CanonicalAiProvider;
export type AITaskKind =
  | "chat"
  | "strategic"
  | "research"
  | "analytical"
  | "creative"
  | "summarization";

export const AIProviderNotConfiguredError = AiProviderNotConfiguredError;

const TASK_MODEL_ROUTING: Record<AIProviderName, Record<AITaskKind, string>> = {
  google: {
    chat: "gemini-2.5-flash",
    strategic: "gemini-2.5-pro",
    research: "gemini-2.5-flash",
    analytical: "gemini-2.5-pro",
    creative: "gemini-2.5-flash",
    summarization: "gemini-2.5-flash",
  },
  openai: {
    chat: "gpt-4o-mini",
    strategic: "gpt-4o",
    research: "gpt-4o-mini",
    analytical: "gpt-4o",
    creative: "gpt-4o-mini",
    summarization: "gpt-4o-mini",
  },
  anthropic: {
    chat: "claude-haiku-4-5",
    strategic: "claude-sonnet-4-6",
    research: "claude-sonnet-4-5",
    analytical: "claude-sonnet-4-6",
    creative: "claude-sonnet-4-5",
    summarization: "claude-haiku-4-5",
  },
};

export function resolveLanguageModel(
  task: AITaskKind = "chat",
  preferredProvider?: AIProviderName | RequestedAiProvider | null,
  byokKeys?: ByokKeyOverrides | null
): { model: LanguageModel; provider: AIProviderName; modelId: string } {
  const ordered = resolveProviderOrder(preferredProvider, byokKeys);
  if (ordered.length === 0) {
    throw new AiProviderNotConfiguredError(
      "No AI provider API key is configured on the server."
    );
  }
  const provider = ordered[0];
  const modelId = TASK_MODEL_ROUTING[provider][task];
  const resolved = buildLanguageModel(provider, modelId, byokKeys);
  return { model: resolved.model, provider, modelId: resolved.modelId };
}

export function estimateTokenCostUsd(
  provider: AIProviderName,
  promptTokens: number,
  completionTokens: number
): number {
  const rates: Record<AIProviderName, { inPer1M: number; outPer1M: number }> = {
    google: { inPer1M: 0.15, outPer1M: 0.6 },
    openai: { inPer1M: 0.5, outPer1M: 1.5 },
    anthropic: { inPer1M: 1.0, outPer1M: 5.0 },
  };
  const r = rates[provider];
  return Number(
    (
      (promptTokens / 1_000_000) * r.inPer1M +
      (completionTokens / 1_000_000) * r.outPer1M
    ).toFixed(6)
  );
}

export async function recordUsage(params: {
  workspaceId: string;
  userId?: string | null;
  provider: AIProviderName;
  model: string;
  operation: string;
  promptTokens: number;
  completionTokens: number;
}) {
  try {
    await prisma.usageRecord?.create({
      data: {
        workspaceId: params.workspaceId,
        userId: params.userId ?? null,
        provider: params.provider,
        model: params.model,
        operation: params.operation,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        estimatedCostUsd: estimateTokenCostUsd(
          params.provider,
          params.promptTokens,
          params.completionTokens
        ),
      },
    });
  } catch (err) {
    console.error("Failed to record AI usage:", err);
  }
}

export async function generateTextAI(params: {
  workspaceId: string;
  userId?: string | null;
  operation: string;
  task?: AITaskKind;
  preferredProvider?: AIProviderName | RequestedAiProvider | null;
  byokKeys?: ByokKeyOverrides | null;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
}) {
  const ordered = resolveProviderOrder(params.preferredProvider, params.byokKeys);
  if (ordered.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  let lastError: unknown;
  for (const provider of ordered) {
    const primaryModelId = TASK_MODEL_ROUTING[provider][params.task ?? "chat"];
    for (const modelId of getCandidateModelIds(provider, primaryModelId)) {
      try {
        const { model } = buildLanguageModel(provider, modelId, params.byokKeys);
        const abortSignal = AbortSignal.timeout(45_000);
        const result = await runWithTransientRetry(
          () =>
            generateText({
              model,
              system: params.system,
              prompt: params.prompt,
              maxOutputTokens: params.maxOutputTokens ?? 1800,
              abortSignal,
            }),
          {
            allowRateLimit: ordered.length === 1,
            abortSignal,
          }
        );
        const promptTokens = result.usage?.inputTokens ?? 0;
        const completionTokens = result.usage?.outputTokens ?? 0;
        await recordUsage({
          workspaceId: params.workspaceId,
          userId: params.userId,
          provider,
          model: modelId,
          operation: params.operation,
          promptTokens,
          completionTokens,
        });
        return {
          text: result.text,
          provider,
          model: modelId,
          promptTokens,
          completionTokens,
          estimatedCostUsd: estimateTokenCostUsd(provider, promptTokens, completionTokens),
        };
      } catch (err) {
        lastError = err;
        if (provider !== "google" || !isGoogleModelFallbackError(err)) {
          break;
        }
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All configured AI providers failed.");
}

export async function generateStructuredAI<T extends z.ZodTypeAny>(params: {
  workspaceId: string;
  userId?: string | null;
  operation: string;
  task?: AITaskKind;
  preferredProvider?: AIProviderName | RequestedAiProvider | null;
  byokKeys?: ByokKeyOverrides | null;
  system: string;
  prompt: string;
  schema: T;
}): Promise<{
  object: z.infer<T>;
  provider: AIProviderName;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
}> {
  const ordered = resolveProviderOrder(params.preferredProvider, params.byokKeys);
  if (ordered.length === 0) {
    throw new AiProviderNotConfiguredError();
  }

  let lastError: unknown;
  for (const provider of ordered) {
    const primaryModelId = TASK_MODEL_ROUTING[provider][params.task ?? "analytical"];
    for (const modelId of getCandidateModelIds(provider, primaryModelId)) {
      try {
        const { model } = buildLanguageModel(provider, modelId, params.byokKeys);
        const abortSignal = AbortSignal.timeout(55_000);
        const result = await runWithTransientRetry(
          () =>
            generateText({
              model,
              system: params.system,
              prompt: params.prompt,
              output: Output.object({ schema: params.schema }),
              maxOutputTokens: 3200,
              abortSignal,
            }),
          {
            allowRateLimit: ordered.length === 1,
            abortSignal,
          }
        );
        const parsed = params.schema.safeParse(result.output);
        if (!parsed.success) {
          throw new Error(
            `Structured AI response failed Zod validation: ${parsed.error.issues[0]?.message ?? "invalid shape"}`
          );
        }
        const promptTokens = result.usage?.inputTokens ?? 0;
        const completionTokens = result.usage?.outputTokens ?? 0;
        await recordUsage({
          workspaceId: params.workspaceId,
          userId: params.userId,
          provider,
          model: modelId,
          operation: params.operation,
          promptTokens,
          completionTokens,
        });
        return {
          object: parsed.data,
          provider,
          model: modelId,
          promptTokens,
          completionTokens,
          estimatedCostUsd: estimateTokenCostUsd(provider, promptTokens, completionTokens),
        };
      } catch (err) {
        lastError = err;
        if (provider !== "google" || !isGoogleModelFallbackError(err)) {
          break;
        }
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Structured AI execution failed across all providers.");
}
