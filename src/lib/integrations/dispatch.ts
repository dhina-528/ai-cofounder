import { IntegrationProvider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";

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

  const secret = decryptSecret(integration.encryptedSecret);
  if (!secret) {
    return {
      ok: false,
      detail: `Unable to decrypt credentials for ${params.provider}. Check ENCRYPTION_KEY.`,
    };
  }
  const config = (integration.configJson as Record<string, string> | null) ?? {};
  const text = params.payload.message || "Notification from AI Co-Founder";

  if (params.provider === IntegrationProvider.DISCORD) {
    const parsedUrl = new URL(secret);
    if (
      parsedUrl.protocol !== "https:" ||
      (!parsedUrl.hostname.endsWith("discord.com") &&
        !parsedUrl.hostname.endsWith("discordapp.com"))
    ) {
      return { ok: false, detail: "Invalid Discord webhook host." };
    }
    const res = await fetch(secret, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text.slice(0, 1900) }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok
      ? { ok: true, detail: "Dispatched to Discord webhook." }
      : { ok: false, detail: `Discord returned HTTP ${res.status}.` };
  }

  if (params.provider === IntegrationProvider.TELEGRAM) {
    const chatId = params.payload.target || config.chatId;
    if (!chatId) {
      return { ok: false, detail: "Telegram chatId is not configured." };
    }
    const res = await fetch(`https://api.telegram.org/bot${secret}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000) }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok
      ? { ok: true, detail: "Dispatched to Telegram chat." }
      : { ok: false, detail: `Telegram returned HTTP ${res.status}.` };
  }

  if (params.provider === IntegrationProvider.EMAIL) {
    const to = params.payload.target || config.defaultTo;
    const from = config.from || "onboarding@resend.dev";
    if (!to) {
      return { ok: false, detail: "Recipient email address is required." };
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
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
  }

  return {
    ok: false,
    detail: `Dispatch for ${params.provider} is not enabled for automated execution.`,
  };
}
