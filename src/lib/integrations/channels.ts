import { z } from "zod";
import { decryptSecret, encryptSecret, isEncryptionConfigured } from "@/lib/crypto";

const TELEGRAM_TOKEN_REGEX = /^\d+:[A-Za-z0-9_-]{20,}$/;
const DISCORD_WEBHOOK_REGEX =
  /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/;

export const channelIntegrationsUpdateSchema = z.object({
  telegramEnabled: z.boolean().optional(),
  telegramChatId: z.string().trim().max(100).optional(),
  telegramBotToken: z
    .string()
    .trim()
    .max(200)
    .refine(
      (val) => val === "" || TELEGRAM_TOKEN_REGEX.test(val),
      "Invalid Telegram bot token format."
    )
    .optional(),
  discordEnabled: z.boolean().optional(),
  discordWebhookUrl: z
    .string()
    .trim()
    .max(400)
    .refine(
      (val) => val === "" || DISCORD_WEBHOOK_REGEX.test(val),
      "Discord webhook URL must be a valid https://discord.com/api/webhooks/... URL."
    )
    .optional(),
  preferredLlmProvider: z
    .enum(["google", "gemini", "openai", "anthropic", "auto", "local_heuristic"])
    .optional(),
});

export const outboundMessageSchema = z.object({
  text: z.string().trim().min(1, "Message text is required").max(2000),
  title: z.string().trim().max(180).optional(),
});

export function maskChannelIntegration(
  record: {
    telegramEnabled: boolean;
    telegramChatId: string;
    telegramBotTokenEncrypted: string;
    discordEnabled: boolean;
    discordWebhookUrlEncrypted: string;
    preferredLlmProvider: string;
  } | null
) {
  return {
    telegramEnabled: record?.telegramEnabled ?? false,
    telegramChatId: record?.telegramChatId ?? "",
    hasTelegramBotToken: Boolean(record?.telegramBotTokenEncrypted),
    discordEnabled: record?.discordEnabled ?? false,
    hasDiscordWebhookUrl: Boolean(record?.discordWebhookUrlEncrypted),
    preferredLlmProvider: record?.preferredLlmProvider ?? "gemini",
    encryptionConfigured: isEncryptionConfigured(),
  };
}

export async function sendTelegramMessage(params: {
  encryptedBotToken: string;
  chatId: string;
  text: string;
}): Promise<{ ok: true; messageId?: number }> {
  const parsed = outboundMessageSchema.parse({ text: params.text });
  if (!params.encryptedBotToken || !params.chatId.trim()) {
    throw new Error("Telegram bot token and chat ID must be configured.");
  }

  const botToken = decryptSecret(params.encryptedBotToken);
  if (!botToken || !TELEGRAM_TOKEN_REGEX.test(botToken)) {
    throw new Error("Stored Telegram bot token could not be decrypted or is invalid.");
  }

  const res = await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId.trim(),
        text: parsed.text,
      }),
      signal: AbortSignal.timeout(10_000),
    }
  );

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number };
  } | null;

  if (!res.ok || !data?.ok) {
    throw new Error(
      `Telegram delivery failed (${res.status}): ${data?.description || "Unknown error"}`
    );
  }

  return { ok: true, messageId: data.result?.message_id };
}

export async function sendDiscordWebhook(params: {
  encryptedWebhookUrl: string;
  text: string;
  title?: string;
}): Promise<{ ok: true }> {
  const parsed = outboundMessageSchema.parse({
    text: params.text,
    title: params.title,
  });

  if (!params.encryptedWebhookUrl) {
    throw new Error("Discord webhook URL is not configured.");
  }

  const webhookUrl = decryptSecret(params.encryptedWebhookUrl);
  if (!webhookUrl || !DISCORD_WEBHOOK_REGEX.test(webhookUrl)) {
    throw new Error("Stored Discord webhook URL could not be decrypted or is invalid.");
  }

  const content = parsed.title
    ? `**${parsed.title}**\n${parsed.text}`
    : parsed.text;

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "CoFounder.AI",
      content: content.slice(0, 2000),
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`Discord webhook delivery failed (${res.status}).`);
  }

  return { ok: true };
}

export function encryptChannelSecret(plaintext: string): string {
  return encryptSecret(plaintext);
}
