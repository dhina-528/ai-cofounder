import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { agentCreateSchema } from "@/lib/validation";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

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
}
