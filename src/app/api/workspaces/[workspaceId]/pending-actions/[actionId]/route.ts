import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import {
  dispatchDiscordMessage,
  dispatchTelegramMessage,
  type ChannelDispatchResult,
} from "@/lib/channels/dispatcher";
import { safeDecryptSecret } from "@/lib/crypto";
import { sendDiscordWebhook, sendTelegramMessage } from "@/lib/integrations/channels";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";
import { pendingActionResolveSchema } from "@/lib/validation";
import type { PendingActionItem } from "@/types/agent";

function extractChannelMessage(
  payload: unknown,
  fallbackTitle: string,
  fallbackDescription: string
): string {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;
    for (const key of ["channelMessage", "message", "text", "content"]) {
      const value = obj[key];
      if (typeof value === "string" && value.trim()) {
        return value.trim();
      }
    }
  }
  return `${fallbackTitle}\n\n${fallbackDescription}`.trim();
}

function serializePendingAction(row: {
  id: string;
  workspaceId: string;
  agentId: string;
  actionType: string;
  title: string;
  description: string;
  payload: unknown;
  status: string;
  requestedAt: Date | string;
  resolvedAt?: Date | string | null;
}): PendingActionItem {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    agentId: row.agentId,
    actionType: row.actionType,
    title: row.title,
    description: row.description,
    payload:
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    status:
      row.status === "approved" || row.status === "rejected"
        ? row.status
        : "pending",
    requestedAt:
      row.requestedAt instanceof Date
        ? row.requestedAt.toISOString()
        : String(row.requestedAt),
    ...(row.resolvedAt
      ? {
          resolvedAt:
            row.resolvedAt instanceof Date
              ? row.resolvedAt.toISOString()
              : String(row.resolvedAt),
        }
      : {}),
  };
}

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

  const normalizedBody =
    rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
      ? {
          ...(rawBody as Record<string, unknown>),
          action:
            (rawBody as Record<string, unknown>).action ??
            (rawBody as Record<string, unknown>).decision,
        }
      : rawBody;

  const parsed = pendingActionResolveSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid decision payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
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

    const decision = parsed.data.action;
    const nextStatus = decision === "approve" ? "approved" : "rejected";
    const now = new Date();
    let dispatchResult: Record<string, unknown> | null = null;
    const dispatchResults: {
      telegram?: ChannelDispatchResult;
      discord?: ChannelDispatchResult;
    } = {};

    const supportsUpdateMany = typeof prisma.pendingAction.updateMany === "function";
    if (supportsUpdateMany) {
      // Atomically claim the pending row before dispatching any external message
      const claim = await prisma.pendingAction.updateMany({
        where: { id: existing.id, workspaceId, status: "pending" },
        data: {
          status: nextStatus,
          resolvedAt: now,
          resolvedByUserId: access.user.id,
        },
      });
      if (claim.count === 0) {
        return NextResponse.json(
          { error: "Action is already being processed or has been resolved." },
          { status: 409 }
        );
      }
    }

    const revertClaimToPending = async () => {
      if (!supportsUpdateMany) return;
      await prisma.pendingAction.updateMany({
        where: { id: existing.id, workspaceId, status: nextStatus },
        data: { status: "pending", resolvedAt: null, resolvedByUserId: null },
      });
    };

    if (decision === "approve") {
      const messageText = extractChannelMessage(
        existing.payload,
        existing.title,
        existing.description
      );

      if (existing.actionType === "telegram_broadcast") {
        const integration = await prisma.channelIntegration.findUnique({
          where: { workspaceId },
        });
        if (!integration?.telegramEnabled || !integration.telegramBotTokenEncrypted) {
          await revertClaimToPending();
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
          await revertClaimToPending();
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
          await revertClaimToPending();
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
          await revertClaimToPending();
          return NextResponse.json(
            { error: err instanceof Error ? err.message : "Discord dispatch failed." },
            { status: 502 }
          );
        }
      } else if (existing.actionType === "channel_dispatch") {
        const integration = await prisma.channelIntegration.findUnique({
          where: { workspaceId },
        });

        const enabledTelegram = Boolean(
          integration?.telegramEnabled &&
            integration.telegramBotTokenEncrypted &&
            integration.telegramChatId
        );
        const enabledDiscord = Boolean(
          integration?.discordEnabled && integration.discordWebhookUrlEncrypted
        );

        if (!enabledTelegram && !enabledDiscord) {
          await revertClaimToPending();
          return NextResponse.json(
            {
              error:
                "Neither Telegram nor Discord is enabled and configured for this workspace.",
            },
            { status: 400 }
          );
        }

        if (enabledTelegram && integration) {
          const botToken = safeDecryptSecret(integration.telegramBotTokenEncrypted);
          dispatchResults.telegram = botToken
            ? await dispatchTelegramMessage(botToken, integration.telegramChatId, messageText)
            : { ok: false, error: "Telegram bot token could not be decrypted." };
        }

        if (enabledDiscord && integration) {
          const webhookUrl = safeDecryptSecret(integration.discordWebhookUrlEncrypted);
          dispatchResults.discord = webhookUrl
            ? await dispatchDiscordMessage(webhookUrl, messageText)
            : { ok: false, error: "Discord webhook URL could not be decrypted." };
        }

        if (!dispatchResults.telegram?.ok && !dispatchResults.discord?.ok) {
          await revertClaimToPending();
          return NextResponse.json(
            {
              error: "Channel dispatch failed for all enabled providers.",
              dispatchResults,
            },
            { status: 502 }
          );
        }
      } else if (
        existing.actionType === "outbound_email" ||
        existing.actionType === "external_publish"
      ) {
        await revertClaimToPending();
        return NextResponse.json(
          {
            error: `Automated execution for "${existing.actionType}" is not yet configured. Connect the corresponding provider in /integrations or execute manually and reject this queue item.`,
          },
          { status: 400 }
        );
      }
    }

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
              text: `HITL ${nextStatus} by user ${access.user.id}${
                dispatchResult || dispatchResults.telegram?.ok || dispatchResults.discord?.ok
                  ? " and dispatched."
                  : "."
              }`,
            },
          ],
        },
      });

      return action;
    });

    const dispatched = Boolean(
      dispatchResult || dispatchResults.telegram?.ok || dispatchResults.discord?.ok
    );

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: `pending_action.${nextStatus}`,
      entityType: "PendingAction",
      entityId: updated.id,
      metadata: { actionType: updated.actionType, dispatched },
    });

    return NextResponse.json({
      action: updated,
      pendingAction: serializePendingAction(updated),
      dispatched,
      dispatchResults,
    });
  });
}
