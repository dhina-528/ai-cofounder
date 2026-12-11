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

export type LlmProvider = "gemini" | "openai" | "anthropic";
export type PreferredLlmProvider = LlmProvider | "local_heuristic" | "auto";

export const DEFAULT_PROVIDER_ORDER: readonly LlmProvider[] = [
  "gemini",
  "openai",
  "anthropic",
];

export const DEFAULT_MODEL_BY_PROVIDER: Record<LlmProvider, string> = {
  gemini: "gemini-1.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-20241022",
};

const PROVIDER_TIMEOUT_MS = 15000;

export interface ProviderFailureDetail {
  provider: LlmProvider;
  error: string;
}

export type StructuredGenerationResult<T> =
  | {
      ok: true;
      data: T;
      provider: LlmProvider;
      modelId: string;
    }
  | {
      ok: false;
      reason: string;
      errors?: ProviderFailureDetail[];
    };

export type TextGenerationResult =
  | {
      ok: true;
      text: string;
      provider: LlmProvider;
      modelId: string;
    }
  | {
      ok: false;
      reason: string;
      errors?: ProviderFailureDetail[];
    };

export type TextStreamResult =
  | {
      ok: true;
      result: ReturnType<typeof streamText>;
      provider: LlmProvider;
      modelId: string;
    }
  | {
      ok: false;
      reason: string;
      errors?: ProviderFailureDetail[];
    };

export function getProviderApiKey(provider: LlmProvider): string | null {
  if (provider === "gemini") {
    const key = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      ""
    ).trim();
    return key || null;
  }
  if (provider === "openai") {
    const key = (process.env.OPENAI_API_KEY || "").trim();
    return key || null;
  }
  const key = (process.env.ANTHROPIC_API_KEY || "").trim();
  return key || null;
}

export function hasAnyLlmKey(): boolean {
  return DEFAULT_PROVIDER_ORDER.some((p) => getProviderApiKey(p) !== null);
}

export function getOrderedProviders(
  preferred?: PreferredLlmProvider | string | null
): LlmProvider[] {
  if (preferred === "local_heuristic") {
    return [];
  }
  if (preferred === "gemini" || preferred === "openai" || preferred === "anthropic") {
    return [preferred, ...DEFAULT_PROVIDER_ORDER.filter((p) => p !== preferred)];
  }
  return [...DEFAULT_PROVIDER_ORDER];
}

const ANTHROPIC_HINTS: Array<[RegExp, string]> = [
  [/claude[-_\s]?3\.?7[-_\s]?sonnet/i, "claude-3-7-sonnet-20250219"],
  [/claude[-_\s]?3\.?5[-_\s]?sonnet/i, "claude-3-5-sonnet-20241022"],
  [/claude[-_\s]?3\.?5[-_\s]?haiku/i, "claude-3-5-haiku-20241022"],
  [/claude[-_\s]?sonnet[-_\s]?4/i, "claude-sonnet-4-20250514"],
];

const OPENAI_HINTS: Array<[RegExp, string]> = [
  [/gpt[-_\s]?4o[-_\s]?mini/i, "gpt-4o-mini"],
  [/gpt[-_\s]?4o/i, "gpt-4o"],
  [/gpt[-_\s]?4\.1[-_\s]?mini/i, "gpt-4.1-mini"],
  [/gpt[-_\s]?4\.1/i, "gpt-4.1"],
];

const GEMINI_HINTS: Array<[RegExp, string]> = [
  [/gemini[-_\s]?2\.?5[-_\s]?flash/i, "gemini-2.5-flash"],
  [/gemini[-_\s]?2\.?0[-_\s]?flash/i, "gemini-2.0-flash"],
  [/gemini[-_\s]?1\.?5[-_\s]?pro/i, "gemini-1.5-pro"],
  [/gemini[-_\s]?1\.?5[-_\s]?flash/i, "gemini-1.5-flash"],
];

/**
 * Maps an optional agent model hint or raw model identifier to a valid model ID
 * for the target provider, falling back to that provider's default model.
 */
export function resolveModelIdForProvider(
  provider: LlmProvider,
  agentModel?: string
): string {
  const hint = agentModel?.trim();
  if (!hint) {
    return DEFAULT_MODEL_BY_PROVIDER[provider];
  }

  if (provider === "gemini") {
    if (/^gemini-[a-z0-9.-]+$/i.test(hint)) return hint.toLowerCase();
    for (const [pattern, modelId] of GEMINI_HINTS) {
      if (pattern.test(hint)) return modelId;
    }
    return DEFAULT_MODEL_BY_PROVIDER.gemini;
  }

  if (provider === "openai") {
    if (/^(gpt-|o[134]-|o[134]$)[a-z0-9.-]*$/i.test(hint)) {
      return hint.toLowerCase();
    }
    for (const [pattern, modelId] of OPENAI_HINTS) {
      if (pattern.test(hint)) return modelId;
    }
    return DEFAULT_MODEL_BY_PROVIDER.openai;
  }

  if (/^claude-[a-z0-9.-]+$/i.test(hint)) return hint.toLowerCase();
  for (const [pattern, modelId] of ANTHROPIC_HINTS) {
    if (pattern.test(hint)) return modelId;
  }
  return DEFAULT_MODEL_BY_PROVIDER.anthropic;
}

function createProviderLanguageModel(
  provider: LlmProvider,
  apiKey: string,
  modelId: string
): LanguageModel {
  if (provider === "gemini") {
    const google = createGoogleGenerativeAI({ apiKey });
    return google(modelId);
  }
  if (provider === "openai") {
    const openai = createOpenAI({ apiKey });
    return openai(modelId);
  }
  const anthropic = createAnthropic({ apiKey });
  return anthropic(modelId);
}

export interface GenerateStructuredOptions<T> {
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  preferredProvider?: PreferredLlmProvider | string | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export async function generateStructuredWithFailover<T>(
  options: GenerateStructuredOptions<T>
): Promise<StructuredGenerationResult<T>> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) {
    return { ok: false, reason: "local_heuristic_selected" };
  }

  const available = ordered
    .map((provider) => ({ provider, apiKey: getProviderApiKey(provider) }))
    .filter((entry): entry is { provider: LlmProvider; apiKey: string } =>
      Boolean(entry.apiKey)
    );

  if (available.length === 0) {
    return { ok: false, reason: "no_api_keys_configured" };
  }

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const { provider, apiKey } of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const model = createProviderLanguageModel(provider, apiKey, modelId);
      const response = await generateText({
        model,
        system: options.system,
        prompt: options.prompt,
        output: Output.object({ schema: options.schema }),
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 2500,
        abortSignal: AbortSignal.timeout(timeoutMs),
      });

      if (response.output !== undefined && response.output !== null) {
        return {
          ok: true,
          data: response.output,
          provider,
          modelId,
        };
      }

      errors.push({
        provider,
        error: "Structured output was empty.",
      });
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    ok: false,
    reason: "all_providers_failed",
    errors,
  };
}

export interface GenerateTextFailoverOptions {
  system: string;
  prompt?: string;
  messages?: ModelMessage[];
  preferredProvider?: PreferredLlmProvider | string | null;
  agentModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export async function generateTextWithFailover(
  options: GenerateTextFailoverOptions
): Promise<TextGenerationResult> {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) {
    return { ok: false, reason: "local_heuristic_selected" };
  }

  const available = ordered
    .map((provider) => ({ provider, apiKey: getProviderApiKey(provider) }))
    .filter((entry): entry is { provider: LlmProvider; apiKey: string } =>
      Boolean(entry.apiKey)
    );

  if (available.length === 0) {
    return { ok: false, reason: "no_api_keys_configured" };
  }

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const { provider, apiKey } of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const model = createProviderLanguageModel(provider, apiKey, modelId);
      const promptInput = options.messages
        ? { messages: options.messages }
        : { prompt: options.prompt ?? "" };

      const response = await generateText({
        model,
        system: options.system,
        ...promptInput,
        temperature: options.temperature ?? 0.7,
        maxOutputTokens: options.maxOutputTokens ?? 1200,
        abortSignal: AbortSignal.timeout(timeoutMs),
      });

      const text = response.text.trim();
      if (text) {
        return {
          ok: true,
          text,
          provider,
          modelId,
        };
      }

      errors.push({
        provider,
        error: "Generated text response was empty.",
      });
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    ok: false,
    reason: "all_providers_failed",
    errors,
  };
}

export function streamTextWithFailover(
  options: GenerateTextFailoverOptions
): TextStreamResult {
  const ordered = getOrderedProviders(options.preferredProvider);
  if (ordered.length === 0) {
    return { ok: false, reason: "local_heuristic_selected" };
  }

  const available = ordered
    .map((provider) => ({ provider, apiKey: getProviderApiKey(provider) }))
    .filter((entry): entry is { provider: LlmProvider; apiKey: string } =>
      Boolean(entry.apiKey)
    );

  if (available.length === 0) {
    return { ok: false, reason: "no_api_keys_configured" };
  }

  const errors: ProviderFailureDetail[] = [];
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  for (const { provider, apiKey } of available) {
    const modelId = resolveModelIdForProvider(provider, options.agentModel);
    try {
      const model = createProviderLanguageModel(provider, apiKey, modelId);
      const promptInput = options.messages
        ? { messages: options.messages }
        : { prompt: options.prompt ?? "" };

      const result = streamText({
        model,
        system: options.system,
        ...promptInput,
        temperature: options.temperature ?? 0.7,
        maxOutputTokens: options.maxOutputTokens ?? 1200,
        abortSignal: AbortSignal.timeout(timeoutMs),
      });

      return {
        ok: true,
        result,
        provider,
        modelId,
      };
    } catch (error) {
      errors.push({
        provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    ok: false,
    reason: "all_providers_failed",
    errors,
  };
}
