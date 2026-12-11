import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, requireWorkspaceAccess } from "@/lib/auth/workspace";

const updateAgentSchema = z.object({
  agentKey: z.nativeEnum(AgentKey),
  enabled: z.boolean().optional(),
  systemPrompt: z.string().min(10).max(5000).optional(),
  modelPreference: z.string().max(60).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const [agents, executions] = await Promise.all([
    prisma.agentConfig.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.agentExecution.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 30,
      include: { logs: { orderBy: { createdAt: "asc" } } },
    }),
  ]);

  return NextResponse.json({ agents, executions });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, ADMIN_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = updateAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request." },
      { status: 400 }
    );
  }

  const updated = await prisma.agentConfig.update({
    where: {
      workspaceId_agentKey: {
        workspaceId,
        agentKey: parsed.data.agentKey,
      },
    },
    data: {
      ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
      ...(parsed.data.systemPrompt !== undefined
        ? { systemPrompt: parsed.data.systemPrompt }
        : {}),
      ...(parsed.data.modelPreference !== undefined
        ? { modelPreference: parsed.data.modelPreference }
        : {}),
    },
  });

  return NextResponse.json({ agent: updated });
}
