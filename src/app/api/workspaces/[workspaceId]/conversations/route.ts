import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversationId");

  return withDatabaseGuard(async () => {
    if (conversationId) {
      const conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, workspaceId },
        include: {
          messages: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!conversation) {
        return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
      }
      return NextResponse.json({ conversation });
    }

    const conversations = await prisma.conversation.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: {
        _count: { select: { messages: true } },
      },
    });

    return NextResponse.json({ conversations });
  });
}
