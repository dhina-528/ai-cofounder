import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import {
  channelIntegrationsUpdateSchema,
  encryptChannelSecret,
  maskChannelIntegration,
} from "@/lib/integrations/channels";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) {
    return access.response;
  }

  const record = await prisma.channelIntegration.findUnique({
    where: { workspaceId },
  });

  return NextResponse.json(maskChannelIntegration(record));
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

  return NextResponse.json(maskChannelIntegration(updated));
}
