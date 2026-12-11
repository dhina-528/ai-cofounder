import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";

const createArtifactSchema = z.object({
  title: z.string().min(1).max(200),
  type: z.string().default("document"),
  category: z.string().default("strategy"),
  format: z.string().default("markdown"),
  content: z.string().min(1),
  summary: z.string().optional(),
  agentKey: z.nativeEnum(AgentKey).default(AgentKey.ALEX),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const artifacts = await prisma.artifact.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ artifacts });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = createArtifactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid artifact." },
      { status: 400 }
    );
  }

  const artifact = await prisma.artifact.create({
    data: {
      workspaceId,
      title: parsed.data.title.trim(),
      type: parsed.data.type,
      category: parsed.data.category,
      format: parsed.data.format,
      content: parsed.data.content,
      summary: parsed.data.summary ?? null,
      agentKey: parsed.data.agentKey,
    },
  });

  return NextResponse.json({ artifact }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Artifact id is required." }, { status: 400 });
  }

  await prisma.artifact.deleteMany({
    where: { id, workspaceId },
  });

  return NextResponse.json({ ok: true });
}
