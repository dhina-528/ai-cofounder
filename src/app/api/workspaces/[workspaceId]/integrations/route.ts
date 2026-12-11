import { NextResponse } from "next/server";
import { z } from "zod";
import { IntegrationProvider, IntegrationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, requireWorkspaceAccess } from "@/lib/auth/workspace";
import { encryptSecret } from "@/lib/security/crypto";
import { recordAuditEvent } from "@/lib/security/audit";

const connectSchema = z.object({
  provider: z.nativeEnum(IntegrationProvider),
  secret: z.string().min(4).max(2000),
  config: z.record(z.string(), z.string()).default({}),
  scopes: z.array(z.string()).default(["send_message"]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const integrations = await prisma.integration.findMany({
    where: { workspaceId },
    select: {
      id: true,
      provider: true,
      status: true,
      configJson: true,
      scopesJson: true,
      lastVerifiedAt: true,
      lastError: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ integrations });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, ADMIN_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = connectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid integration configuration." },
      { status: 400 }
    );
  }

  const encryptedSecret = encryptSecret(parsed.data.secret.trim());

  const integration = await prisma.integration.upsert({
    where: {
      workspaceId_provider: {
        workspaceId,
        provider: parsed.data.provider,
      },
    },
    update: {
      status: IntegrationStatus.CONNECTED,
      encryptedSecret,
      configJson: parsed.data.config as Prisma.InputJsonValue,
      scopesJson: parsed.data.scopes as Prisma.InputJsonValue,
      lastVerifiedAt: new Date(),
      lastError: null,
    },
    create: {
      workspaceId,
      provider: parsed.data.provider,
      status: IntegrationStatus.CONNECTED,
      encryptedSecret,
      configJson: parsed.data.config as Prisma.InputJsonValue,
      scopesJson: parsed.data.scopes as Prisma.InputJsonValue,
      lastVerifiedAt: new Date(),
    },
    select: {
      id: true,
      provider: true,
      status: true,
      configJson: true,
      scopesJson: true,
      lastVerifiedAt: true,
    },
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "integration.connect",
    entityType: "Integration",
    entityId: integration.id,
    metadata: { provider: parsed.data.provider },
  });

  return NextResponse.json({ integration }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, ADMIN_ROLES);
  if (access.error) return access.error;

  const url = new URL(request.url);
  const provider = url.searchParams.get("provider") as IntegrationProvider | null;
  if (!provider || !(provider in IntegrationProvider)) {
    return NextResponse.json({ error: "Valid provider is required." }, { status: 400 });
  }

  await prisma.integration.updateMany({
    where: { workspaceId, provider },
    data: {
      status: IntegrationStatus.DISCONNECTED,
      encryptedSecret: null,
    },
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "integration.disconnect",
    entityType: "Integration",
    metadata: { provider },
  });

  return NextResponse.json({ ok: true });
}
