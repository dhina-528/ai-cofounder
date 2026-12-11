import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";

const routineSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  agentKey: z.nativeEnum(AgentKey).default(AgentKey.ALEX),
  scheduleCron: z.string().default("0 8 * * *"),
  timezone: z.string().default("UTC"),
  frequency: z.enum(["daily", "weekly", "monthly"]).default("daily"),
  enabled: z.boolean().default(true),
  input: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const [routines, runs] = await Promise.all([
    prisma.automationRoutine.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.automationRun.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 30,
      include: { routine: { select: { name: true, agentKey: true } } },
    }),
  ]);

  return NextResponse.json({ routines, runs });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = routineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid routine." },
      { status: 400 }
    );
  }

  const routine = await prisma.automationRoutine.create({
    data: {
      workspaceId,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() ?? null,
      agentKey: parsed.data.agentKey,
      scheduleCron: parsed.data.scheduleCron,
      timezone: parsed.data.timezone,
      frequency: parsed.data.frequency,
      enabled: parsed.data.enabled,
      inputJson: (parsed.data.input ?? {}) as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json({ routine }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string") {
    return NextResponse.json({ error: "Routine id is required." }, { status: 400 });
  }

  const updated = await prisma.automationRoutine.updateMany({
    where: { id: body.id, workspaceId },
    data: {
      ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
    },
  });

  return NextResponse.json({ updatedCount: updated.count });
}
