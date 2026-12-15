import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, ApprovalStatus, IntegrationProvider, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { dispatchIntegrationAction } from "@/lib/integrations/dispatch";
import { recordAuditEvent } from "@/lib/security/audit";

const createActionSchema = z.object({
  requestedByAgent: z.nativeEnum(AgentKey).default(AgentKey.ALEX),
  actionType: z.string().min(1).max(100),
  target: z.string().min(1).max(300),
  reason: z.string().min(1).max(1000),
  expectedImpact: z.string().max(1000).optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
  permissionRequired: z.string().default("founder_approval"),
});

const reviewActionSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED", "CANCELLED"]),
  reviewNote: z.string().max(1000).optional(),
  editedPayload: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const actions = await prisma.approvalRequest.findMany({
    where: { workspaceId },
    include: {
      reviewedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ actions });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = createActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid approval request." },
      { status: 400 }
    );
  }

  const action = await prisma.approvalRequest.create({
    data: {
      workspaceId,
      requestedByAgent: parsed.data.requestedByAgent,
      actionType: parsed.data.actionType,
      target: parsed.data.target,
      reason: parsed.data.reason,
      expectedImpact: parsed.data.expectedImpact ?? null,
      payloadJson: parsed.data.payload as Prisma.InputJsonValue,
      permissionRequired: parsed.data.permissionRequired,
    },
  });

  await prisma.notification.create({
    data: {
      workspaceId,
      type: "approval_required",
      title: `Approval needed: ${action.actionType}`,
      body: `${action.requestedByAgent} requested approval for ${action.target}.`,
      link: "/approvals",
    },
  });

  return NextResponse.json({ action }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = reviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review payload." }, { status: 400 });
  }

  const existing = await prisma.approvalRequest.findFirst({
    where: { id: parsed.data.id, workspaceId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Approval request not found." }, { status: 404 });
  }
  if (existing.status !== ApprovalStatus.PENDING) {
    return NextResponse.json(
      { error: `Action is already ${existing.status}.` },
      { status: 409 }
    );
  }

  const payload = (parsed.data.editedPayload ?? existing.payloadJson) as Record<
    string,
    unknown
  >;
  let finalStatus: ApprovalStatus = parsed.data.decision as ApprovalStatus;
  let dispatchResult: { ok: boolean; detail: string } | null = null;

  if (parsed.data.decision === "APPROVED") {
    const providerMap: Record<string, IntegrationProvider> = {
      discord_message: IntegrationProvider.DISCORD,
      discord_webhook: IntegrationProvider.DISCORD,
      telegram_message: IntegrationProvider.TELEGRAM,
      telegram_broadcast: IntegrationProvider.TELEGRAM,
      send_email: IntegrationProvider.EMAIL,
    };
    const provider = providerMap[existing.actionType];
    if (provider) {
      dispatchResult = await dispatchIntegrationAction({
        workspaceId,
        provider,
        payload: {
          message: String(payload.message ?? payload.summary ?? existing.reason),
          subject: payload.subject ? String(payload.subject) : undefined,
          target: existing.target,
        },
      });
      finalStatus = dispatchResult.ok ? ApprovalStatus.EXECUTED : ApprovalStatus.FAILED;
    }
  }

  const updated = await prisma.approvalRequest.update({
    where: { id: existing.id },
    data: {
      status: finalStatus,
      payloadJson: payload as Prisma.InputJsonValue,
      reviewedById: access.user.id,
      reviewedAt: new Date(),
      reviewNote:
        dispatchResult && !dispatchResult.ok
          ? `${parsed.data.reviewNote || ""} (${dispatchResult.detail})`.trim()
          : parsed.data.reviewNote ?? null,
    },
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: `approval.${finalStatus.toLowerCase()}`,
    entityType: "ApprovalRequest",
    entityId: updated.id,
    metadata: { actionType: updated.actionType, dispatchResult },
  });

  return NextResponse.json({ action: updated, dispatchResult });
}
