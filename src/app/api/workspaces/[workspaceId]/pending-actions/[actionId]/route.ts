import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import {
  dispatchDiscordMessage,
  dispatchTelegramMessage,
  type ChannelDispatchResult,
} from "@/lib/channels/dispatcher";
import { decryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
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
  { params }: { params: Promise<{ workspaceId: string; actionId: string }> }
) {
  const { workspaceId, actionId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const normalizedBody =
    body && typeof body === "object" && !Array.isArray(body)
      ? {
          ...(body as Record<string, unknown>),
          action:
            (body as Record<string, unknown>).action ??
            (body as Record<string, unknown>).decision,
        }
      : body;

  const parsed = pendingActionResolveSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Invalid pending action resolution payload.",
      },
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
      { error: `Pending action is already ${existing.status}.` },
      { status: 409 }
    );
  }

  const nextStatus = parsed.data.action === "approve" ? "approved" : "rejected";
  const resolvedAt = new Date();

  const updated = await prisma.pendingAction.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      resolvedAt,
      resolvedByUserId: access.user.id,
    },
  });

  const dispatchResults: {
    telegram?: ChannelDispatchResult;
    discord?: ChannelDispatchResult;
  } = {};

  if (nextStatus === "approved" && existing.actionType === "channel_dispatch") {
    const integration = await prisma.channelIntegration.findUnique({
      where: { workspaceId },
    });
    const messageText = extractChannelMessage(
      existing.payload,
      existing.title,
      existing.description
    );

    if (
      integration?.telegramEnabled &&
      integration.telegramBotTokenEncrypted &&
      integration.telegramChatId
    ) {
      try {
        const botToken = decryptSecret(integration.telegramBotTokenEncrypted);
        if (botToken) {
          dispatchResults.telegram = await dispatchTelegramMessage(
            botToken,
            integration.telegramChatId,
            messageText
          );
        } else {
          dispatchResults.telegram = {
            ok: false,
            error: "Telegram bot token could not be decrypted.",
          };
        }
      } catch (err) {
        dispatchResults.telegram = {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to decrypt Telegram bot token.",
        };
      }
    }

    if (integration?.discordEnabled && integration.discordWebhookUrlEncrypted) {
      try {
        const webhookUrl = decryptSecret(integration.discordWebhookUrlEncrypted);
        if (webhookUrl) {
          dispatchResults.discord = await dispatchDiscordMessage(
            webhookUrl,
            messageText
          );
        } else {
          dispatchResults.discord = {
            ok: false,
            error: "Discord webhook URL could not be decrypted.",
          };
        }
      } catch (err) {
        dispatchResults.discord = {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to decrypt Discord webhook URL.",
        };
      }
    }
  }

  return NextResponse.json(
    {
      pendingAction: serializePendingAction(updated),
      dispatchResults,
    },
    { status: 200 }
  );
}
