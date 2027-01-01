import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { encryptSecret } from "@/lib/crypto";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";
import {
  validateDiscordWebhookUrl,
  validateTelegramBotToken,
  validateTelegramChatId,
  workspaceUpdateSchema,
} from "@/lib/validation";
import {
  loadSerializedWorkspace,
  serializeWorkspaceState,
  syncWorkspaceProgress,
} from "@/lib/workspace-serializer";

const aiCloneUpdateSchema = z
  .object({
    founderName: z.string().trim().min(1).max(100).optional(),
    founderRole: z.string().trim().min(1).max(100).optional(),
    decisionPrinciples: z.array(z.string().trim().min(1).max(500)).max(50).optional(),
    vetoRules: z.array(z.string().trim().min(1).max(500)).max(50).optional(),
    communicationTone: z
      .enum(["direct", "analytical", "inspirational", "concise"])
      .optional(),
    pastMistakes: z.array(z.string().trim().min(1).max(500)).max(50).optional(),
  })
  .optional();

const orgKnowledgeUpdateSchema = z
  .object({
    companyIdentity: z.string().trim().max(2000).optional(),
    brandVoice: z.string().trim().max(2000).optional(),
    valueProposition: z.string().trim().max(2000).optional(),
    targetICP: z.string().trim().max(2000).optional(),
    elevatorPitch: z.string().trim().max(2000).optional(),
    competitors: z
      .array(
        z.object({
          name: z.string().trim().max(120),
          weakness: z.string().trim().max(1000),
          ourAdvantage: z.string().trim().max(1000),
        })
      )
      .max(30)
      .optional(),
    pricingTiers: z
      .array(
        z.object({
          name: z.string().trim().max(120),
          price: z.string().trim().max(120),
          features: z.string().trim().max(1000),
        })
      )
      .max(20)
      .optional(),
  })
  .optional();

const integrationsUpdateSchema = z
  .object({
    telegramBotToken: z
      .string()
      .trim()
      .max(500)
      .refine(
        (val) => val === "" || validateTelegramBotToken(val),
        "Invalid Telegram bot token format."
      )
      .optional(),
    clearTelegramBotToken: z.boolean().optional(),
    telegramChatId: z
      .string()
      .trim()
      .max(200)
      .refine(
        (val) => val === "" || validateTelegramChatId(val),
        "Invalid Telegram chat ID format."
      )
      .optional(),
    telegramEnabled: z.boolean().optional(),
    discordWebhookUrl: z
      .string()
      .trim()
      .max(1000)
      .refine(
        (val) => val === "" || validateDiscordWebhookUrl(val),
        "Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL"
      )
      .optional(),
    clearDiscordWebhookUrl: z.boolean().optional(),
    discordEnabled: z.boolean().optional(),
    preferredLlmProvider: z
      .enum(["gemini", "anthropic", "openai", "local_heuristic"])
      .optional(),
  })
  .optional();

const workspacePatchPayloadSchema = workspaceUpdateSchema.extend({
  aiClone: aiCloneUpdateSchema,
  orgKnowledge: orgKnowledgeUpdateSchema,
  integrations: integrationsUpdateSchema,
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const state = await loadSerializedWorkspace(workspaceId, prisma);
    if (!state) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    return NextResponse.json({ state }, { status: 200 });
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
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

  const parsed = workspacePatchPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid workspace update payload." },
      { status: 400 }
    );
  }

  const { aiClone, orgKnowledge, integrations, ...workspaceFields } = parsed.data;

  // Channel credentials and LLM provider settings are OWNER-only (matching PUT /integrations & PUT /ai/keys).
  if (integrations !== undefined && access.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only workspace owners can modify integration settings or credentials." },
      { status: 403 }
    );
  }

  let encryptedTelegramToken: string | undefined;
  let encryptedDiscordWebhook: string | undefined;

  try {
    if (integrations?.clearTelegramBotToken) {
      encryptedTelegramToken = "";
    } else if (integrations?.telegramBotToken) {
      encryptedTelegramToken = encryptSecret(integrations.telegramBotToken);
    }

    if (integrations?.clearDiscordWebhookUrl) {
      encryptedDiscordWebhook = "";
    } else if (integrations?.discordWebhookUrl) {
      encryptedDiscordWebhook = encryptSecret(integrations.discordWebhookUrl);
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Encryption key is not configured for channel credentials.",
      },
      { status: 500 }
    );
  }

  return withDatabaseGuard(async () => {
    const state = await prisma.$transaction(async (tx) => {
      const existing = await tx.workspace.findUnique({
        where: { id: workspaceId },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }

    if (Object.keys(workspaceFields).length > 0) {
      await tx.workspace.update({
        where: { id: workspaceId },
        data: workspaceFields,
      });
    }

    if (aiClone) {
      await tx.aiClone.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          founderName: aiClone.founderName ?? "Founder",
          founderRole: aiClone.founderRole ?? "Founder & Lead Builder",
          decisionPrinciples: aiClone.decisionPrinciples ?? [],
          vetoRules: aiClone.vetoRules ?? [],
          communicationTone: aiClone.communicationTone ?? "concise",
          pastMistakes: aiClone.pastMistakes ?? [],
        },
        update: {
          ...(aiClone.founderName !== undefined && { founderName: aiClone.founderName }),
          ...(aiClone.founderRole !== undefined && { founderRole: aiClone.founderRole }),
          ...(aiClone.decisionPrinciples !== undefined && {
            decisionPrinciples: aiClone.decisionPrinciples,
          }),
          ...(aiClone.vetoRules !== undefined && { vetoRules: aiClone.vetoRules }),
          ...(aiClone.communicationTone !== undefined && {
            communicationTone: aiClone.communicationTone,
          }),
          ...(aiClone.pastMistakes !== undefined && { pastMistakes: aiClone.pastMistakes }),
        },
      });
    }

    if (orgKnowledge) {
      await tx.orgKnowledge.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          companyIdentity: orgKnowledge.companyIdentity ?? "",
          brandVoice: orgKnowledge.brandVoice ?? "",
          valueProposition: orgKnowledge.valueProposition ?? "",
          targetICP: orgKnowledge.targetICP ?? "",
          elevatorPitch: orgKnowledge.elevatorPitch ?? "",
          competitors: (orgKnowledge.competitors ?? []) as unknown as Prisma.InputJsonValue,
          pricingTiers: (orgKnowledge.pricingTiers ?? []) as unknown as Prisma.InputJsonValue,
        },
        update: {
          ...(orgKnowledge.companyIdentity !== undefined && {
            companyIdentity: orgKnowledge.companyIdentity,
          }),
          ...(orgKnowledge.brandVoice !== undefined && {
            brandVoice: orgKnowledge.brandVoice,
          }),
          ...(orgKnowledge.valueProposition !== undefined && {
            valueProposition: orgKnowledge.valueProposition,
          }),
          ...(orgKnowledge.targetICP !== undefined && {
            targetICP: orgKnowledge.targetICP,
          }),
          ...(orgKnowledge.elevatorPitch !== undefined && {
            elevatorPitch: orgKnowledge.elevatorPitch,
          }),
          ...(orgKnowledge.competitors !== undefined && {
            competitors: orgKnowledge.competitors as unknown as Prisma.InputJsonValue,
          }),
          ...(orgKnowledge.pricingTiers !== undefined && {
            pricingTiers: orgKnowledge.pricingTiers as unknown as Prisma.InputJsonValue,
          }),
        },
      });
    }

    if (integrations) {
      await tx.channelIntegration.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          telegramBotTokenEncrypted: encryptedTelegramToken ?? "",
          telegramChatId: integrations.telegramChatId ?? "",
          telegramEnabled: integrations.telegramEnabled ?? false,
          discordWebhookUrlEncrypted: encryptedDiscordWebhook ?? "",
          discordEnabled: integrations.discordEnabled ?? false,
          preferredLlmProvider: integrations.preferredLlmProvider ?? "gemini",
        },
        update: {
          ...(encryptedTelegramToken !== undefined && {
            telegramBotTokenEncrypted: encryptedTelegramToken,
          }),
          ...(integrations.telegramChatId !== undefined && {
            telegramChatId: integrations.telegramChatId,
          }),
          ...(integrations.telegramEnabled !== undefined && {
            telegramEnabled: integrations.telegramEnabled,
          }),
          ...(encryptedDiscordWebhook !== undefined && {
            discordWebhookUrlEncrypted: encryptedDiscordWebhook,
          }),
          ...(integrations.discordEnabled !== undefined && {
            discordEnabled: integrations.discordEnabled,
          }),
          ...(integrations.preferredLlmProvider !== undefined && {
            preferredLlmProvider: integrations.preferredLlmProvider,
          }),
        },
      });
    }

    const synced = await syncWorkspaceProgress(tx, workspaceId);
    return serializeWorkspaceState(synced);
  });

    if (!state) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "workspace.update",
      entityType: "Workspace",
      entityId: workspaceId,
      metadata: {
        updatedWorkspaceFields: Object.keys(workspaceFields),
        updatedAiClone: Boolean(aiClone),
        updatedOrgKnowledge: Boolean(orgKnowledge),
        updatedIntegrations: Boolean(integrations),
      },
    });

    return NextResponse.json({ state }, { status: 200 });
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const existing = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    await prisma.workspace.delete({
      where: { id: workspaceId },
    });

    await recordAuditEvent({
      workspaceId: null,
      userId: access.user.id,
      action: "workspace.delete",
      entityType: "Workspace",
      entityId: workspaceId,
    });

    return NextResponse.json({ deleted: true }, { status: 200 });
  });
}
