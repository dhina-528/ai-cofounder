import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";

function resolveAgentId(request: Request): string {
  const url = new URL(request.url);
  const raw = url.searchParams.get("agentId")?.trim();
  return raw || "vanguard-strategy";
}

function formatMessageTimestamp(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const agentId = resolveAgentId(request);

  return withDatabaseGuard(async () => {
    const thread = await prisma.chatThread.findFirst({
      where: { workspaceId, agentId },
      orderBy: { updatedAt: "desc" },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: 100,
        },
      },
    });

    const messages = (thread?.messages ?? []).map((m) => ({
      id: m.id,
      sender: m.sender === "user" ? ("user" as const) : ("ai" as const),
      text: m.text,
      timestamp: formatMessageTimestamp(m.createdAt),
      ...(m.agentId ? { agentId: m.agentId } : {}),
      ...(m.agentName ? { agentName: m.agentName } : {}),
      ...(m.agentRole ? { agentRole: m.agentRole } : {}),
      ...(m.agentAvatar ? { agentAvatar: m.agentAvatar } : {}),
      ...(m.mode ? { mode: m.mode } : {}),
      ...(m.provider ? { provider: m.provider } : {}),
      ...(m.suggestedAction && typeof m.suggestedAction === "object"
        ? { suggestedAction: m.suggestedAction }
        : {}),
    }));

    return NextResponse.json(
      {
        threadId: thread?.id ?? null,
        messages,
      },
      { status: 200 }
    );
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const agentId = resolveAgentId(request);

  return withDatabaseGuard(async () => {
    await prisma.chatThread.deleteMany({
      where: { workspaceId, agentId },
    });

    return NextResponse.json({ cleared: true }, { status: 200 });
  });
}
