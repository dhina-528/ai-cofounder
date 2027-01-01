import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import {
  dispatchDiscordMessage,
  dispatchTelegramMessage,
  validateDiscordWebhookUrl,
} from "@/lib/channels/dispatcher";
import { safeDecryptSecret } from "@/lib/crypto";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { channelTestSchema, validateTelegramBotToken } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const rate = await checkRateLimit(`integration-test:${access.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many test alerts sent. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = channelTestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid channel test payload." },
      { status: 400 }
    );
  }

  const { channel, message } = parsed.data;
  return withDatabaseGuard(async () => {
    const integration = await prisma.channelIntegration.findUnique({
      where: { workspaceId },
    });

    if (channel === "telegram") {
      let botToken = parsed.data.telegramBotToken?.trim() ?? "";
      if (!botToken && integration?.telegramBotTokenEncrypted) {
        const decrypted = safeDecryptSecret(integration.telegramBotTokenEncrypted);
        if (decrypted === null) {
          return NextResponse.json(
            {
              ok: false,
              error:
                "Stored Telegram bot token could not be decrypted. Re-save your token.",
            },
            { status: 400 }
          );
        }
        botToken = decrypted;
      }

      const chatId =
        parsed.data.telegramChatId?.trim() || integration?.telegramChatId?.trim() || "";

      if (!botToken || !chatId) {
        return NextResponse.json(
          { ok: false, error: "Telegram bot token and chat ID are not configured." },
          { status: 400 }
        );
      }

      if (!validateTelegramBotToken(botToken)) {
        return NextResponse.json(
          { ok: false, error: "Invalid Telegram bot token format." },
          { status: 400 }
        );
      }

      const result = await dispatchTelegramMessage(
        botToken,
        chatId,
        message ?? "AI Co-Founder test alert: Telegram integration is connected."
      );

      if (!result.ok) {
        return NextResponse.json(
          { ok: false, error: result.error ?? "Telegram dispatch failed." },
          { status: 502 }
        );
      }

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    let webhookUrl = parsed.data.discordWebhookUrl?.trim() ?? "";
    if (!webhookUrl && integration?.discordWebhookUrlEncrypted) {
      const decrypted = safeDecryptSecret(integration.discordWebhookUrlEncrypted);
      if (decrypted === null) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Stored Discord webhook URL could not be decrypted. Re-save your webhook URL.",
          },
          { status: 400 }
        );
      }
      webhookUrl = decrypted;
    }

    if (!webhookUrl) {
      return NextResponse.json(
        { ok: false, error: "Discord webhook URL is not configured." },
        { status: 400 }
      );
    }

    if (!validateDiscordWebhookUrl(webhookUrl)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid Discord webhook URL. Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL.",
        },
        { status: 400 }
      );
    }

    const result = await dispatchDiscordMessage(
      webhookUrl,
      message ?? "AI Co-Founder test alert: Discord integration is connected."
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error ?? "Discord dispatch failed." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  });
}
