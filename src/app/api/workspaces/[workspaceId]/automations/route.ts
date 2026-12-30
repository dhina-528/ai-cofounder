import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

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

const routinePatchSchema = z.object({
  id: z.string().trim().min(1, "Routine id is required"),
  enabled: z.boolean().optional(),
  name: z.string().trim().min(1).max(160).optional(),
  scheduleCron: z.string().trim().min(1).max(100).optional(),
  frequency: z.enum(["daily", "weekly", "monthly"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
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
  const parsed = routineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid routine." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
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
  const parsed = routinePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid routine update payload." },
      { status: 400 }
    );
  }

  const data: Prisma.AutomationRoutineUpdateManyMutationInput = {
    ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
    ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
    ...(parsed.data.scheduleCron !== undefined
      ? { scheduleCron: parsed.data.scheduleCron }
      : {}),
    ...(parsed.data.frequency !== undefined ? { frequency: parsed.data.frequency } : {}),
  };

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { error: "At least one field to update is required." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const updated = await prisma.automationRoutine.updateMany({
      where: { id: parsed.data.id, workspaceId },
      data,
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: "Routine not found." }, { status: 404 });
    }

    return NextResponse.json({ updatedCount: updated.count });
  });
}
