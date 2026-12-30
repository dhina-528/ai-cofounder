import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import type { PendingActionItem } from "@/types/agent";

const createPendingActionSchema = z.object({
  agentId: z.string().trim().min(1).max(100),
  actionType: z.enum([
    "telegram_broadcast",
    "discord_webhook",
    "outbound_email",
    "external_publish",
    "channel_dispatch",
  ]),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1000),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) {
    return access.response;
  }

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status");
  const validStatus =
    statusParam === "pending" ||
    statusParam === "approved" ||
    statusParam === "rejected"
      ? statusParam
      : statusParam === "all"
      ? undefined
      : undefined;

  const where = validStatus ? { workspaceId, status: validStatus } : { workspaceId };

  return withDatabaseGuard(async () => {
    const rows = await prisma.pendingAction.findMany({
      where,
      orderBy: { requestedAt: "desc" },
      take: 50,
    });

    const pendingActions: PendingActionItem[] = rows.map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      agentId: p.agentId,
      actionType: p.actionType,
      title: p.title,
      description: p.description,
      payload:
        p.payload && typeof p.payload === "object" && !Array.isArray(p.payload)
          ? (p.payload as Record<string, unknown>)
          : {},
      status:
        p.status === "approved" || p.status === "rejected" ? p.status : "pending",
      requestedAt:
        p.requestedAt instanceof Date
          ? p.requestedAt.toISOString()
          : String(p.requestedAt),
      ...(p.resolvedAt
        ? {
            resolvedAt:
              p.resolvedAt instanceof Date
                ? p.resolvedAt.toISOString()
                : String(p.resolvedAt),
          }
        : {}),
    }));

    return NextResponse.json({ actions: rows, pendingActions });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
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

  const parsed = createPendingActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid pending action payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const created = await prisma.pendingAction.create({
      data: {
        workspaceId,
        agentId: parsed.data.agentId,
        actionType: parsed.data.actionType,
        title: parsed.data.title,
        description: parsed.data.description,
        payload: parsed.data.payload as object,
        status: "pending",
      },
    });

    return NextResponse.json({ action: created }, { status: 201 });
  });
}
