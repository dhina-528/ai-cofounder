import { NextResponse } from "next/server";
import { z } from "zod";
import { DecisionStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { recordAuditEvent } from "@/lib/security/audit";

const decisionSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(4000),
  context: z.string().max(2000).optional(),
  options: z.array(z.string()).default([]),
  evidence: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  recommendation: z.string().max(2000).optional(),
  expectedOutcome: z.string().max(1000).optional(),
});

const updateDecisionSchema = z.object({
  id: z.string().min(1),
  status: z.nativeEnum(DecisionStatus).optional(),
  actualOutcome: z.string().max(2000).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const decisions = await prisma.decision.findMany({
      where: { workspaceId },
      include: { owner: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ decisions });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid decision." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const decision = await prisma.decision.create({
      data: {
        workspaceId,
        title: parsed.data.title.trim(),
        description: parsed.data.description.trim(),
        context: parsed.data.context ?? null,
        optionsJson: parsed.data.options as Prisma.InputJsonValue,
        evidenceJson: parsed.data.evidence as Prisma.InputJsonValue,
        assumptionsJson: parsed.data.assumptions as Prisma.InputJsonValue,
        risksJson: parsed.data.risks as Prisma.InputJsonValue,
        recommendation: parsed.data.recommendation ?? null,
        expectedOutcome: parsed.data.expectedOutcome ?? null,
        ownerId: access.user.id,
        status: DecisionStatus.PROPOSED,
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "decision.create",
      entityType: "Decision",
      entityId: decision.id,
    });

    return NextResponse.json({ decision }, { status: 201 });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = updateDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.decision.findFirst({
      where: { id: parsed.data.id, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Decision not found." }, { status: 404 });
    }

    const decision = await prisma.decision.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.status !== undefined
          ? {
              status: parsed.data.status,
              decidedAt:
                parsed.data.status === DecisionStatus.APPROVED ||
                parsed.data.status === DecisionStatus.REJECTED
                  ? new Date()
                  : existing.decidedAt,
            }
          : {}),
        ...(parsed.data.actualOutcome !== undefined
          ? { actualOutcome: parsed.data.actualOutcome }
          : {}),
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "decision.update",
      entityType: "Decision",
      entityId: decision.id,
      metadata: { status: decision.status },
    });

    return NextResponse.json({ decision });
  });
}
