import { IntegrationProvider } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { safeDecryptSecret } from "@/lib/crypto";
import {
  validateDiscordWebhookUrl,
  validateTelegramBotToken,
  validateTelegramChatId,
} from "@/lib/validation";

export async function dispatchIntegrationAction(params: {
  workspaceId: string;
  provider: IntegrationProvider;
  payload: { message?: string; subject?: string; target?: string };
}): Promise<{ ok: boolean; detail: string }> {
  const integration = await prisma.integration.findUnique({
    where: {
      workspaceId_provider: {
        workspaceId: params.workspaceId,
        provider: params.provider,
      },
    },
  });

  if (!integration || integration.status !== "CONNECTED" || !integration.encryptedSecret) {
    return {
      ok: false,
      detail: `Integration ${params.provider} is not connected or missing credentials.`,
    };
  }

  const secret = safeDecryptSecret(integration.encryptedSecret);
  if (!secret) {
    return {
      ok: false,
      detail: `Unable to decrypt credentials for ${params.provider}. Check ENCRYPTION_KEY.`,
    };
  }
  const config = (integration.configJson as Record<string, string> | null) ?? {};
  const text = params.payload.message || "Notification from AI Co-Founder";

  if (params.provider === IntegrationProvider.DISCORD) {
    const trimmedWebhook = secret.trim();
    if (!validateDiscordWebhookUrl(trimmedWebhook)) {
      return {
        ok: false,
        detail:
          "Invalid Discord webhook URL. Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL.",
      };
    }
    try {
      const res = await fetch(trimmedWebhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text.slice(0, 1900) }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok
        ? { ok: true, detail: "Dispatched to Discord webhook." }
        : { ok: false, detail: `Discord returned HTTP ${res.status}.` };
    } catch (err) {
      return {
        ok: false,
        detail: `Discord dispatch failed: ${err instanceof Error ? err.message : "Network error"}.`,
      };
    }
  }

  if (params.provider === IntegrationProvider.TELEGRAM) {
    const trimmedToken = secret.trim();
    if (!validateTelegramBotToken(trimmedToken)) {
      return { ok: false, detail: "Invalid Telegram bot token format." };
    }
    const chatId = (params.payload.target || config.chatId || "").trim();
    if (!chatId || !validateTelegramChatId(chatId)) {
      return { ok: false, detail: "Telegram chatId is missing or invalid." };
    }
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(trimmedToken)}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000) }),
          signal: AbortSignal.timeout(10_000),
        }
      );
      return res.ok
        ? { ok: true, detail: "Dispatched to Telegram chat." }
        : { ok: false, detail: `Telegram returned HTTP ${res.status}.` };
    } catch (err) {
      return {
        ok: false,
        detail: `Telegram dispatch failed: ${err instanceof Error ? err.message : "Network error"}.`,
      };
    }
  }

  if (params.provider === IntegrationProvider.EMAIL) {
    const trimmedKey = secret.trim();
    if (trimmedKey.length < 8 || /[\s\r\n]/.test(trimmedKey)) {
      return { ok: false, detail: "Invalid email provider API key format." };
    }
    const to = (params.payload.target || config.defaultTo || "").trim();
    const from = (config.from || "onboarding@resend.dev").trim();
    if (!to || !z.string().email().safeParse(to).success) {
      return { ok: false, detail: "Valid recipient email address is required." };
    }
    if (!z.string().email().safeParse(from).success) {
      return { ok: false, detail: "Valid sender email address is required." };
    }
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${trimmedKey}`,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: params.payload.subject || "Update from AI Co-Founder",
          text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok
        ? { ok: true, detail: `Email dispatched to ${to}.` }
        : { ok: false, detail: `Email provider returned HTTP ${res.status}.` };
    } catch (err) {
      return {
        ok: false,
        detail: `Email dispatch failed: ${err instanceof Error ? err.message : "Network error"}.`,
      };
    }
  }

  return {
    ok: false,
    detail: `Dispatch for ${params.provider} is not enabled for automated execution.`,
  };
}
