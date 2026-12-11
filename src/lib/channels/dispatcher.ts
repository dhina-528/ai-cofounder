import { discordWebhookUrlSchema } from "@/lib/validation";

export interface ChannelDispatchResult {
  ok: boolean;
  status?: number;
  error?: string;
}

const DISPATCH_TIMEOUT_MS = 10000;

/**
 * Strictly validates that a Discord webhook URL uses HTTPS and points to
 * discord.com or discordapp.com /api/webhooks/... to prevent SSRF.
 */
export function validateDiscordWebhookUrl(url: string): boolean {
  return discordWebhookUrlSchema.safeParse(url).success;
}

/**
 * Dispatches a message to a Telegram chat via the Telegram Bot API.
 */
export async function dispatchTelegramMessage(
  botToken: string,
  chatId: string,
  text: string
): Promise<ChannelDispatchResult> {
  const token = botToken.trim();
  const targetChatId = chatId.trim();
  const bodyText = text.trim();

  if (!token || !/^[0-9]+:[A-Za-z0-9_-]+$/.test(token)) {
    return { ok: false, error: "Invalid Telegram bot token format." };
  }
  if (!targetChatId) {
    return { ok: false, error: "Telegram chat ID is required." };
  }
  if (!bodyText) {
    return { ok: false, error: "Message text is required." };
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: targetChatId,
          text: bodyText.slice(0, 4096),
        }),
        signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
      }
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        status: response.status,
        error: `Telegram API returned ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      };
    }

    return { ok: true, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Telegram dispatch failed.",
    };
  }
}

/**
 * Dispatches a message to a validated Discord webhook URL.
 */
export async function dispatchDiscordMessage(
  webhookUrl: string,
  content: string
): Promise<ChannelDispatchResult> {
  const trimmedUrl = webhookUrl.trim();
  const bodyContent = content.trim();

  if (!validateDiscordWebhookUrl(trimmedUrl)) {
    return {
      ok: false,
      error:
        "Invalid Discord webhook URL. Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL.",
    };
  }

  if (!bodyContent) {
    return { ok: false, error: "Message content is required." };
  }

  try {
    const response = await fetch(trimmedUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        content: bodyContent.slice(0, 2000),
      }),
      signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        status: response.status,
        error: `Discord webhook returned ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      };
    }

    return { ok: true, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Discord dispatch failed.",
    };
  }
}
