import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string; artifactId: string }> }
) {
  const { workspaceId, artifactId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const existing = await prisma.artifact.findFirst({
      where: { id: artifactId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Artifact not found." }, { status: 404 });
    }

    const state = await prisma.$transaction(async (tx) => {
      await tx.artifact.delete({
        where: { id: artifactId },
      });
      return loadSerializedWorkspace(workspaceId, tx);
    });

    return NextResponse.json({ deleted: true, state }, { status: 200 });
  });
}
