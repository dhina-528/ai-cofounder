import { NextResponse } from "next/server";

interface IntegrationTestBody {
  channel?: unknown;
  telegramBotToken?: unknown;
  telegramChatId?: unknown;
  discordWebhookUrl?: unknown;
  message?: unknown;
}

export async function POST(request: Request) {
  let body: IntegrationTestBody;
  try {
    body = (await request.json()) as IntegrationTestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const channel = body.channel === "discord" ? "discord" : "telegram";
  const text =
    typeof body.message === "string" && body.message.trim()
      ? body.message.trim()
      : "⚡ AI Co-Founder: Live channel bridge verified.";

  if (channel === "telegram") {
    const token = typeof body.telegramBotToken === "string" ? body.telegramBotToken.trim() : "";
    const chatId = typeof body.telegramChatId === "string" ? body.telegramChatId.trim() : "";

    if (!token || !chatId) {
      return NextResponse.json(
        { error: "Both telegramBotToken and telegramChatId are required." },
        { status: 400 }
      );
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
        }),
        signal: AbortSignal.timeout(8000),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
      };

      if (!res.ok || !data.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: data.description || `Telegram API returned HTTP ${res.status}`,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        channel: "telegram",
        detail: `Message delivered to Telegram chat ${chatId}.`,
      });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to reach Telegram API.",
        },
        { status: 502 }
      );
    }
  }

  const webhookUrl = typeof body.discordWebhookUrl === "string" ? body.discordWebhookUrl.trim() : "";
  if (!webhookUrl) {
    return NextResponse.json({ error: "discordWebhookUrl is required." }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(webhookUrl);
  } catch {
    return NextResponse.json({ error: "Invalid Discord webhook URL." }, { status: 400 });
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !(parsedUrl.hostname === "discord.com" || parsedUrl.hostname === "discordapp.com")
  ) {
    return NextResponse.json(
      { error: "Discord webhook URL must use https://discord.com or https://discordapp.com." },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(parsedUrl.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `Discord webhook returned HTTP ${res.status}` },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      channel: "discord",
      detail: "Message delivered to Discord webhook.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to reach Discord webhook.",
      },
      { status: 502 }
    );
  }
}
