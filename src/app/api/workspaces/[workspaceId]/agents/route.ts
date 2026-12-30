import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, Prisma } from "@prisma/client";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { ensureAgentConfigs } from "@/lib/agents/defaults";
import { agentCreateSchema } from "@/lib/validation";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

const updatePlatformAgentSchema = z.object({
  agentKey: z.nativeEnum(AgentKey),
  enabled: z.boolean().optional(),
  systemPrompt: z.string().min(10).max(5000).optional(),
  modelPreference: z.string().max(60).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    await ensureAgentConfigs(workspaceId);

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
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = updatePlatformAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    await ensureAgentConfigs(workspaceId);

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
  });
}

function buildAgentSlug(displayName: string): string {
  const normalized = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  const suffix = randomUUID().slice(0, 8);
  return `agent-${normalized || "custom"}-${suffix}`;
}

export async function POST(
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

  const parsed = agentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid agent payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const slug = buildAgentSlug(data.displayName);
  const normalizedRoutines = data.routines.map((r, idx) => ({
    id: r.id?.trim() || `rt-${slug}-${idx + 1}`,
    agentId: slug,
    name: r.name,
    description: r.description,
    schedule: r.schedule,
    status: "ready",
    actionType: r.actionType,
  }));

  return withDatabaseGuard(async () => {
    const result = await prisma.$transaction(async (tx) => {
      await tx.agent.create({
        data: {
          workspaceId,
          slug,
          displayName: data.displayName,
          role: data.role,
          department: data.department,
          avatar: data.avatar,
          color: data.color,
          model: data.model,
          enabled: data.enabled,
          schedule: data.schedule,
          status: "idle",
          skills: data.skills,
          systemPrompt: data.systemPrompt,
          routines: normalizedRoutines as unknown as Prisma.InputJsonValue,
        },
      });

      const state = await loadSerializedWorkspace(workspaceId, tx);
      return {
        agent: state?.agents.find((a) => a.id === slug) ?? null,
        state,
      };
    });

    return NextResponse.json(result, { status: 201 });
  });
}
