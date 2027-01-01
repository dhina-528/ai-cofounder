import { NextResponse } from "next/server";
import { z } from "zod";
import { IntegrationProvider, IntegrationStatus, Prisma } from "@prisma/client";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { encryptSecret } from "@/lib/crypto";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import {
  channelIntegrationsUpdateSchema,
  encryptChannelSecret,
  maskChannelIntegration,
} from "@/lib/integrations/channels";
import { recordAuditEvent } from "@/lib/security/audit";
import { validateIntegrationSecretAndConfig } from "@/lib/validation";

const connectExternalSchema = z.object({
  provider: z.nativeEnum(IntegrationProvider),
  secret: z.string().min(4).max(2000),
  config: z.record(z.string(), z.string()).default({}),
  scopes: z.array(z.string()).default(["send_message"]),
});

function stripEncryptedConfigKeys(configJson: unknown): unknown {
  if (!configJson || typeof configJson !== "object" || Array.isArray(configJson)) {
    return configJson;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(configJson as Record<string, unknown>)) {
    if (key.endsWith("Encrypted")) {
      clean[`has${key.charAt(0).toUpperCase()}${key.slice(1, -9)}`] = Boolean(value);
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) {
    return access.response;
  }

  return withDatabaseGuard(async () => {
    const [record, externalIntegrations] = await Promise.all([
      prisma.channelIntegration.findUnique({
        where: { workspaceId },
      }),
      prisma.integration?.findMany
        ? prisma.integration.findMany({
            where: { workspaceId },
            select: {
              id: true,
              provider: true,
              status: true,
              configJson: true,
              scopesJson: true,
              lastVerifiedAt: true,
              lastError: true,
              updatedAt: true,
            },
          })
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      ...maskChannelIntegration(record),
      integrations: externalIntegrations.map((row) => ({
        ...row,
        configJson: stripEncryptedConfigKeys(row.configJson),
      })),
    });
  });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) {
    return access.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = channelIntegrationsUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid integration payload." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  return withDatabaseGuard(async () => {
    const existing = await prisma.channelIntegration.findUnique({
      where: { workspaceId },
    });

    let telegramBotTokenEncrypted = existing?.telegramBotTokenEncrypted ?? "";
    let discordWebhookUrlEncrypted = existing?.discordWebhookUrlEncrypted ?? "";

    try {
      if (input.telegramBotToken !== undefined) {
        telegramBotTokenEncrypted =
          input.telegramBotToken === ""
            ? ""
            : encryptChannelSecret(input.telegramBotToken);
      }
      if (input.discordWebhookUrl !== undefined) {
        discordWebhookUrlEncrypted =
          input.discordWebhookUrl === ""
            ? ""
            : encryptChannelSecret(input.discordWebhookUrl);
      }
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to encrypt channel credentials.",
        },
        { status: 500 }
      );
    }

    const updated = await prisma.channelIntegration.upsert({
      where: { workspaceId },
      create: {
        workspaceId,
        telegramEnabled: input.telegramEnabled ?? false,
        telegramChatId: input.telegramChatId ?? "",
        telegramBotTokenEncrypted,
        discordEnabled: input.discordEnabled ?? false,
        discordWebhookUrlEncrypted,
        preferredLlmProvider: input.preferredLlmProvider ?? "gemini",
      },
      update: {
        ...(input.telegramEnabled !== undefined
          ? { telegramEnabled: input.telegramEnabled }
          : {}),
        ...(input.telegramChatId !== undefined
          ? { telegramChatId: input.telegramChatId }
          : {}),
        ...(input.telegramBotToken !== undefined
          ? { telegramBotTokenEncrypted }
          : {}),
        ...(input.discordEnabled !== undefined
          ? { discordEnabled: input.discordEnabled }
          : {}),
        ...(input.discordWebhookUrl !== undefined
          ? { discordWebhookUrlEncrypted }
          : {}),
        ...(input.preferredLlmProvider !== undefined
          ? { preferredLlmProvider: input.preferredLlmProvider }
          : {}),
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "channel_integration.update",
      entityType: "ChannelIntegration",
      entityId: updated.id,
      metadata: {
        telegramEnabled: updated.telegramEnabled,
        discordEnabled: updated.discordEnabled,
        preferredLlmProvider: updated.preferredLlmProvider,
        telegramTokenUpdated: input.telegramBotToken !== undefined,
        discordWebhookUpdated: input.discordWebhookUrl !== undefined,
      },
    });

    return NextResponse.json(maskChannelIntegration(updated));
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = connectExternalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid integration configuration." },
      { status: 400 }
    );
  }

  const credentialCheck = validateIntegrationSecretAndConfig(
    parsed.data.provider,
    parsed.data.secret,
    parsed.data.config
  );
  if (!credentialCheck.ok) {
    return NextResponse.json({ error: credentialCheck.error }, { status: 400 });
  }

  let encryptedSecret: string;
  try {
    encryptedSecret = encryptSecret(credentialCheck.secret);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to encrypt integration credentials.",
      },
      { status: 500 }
    );
  }

  return withDatabaseGuard(async () => {
    const integration = await prisma.integration.upsert({
      where: {
        workspaceId_provider: {
          workspaceId,
          provider: parsed.data.provider,
        },
      },
      update: {
        status: IntegrationStatus.CONNECTED,
        encryptedSecret,
        configJson: parsed.data.config as Prisma.InputJsonValue,
        scopesJson: parsed.data.scopes as Prisma.InputJsonValue,
        lastVerifiedAt: null,
        lastError: null,
      },
      create: {
        workspaceId,
        provider: parsed.data.provider,
        status: IntegrationStatus.CONNECTED,
        encryptedSecret,
        configJson: parsed.data.config as Prisma.InputJsonValue,
        scopesJson: parsed.data.scopes as Prisma.InputJsonValue,
        lastVerifiedAt: null,
      },
      select: {
        id: true,
        provider: true,
        status: true,
        configJson: true,
        scopesJson: true,
        lastVerifiedAt: true,
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "integration.connect",
      entityType: "Integration",
      entityId: integration.id,
      metadata: { provider: parsed.data.provider },
    });

    return NextResponse.json(
      {
        integration: {
          ...integration,
          configJson: stripEncryptedConfigKeys(integration.configJson),
        },
        verificationStatus: "saved_unverified",
        note: "Credentials saved and encrypted. Run a test check to verify live provider connectivity.",
      },
      { status: 201 }
    );
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const provider = url.searchParams.get("provider") as IntegrationProvider | null;
  if (!provider || !(provider in IntegrationProvider)) {
    return NextResponse.json({ error: "Valid provider is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    await prisma.integration.updateMany({
      where: { workspaceId, provider },
      data: {
        status: IntegrationStatus.DISCONNECTED,
        encryptedSecret: null,
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "integration.disconnect",
      entityType: "Integration",
      metadata: { provider },
    });

    return NextResponse.json({ ok: true });
  });
}
