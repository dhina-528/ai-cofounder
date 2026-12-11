import { generateObject, generateText, streamText, LanguageModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export type AIProviderName = "google" | "openai" | "anthropic";
export type AITaskKind =
  | "chat"
  | "strategic"
  | "research"
  | "analytical"
  | "creative"
  | "summarization";

export class AIProviderNotConfiguredError extends Error {
  constructor(message = "No AI provider API key is configured on the server.") {
    super(message);
    this.name = "AIProviderNotConfiguredError";
  }
}

export interface ProviderStatus {
  google: boolean;
  openai: boolean;
  anthropic: boolean;
  anyConfigured: boolean;
  defaultProvider: AIProviderName | null;
}

type TestModelFactory = (provider: AIProviderName, modelId: string) => LanguageModel;
let testModelOverride: TestModelFactory | null = null;

export function setTestModelProvider(factory: TestModelFactory | null) {
  testModelOverride = factory;
}

export function getProviderStatus(): ProviderStatus {
  const google = Boolean(
    process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY
  );
  const openai = Boolean(process.env.OPENAI_API_KEY);
  const anthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  const anyConfigured = google || openai || anthropic || testModelOverride !== null;

  const preferred = process.env.DEFAULT_AI_PROVIDER as AIProviderName | undefined;
  let defaultProvider: AIProviderName | null = null;
  if (preferred && ((preferred === "google" && google) || (preferred === "openai" && openai) || (preferred === "anthropic" && anthropic))) {
    defaultProvider = preferred;
  } else if (google) {
    defaultProvider = "google";
  } else if (openai) {
    defaultProvider = "openai";
  } else if (anthropic) {
    defaultProvider = "anthropic";
  } else if (testModelOverride) {
    defaultProvider = "google";
  }

  return { google, openai, anthropic, anyConfigured, defaultProvider };
}

const MODEL_ROUTING: Record<AIProviderName, Record<AITaskKind, string>> = {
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
    chat: "claude-3-5-haiku-latest",
    strategic: "claude-3-7-sonnet-latest",
    research: "claude-3-5-sonnet-latest",
    analytical: "claude-3-7-sonnet-latest",
    creative: "claude-3-5-sonnet-latest",
    summarization: "claude-3-5-haiku-latest",
  },
};

export function resolveLanguageModel(
  task: AITaskKind = "chat",
  preferredProvider?: AIProviderName
): { model: LanguageModel; provider: AIProviderName; modelId: string } {
  const status = getProviderStatus();
  if (!status.anyConfigured) {
    throw new AIProviderNotConfiguredError();
  }

  const order: AIProviderName[] = [];
  if (preferredProvider) order.push(preferredProvider);
  if (status.defaultProvider && !order.includes(status.defaultProvider)) {
    order.push(status.defaultProvider);
  }
  for (const p of ["google", "openai", "anthropic"] as AIProviderName[]) {
    if (!order.includes(p)) order.push(p);
  }

  for (const provider of order) {
    const modelId = MODEL_ROUTING[provider][task];
    if (testModelOverride) {
      return { model: testModelOverride(provider, modelId), provider, modelId };
    }
    if (provider === "google" && status.google) {
      const apiKey =
        process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || "";
      const google = createGoogleGenerativeAI({ apiKey });
      return { model: google(modelId), provider, modelId };
    }
    if (provider === "openai" && status.openai) {
      const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
      return { model: openai(modelId), provider, modelId };
    }
    if (provider === "anthropic" && status.anthropic) {
      const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      return { model: anthropic(modelId), provider, modelId };
    }
  }

  throw new AIProviderNotConfiguredError();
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
    ((promptTokens / 1_000_000) * r.inPer1M + (completionTokens / 1_000_000) * r.outPer1M).toFixed(6)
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
    await prisma.usageRecord.create({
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
  preferredProvider?: AIProviderName;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
}) {
  const { model, provider, modelId } = resolveLanguageModel(
    params.task ?? "chat",
    params.preferredProvider
  );

  const result = await generateText({
    model,
    system: params.system,
    prompt: params.prompt,
    maxOutputTokens: params.maxOutputTokens ?? 1800,
    abortSignal: AbortSignal.timeout(45_000),
  });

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
}

export async function generateStructuredAI<T extends z.ZodTypeAny>(params: {
  workspaceId: string;
  userId?: string | null;
  operation: string;
  task?: AITaskKind;
  preferredProvider?: AIProviderName;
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
  const { model, provider, modelId } = resolveLanguageModel(
    params.task ?? "analytical",
    params.preferredProvider
  );

  const result = await generateObject({
    model,
    system: params.system,
    prompt: params.prompt,
    schema: params.schema,
    abortSignal: AbortSignal.timeout(55_000),
  });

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
    object: result.object as z.infer<T>,
    provider,
    model: modelId,
    promptTokens,
    completionTokens,
    estimatedCostUsd: estimateTokenCostUsd(provider, promptTokens, completionTokens),
  };
}

export function streamChatAI(params: {
  task?: AITaskKind;
  preferredProvider?: AIProviderName;
  system: string;
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  onFinish?: (info: {
    text: string;
    provider: AIProviderName;
    model: string;
    promptTokens: number;
    completionTokens: number;
  }) => Promise<void> | void;
}) {
  const { model, provider, modelId } = resolveLanguageModel(
    params.task ?? "chat",
    params.preferredProvider
  );

  const result = streamText({
    model,
    system: params.system,
    messages: params.messages,
    maxOutputTokens: 2048,
    abortSignal: AbortSignal.timeout(60_000),
    onFinish: async (event) => {
      if (params.onFinish) {
        await params.onFinish({
          text: event.text,
          provider,
          model: modelId,
          promptTokens: event.usage?.inputTokens ?? 0,
          completionTokens: event.usage?.outputTokens ?? 0,
        });
      }
    },
  });

  return { result, provider, modelId };
}
