import { NextResponse } from "next/server";
import { z } from "zod";
import {
  extractByokKeysFromRequest,
  maskApiKeyHint,
  resolveWorkspaceByokKeys,
  sanitizeApiKey,
} from "@/lib/ai/byok";
import { getProviderStatus } from "@/lib/ai/providers";
import { getSessionUser, requireWorkspaceAccess } from "@/lib/auth-helpers";
import { encryptSecret } from "@/lib/crypto";
import { withDatabaseGuard } from "@/lib/db-errors";
import { maskChannelIntegration } from "@/lib/integrations/channels";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";

const updateKeysSchema = z.object({
  workspaceId: z.string().min(1),
  preferredLlmProvider: z
    .enum(["auto", "gemini", "openai", "anthropic", "local_heuristic"])
    .optional(),
  geminiApiKey: z.string().max(512).nullable().optional(),
  openaiApiKey: z.string().max(512).nullable().optional(),
  anthropicApiKey: z.string().max(512).nullable().optional(),
  clearProviders: z
    .array(z.enum(["google", "gemini", "openai", "anthropic"]))
    .optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId")?.trim();
  const headerKeys = extractByokKeysFromRequest(request);
  const sessionUser = await getSessionUser();

  if (!sessionUser || !workspaceId) {
    return NextResponse.json({
      authenticated: Boolean(sessionUser),
      providerStatus: getProviderStatus(headerKeys),
      workspaceKeys: {
        gemini: { configured: Boolean(headerKeys.google), hint: maskApiKeyHint(headerKeys.google) },
        openai: { configured: Boolean(headerKeys.openai), hint: maskApiKeyHint(headerKeys.openai) },
        anthropic: {
          configured: Boolean(headerKeys.anthropic),
          hint: maskApiKeyHint(headerKeys.anthropic),
        },
      },
    });
  }

  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [integration, resolvedKeys] = await Promise.all([
      prisma.channelIntegration.findUnique({
        where: { workspaceId },
      }),
      resolveWorkspaceByokKeys(workspaceId, request),
    ]);

    const masked = maskChannelIntegration(integration);

    return NextResponse.json({
      authenticated: true,
      preferredLlmProvider: masked.preferredLlmProvider,
      providerStatus: getProviderStatus(resolvedKeys),
      workspaceKeys: {
        gemini: {
          configured: masked.hasGeminiApiKey,
          hint: masked.geminiKeyHint || "",
        },
        openai: {
          configured: masked.hasOpenaiApiKey,
          hint: masked.openaiKeyHint || "",
        },
        anthropic: {
          configured: masked.hasAnthropicApiKey,
          hint: masked.anthropicKeyHint || "",
        },
      },
    });
  });
}

export async function PUT(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = updateKeysSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid API key update payload." },
      { status: 400 }
    );
  }

  const { workspaceId, preferredLlmProvider, clearProviders } = parsed.data;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const clears = new Set(
    (clearProviders ?? []).map((p) => (p === "gemini" ? "google" : p))
  );

  const updateData: Record<string, unknown> = {};
  const providersUpdated: string[] = [];

  if (preferredLlmProvider) {
    updateData.preferredLlmProvider = preferredLlmProvider;
  }

  if (clears.has("google") || parsed.data.geminiApiKey === null || parsed.data.geminiApiKey === "") {
    updateData.geminiApiKeyEncrypted = "";
    updateData.geminiKeyHint = "";
    providersUpdated.push("gemini:cleared");
  } else if (typeof parsed.data.geminiApiKey === "string") {
    const clean = sanitizeApiKey(parsed.data.geminiApiKey);
    if (!clean) {
      return NextResponse.json(
        { error: "Invalid Gemini API key format." },
        { status: 400 }
      );
    }
    try {
      updateData.geminiApiKeyEncrypted = encryptSecret(clean);
    } catch {
      return NextResponse.json(
        { error: "Server encryption key is not configured." },
        { status: 500 }
      );
    }
    updateData.geminiKeyHint = maskApiKeyHint(clean);
    providersUpdated.push("gemini:saved");
  }

  if (clears.has("openai") || parsed.data.openaiApiKey === null || parsed.data.openaiApiKey === "") {
    updateData.openaiApiKeyEncrypted = "";
    updateData.openaiKeyHint = "";
    providersUpdated.push("openai:cleared");
  } else if (typeof parsed.data.openaiApiKey === "string") {
    const clean = sanitizeApiKey(parsed.data.openaiApiKey);
    if (!clean) {
      return NextResponse.json(
        { error: "Invalid OpenAI API key format." },
        { status: 400 }
      );
    }
    try {
      updateData.openaiApiKeyEncrypted = encryptSecret(clean);
    } catch {
      return NextResponse.json(
        { error: "Server encryption key is not configured." },
        { status: 500 }
      );
    }
    updateData.openaiKeyHint = maskApiKeyHint(clean);
    providersUpdated.push("openai:saved");
  }

  if (
    clears.has("anthropic") ||
    parsed.data.anthropicApiKey === null ||
    parsed.data.anthropicApiKey === ""
  ) {
    updateData.anthropicApiKeyEncrypted = "";
    updateData.anthropicKeyHint = "";
    providersUpdated.push("anthropic:cleared");
  } else if (typeof parsed.data.anthropicApiKey === "string") {
    const clean = sanitizeApiKey(parsed.data.anthropicApiKey);
    if (!clean) {
      return NextResponse.json(
        { error: "Invalid Anthropic API key format." },
        { status: 400 }
      );
    }
    try {
      updateData.anthropicApiKeyEncrypted = encryptSecret(clean);
    } catch {
      return NextResponse.json(
        { error: "Server encryption key is not configured." },
        { status: 500 }
      );
    }
    updateData.anthropicKeyHint = maskApiKeyHint(clean);
    providersUpdated.push("anthropic:saved");
  }

  return withDatabaseGuard(async () => {
    const saved = await prisma.channelIntegration.upsert({
      where: { workspaceId },
      update: updateData,
      create: {
        workspaceId,
        preferredLlmProvider: preferredLlmProvider ?? "auto",
        ...updateData,
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "ai_keys.update",
      entityType: "ChannelIntegration",
      entityId: saved.id,
      metadata: { providersUpdated, preferredLlmProvider: saved.preferredLlmProvider },
    });

    const masked = maskChannelIntegration(saved);
    const resolvedKeys = await resolveWorkspaceByokKeys(workspaceId, request);

    return NextResponse.json({
      saved: true,
      preferredLlmProvider: masked.preferredLlmProvider,
      providerStatus: getProviderStatus(resolvedKeys),
      workspaceKeys: {
        gemini: { configured: masked.hasGeminiApiKey, hint: masked.geminiKeyHint || "" },
        openai: { configured: masked.hasOpenaiApiKey, hint: masked.openaiKeyHint || "" },
        anthropic: {
          configured: masked.hasAnthropicApiKey,
          hint: masked.anthropicKeyHint || "",
        },
      },
    });
  });
}
