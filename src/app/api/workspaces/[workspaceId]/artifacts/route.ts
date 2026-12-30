import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { artifactCreateSchema } from "@/lib/validation";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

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

  const parsed = artifactCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid artifact payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const wordCount = data.content.split(/\s+/).filter(Boolean).length;

  return withDatabaseGuard(async () => {
    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.artifact.create({
        data: {
          workspaceId,
          title: data.title,
          subtitle: data.subtitle ?? null,
          category: data.category,
          authorAgentId: data.authorAgentId,
          authorAgentName: data.authorAgentName,
          authorAvatar: data.authorAvatar,
          format: data.format,
          content: data.content,
          summary: data.summary,
          tags: data.tags,
          wordCount,
          isPinned: data.isPinned ?? false,
        },
      });

      const state = await loadSerializedWorkspace(workspaceId, tx);
      return {
        artifact: state?.artifacts.find((a) => a.id === created.id) ?? null,
        state,
      };
    });

    return NextResponse.json(result, { status: 201 });
  });
}
