import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

const createPendingActionSchema = z.object({
  agentId: z.string().trim().min(1).max(100),
  actionType: z.enum([
    "telegram_broadcast",
    "discord_webhook",
    "outbound_email",
    "external_publish",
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
  const statusParam = searchParams.get("status") ?? "pending";

  const where =
    statusParam === "all"
      ? { workspaceId }
      : { workspaceId, status: statusParam };

  const actions = await prisma.pendingAction.findMany({
    where,
    orderBy: { requestedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ actions });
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
}
