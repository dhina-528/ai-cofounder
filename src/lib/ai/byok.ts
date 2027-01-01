import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { safeDecryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

export type ByokProvider = "google" | "openai" | "anthropic";

export interface ByokKeyOverrides {
  google?: string | null;
  openai?: string | null;
  anthropic?: string | null;
}

export interface DiscoveredOpenAiResource {
  kind: "assistant" | "file" | "vector_store";
  id: string;
  name: string;
  detail?: string;
}

export interface VerifyApiKeyResult {
  valid: boolean;
  provider: ByokProvider;
  modelChecked: string;
  keyHint: string;
  error?: string;
  discoveredResources?: DiscoveredOpenAiResource[];
}

export const BYOK_HEADERS = {
  google: "x-byok-gemini-key",
  openai: "x-byok-openai-key",
  anthropic: "x-byok-anthropic-key",
} as const;

export function normalizeByokProvider(
  raw?: string | null
): ByokProvider | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "google" || trimmed === "gemini") return "google";
  if (trimmed === "openai") return "openai";
  if (trimmed === "anthropic" || trimmed === "claude") return "anthropic";
  return null;
}

export function sanitizeApiKey(raw?: string | null): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 512) return undefined;
  if (/[\r\n]/.test(trimmed)) return undefined;
  return trimmed;
}

export function maskApiKeyHint(raw?: string | null): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) return "";
  if (trimmed.length <= 6) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export function extractByokKeysFromRequest(
  request?: Request | null
): ByokKeyOverrides {
  if (!request) return {};
  const google = sanitizeApiKey(request.headers.get(BYOK_HEADERS.google));
  const openai = sanitizeApiKey(request.headers.get(BYOK_HEADERS.openai));
  const anthropic = sanitizeApiKey(request.headers.get(BYOK_HEADERS.anthropic));
  return {
    ...(google ? { google } : {}),
    ...(openai ? { openai } : {}),
    ...(anthropic ? { anthropic } : {}),
  };
}

export function hasAnyByokKey(keys?: ByokKeyOverrides | null): boolean {
  return Boolean(keys?.google?.trim() || keys?.openai?.trim() || keys?.anthropic?.trim());
}

export function mergeByokKeys(
  base?: ByokKeyOverrides | null,
  override?: ByokKeyOverrides | null
): ByokKeyOverrides {
  return {
    ...(base?.google ? { google: base.google } : {}),
    ...(base?.openai ? { openai: base.openai } : {}),
    ...(base?.anthropic ? { anthropic: base.anthropic } : {}),
    ...(override?.google ? { google: override.google } : {}),
    ...(override?.openai ? { openai: override.openai } : {}),
    ...(override?.anthropic ? { anthropic: override.anthropic } : {}),
  };
}

export async function resolveWorkspaceByokKeys(
  workspaceId?: string | null,
  request?: Request | null
): Promise<ByokKeyOverrides> {
  const headerKeys = extractByokKeysFromRequest(request);
  if (!workspaceId || !prisma.channelIntegration?.findUnique) {
    return headerKeys;
  }

  try {
    const record = await prisma.channelIntegration.findUnique({
      where: { workspaceId },
      select: {
        geminiApiKeyEncrypted: true,
        openaiApiKeyEncrypted: true,
        anthropicApiKeyEncrypted: true,
      },
    });
    if (!record) return headerKeys;

    const stored: ByokKeyOverrides = {
      google: sanitizeApiKey(safeDecryptSecret(record.geminiApiKeyEncrypted)),
      openai: sanitizeApiKey(safeDecryptSecret(record.openaiApiKeyEncrypted)),
      anthropic: sanitizeApiKey(safeDecryptSecret(record.anthropicApiKeyEncrypted)),
    };

    // Header overrides stored workspace key when explicitly provided per-request
    return mergeByokKeys(stored, headerKeys);
  } catch {
    return headerKeys;
  }
}

export async function discoverOpenAiAccountResources(
  apiKey: string
): Promise<DiscoveredOpenAiResource[]> {
  const cleanKey = sanitizeApiKey(apiKey);
  if (!cleanKey) return [];

  const resources: DiscoveredOpenAiResource[] = [];
  const headers = {
    Authorization: `Bearer ${cleanKey}`,
    "Content-Type": "application/json",
  };

  const fetchJson = async (url: string, extraHeaders?: Record<string, string>) => {
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: { ...headers, ...(extraHeaders ?? {}) },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      return (await res.json()) as { data?: Array<Record<string, unknown>> };
    } catch {
      return null;
    }
  };

  const [assistantsData, filesData, vectorStoresData] = await Promise.all([
    fetchJson("https://api.openai.com/v1/assistants?limit=10", {
      "OpenAI-Beta": "assistants=v2",
    }),
    fetchJson("https://api.openai.com/v1/files?limit=10"),
    fetchJson("https://api.openai.com/v1/vector_stores?limit=10", {
      "OpenAI-Beta": "assistants=v2",
    }),
  ]);

  if (Array.isArray(assistantsData?.data)) {
    for (const item of assistantsData.data.slice(0, 6)) {
      const id = typeof item.id === "string" ? item.id : "";
      const name =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : id || "OpenAI Assistant";
      const instructions =
        typeof item.instructions === "string"
          ? item.instructions.trim().slice(0, 260)
          : undefined;
      if (id) {
        resources.push({
          kind: "assistant",
          id,
          name,
          ...(instructions ? { detail: instructions } : {}),
        });
      }
    }
  }

  if (Array.isArray(filesData?.data)) {
    for (const item of filesData.data.slice(0, 6)) {
      const id = typeof item.id === "string" ? item.id : "";
      const name =
        typeof item.filename === "string" && item.filename.trim()
          ? item.filename.trim()
          : id || "Uploaded File";
      const purpose =
        typeof item.purpose === "string" ? item.purpose : undefined;
      if (id) {
        resources.push({
          kind: "file",
          id,
          name,
          ...(purpose ? { detail: `purpose: ${purpose}` } : {}),
        });
      }
    }
  }

  if (Array.isArray(vectorStoresData?.data)) {
    for (const item of vectorStoresData.data.slice(0, 5)) {
      const id = typeof item.id === "string" ? item.id : "";
      const name =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : id || "Vector Store";
      if (id) {
        resources.push({
          kind: "vector_store",
          id,
          name,
        });
      }
    }
  }

  return resources;
}

export async function verifyProviderApiKey(params: {
  provider: ByokProvider;
  apiKey: string;
}): Promise<VerifyApiKeyResult> {
  const cleanKey = sanitizeApiKey(params.apiKey);
  if (!cleanKey) {
    return {
      valid: false,
      provider: params.provider,
      modelChecked: "",
      keyHint: "",
      error: "Please enter a valid API key (at least 8 characters).",
    };
  }

  const keyHint = maskApiKeyHint(cleanKey);

  try {
    if (params.provider === "google") {
      const modelId = "gemini-2.5-flash";
      const google = createGoogleGenerativeAI({ apiKey: cleanKey });
      await generateText({
        model: google(modelId),
        prompt: "Reply with OK.",
        maxOutputTokens: 8,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(10_000),
      });
      return {
        valid: true,
        provider: "google",
        modelChecked: modelId,
        keyHint,
      };
    }

    if (params.provider === "openai") {
      const modelId = "gpt-4o-mini";
      const openai = createOpenAI({ apiKey: cleanKey });
      await generateText({
        model: openai.chat(modelId),
        prompt: "Reply with OK.",
        maxOutputTokens: 8,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(10_000),
      });
      const discoveredResources = await discoverOpenAiAccountResources(cleanKey);
      return {
        valid: true,
        provider: "openai",
        modelChecked: modelId,
        keyHint,
        discoveredResources,
      };
    }

    const modelId = process.env.AI_ANTHROPIC_MODEL?.trim() || "claude-haiku-4-5";
    const anthropic = createAnthropic({ apiKey: cleanKey });
    await generateText({
      model: anthropic(modelId),
      prompt: "Reply with OK.",
      maxOutputTokens: 8,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(10_000),
    });
    return {
      valid: true,
      provider: "anthropic",
      modelChecked: modelId,
      keyHint,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "API key verification failed.";
    // Scrub any accidental key echo from error message
    const safeMsg = rawMsg.replaceAll(cleanKey, "[REDACTED]");
    return {
      valid: false,
      provider: params.provider,
      modelChecked: "",
      keyHint,
      error: safeMsg.slice(0, 240),
    };
  }
}
