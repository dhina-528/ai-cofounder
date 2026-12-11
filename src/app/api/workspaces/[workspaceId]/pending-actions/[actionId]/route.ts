import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { sendDiscordWebhook, sendTelegramMessage } from "@/lib/integrations/channels";

const resolvePendingActionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string; actionId: string }> }
) {
  const { workspaceId, actionId } = await context.params;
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

  const parsed = resolvePendingActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid decision payload." },
      { status: 400 }
    );
  }

  const existing = await prisma.pendingAction.findFirst({
    where: { id: actionId, workspaceId },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Pending action not found." },
      { status: 404 }
    );
  }

  if (existing.status !== "pending") {
    return NextResponse.json(
      { error: `Action has already been ${existing.status}.` },
      { status: 409 }
    );
  }

  const { decision } = parsed.data;
  let dispatchResult: Record<string, unknown> | null = null;

  if (decision === "approve") {
    const payloadObj =
      existing.payload && typeof existing.payload === "object" && !Array.isArray(existing.payload)
        ? (existing.payload as Record<string, unknown>)
        : {};
    const messageText =
      typeof payloadObj.text === "string" && payloadObj.text.trim()
        ? payloadObj.text.trim()
        : `${existing.title}\n\n${existing.description}`;

    if (existing.actionType === "telegram_broadcast") {
      const integration = await prisma.channelIntegration.findUnique({
        where: { workspaceId },
      });
      if (!integration?.telegramEnabled || !integration.telegramBotTokenEncrypted) {
        return NextResponse.json(
          { error: "Telegram integration is not enabled or configured for this workspace." },
          { status: 400 }
        );
      }
      try {
        dispatchResult = await sendTelegramMessage({
          encryptedBotToken: integration.telegramBotTokenEncrypted,
          chatId: integration.telegramChatId,
          text: messageText,
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Telegram dispatch failed." },
          { status: 502 }
        );
      }
    } else if (existing.actionType === "discord_webhook") {
      const integration = await prisma.channelIntegration.findUnique({
        where: { workspaceId },
      });
      if (!integration?.discordEnabled || !integration.discordWebhookUrlEncrypted) {
        return NextResponse.json(
          { error: "Discord integration is not enabled or configured for this workspace." },
          { status: 400 }
        );
      }
      try {
        dispatchResult = await sendDiscordWebhook({
          encryptedWebhookUrl: integration.discordWebhookUrlEncrypted,
          title: existing.title,
          text: messageText,
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Discord dispatch failed." },
          { status: 502 }
        );
      }
    }
  }

  const nextStatus = decision === "approve" ? "approved" : "rejected";
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const action = await tx.pendingAction.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        resolvedAt: now,
        resolvedByUserId: access.user.id,
      },
    });

    await tx.executionLog.create({
      data: {
        workspaceId,
        routineId: `hitl-${existing.id}`,
        agentId: existing.agentId,
        agentName: "Founder Approval Gate",
        agentAvatar: decision === "approve" ? "✓" : "✕",
        executedAt: now,
        headline: `${decision === "approve" ? "Approved" : "Rejected"}: ${existing.title}`,
        summary: `Founder ${nextStatus} external action (${existing.actionType}).`,
        deliverablesCreated: [],
        tasksAdded: [],
        logSteps: [
          {
            timestamp: now.toISOString(),
            type: "action",
            text: `HITL ${nextStatus} by user ${access.user.id}${dispatchResult ? " and dispatched." : "."}`,
          },
        ],
      },
    });

    return action;
  });

  return NextResponse.json({
    action: updated,
    dispatched: Boolean(dispatchResult),
  });
}
