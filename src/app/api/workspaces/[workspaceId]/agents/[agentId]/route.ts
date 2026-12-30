import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

const agentToggleSchema = z.object({
  enabled: z.boolean(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string; agentId: string }> }
) {
  const { workspaceId, agentId } = await params;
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

  const parsed = agentToggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid agent update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.agent.findFirst({
      where: {
        workspaceId,
        OR: [{ id: agentId }, { slug: agentId }],
      },
      select: { id: true, slug: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.agent.update({
        where: { id: existing.id },
        data: { enabled: parsed.data.enabled },
      });

      const state = await loadSerializedWorkspace(workspaceId, tx);
      return {
        agent: state?.agents.find((a) => a.id === existing.slug) ?? null,
        state,
      };
    });

    return NextResponse.json(result, { status: 200 });
  });
}
