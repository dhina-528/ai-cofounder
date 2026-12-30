import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { blockerUpdateSchema } from "@/lib/validation";

function serializeBlocker(blocker: {
  id: string;
  title: string;
  severity: string;
  suggestedAction: string;
  resolved: boolean;
}) {
  return {
    id: blocker.id,
    title: blocker.title,
    severity:
      blocker.severity === "low" || blocker.severity === "high"
        ? blocker.severity
        : ("medium" as const),
    suggestedAction: blocker.suggestedAction,
    resolved: Boolean(blocker.resolved),
  };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string; blockerId: string }> }
) {
  const { workspaceId, blockerId } = await params;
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

  const parsed = blockerUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid blocker update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.blocker.findFirst({
      where: { id: blockerId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Blocker not found." }, { status: 404 });
    }

    const data = parsed.data;
    const updated = await prisma.blocker.update({
      where: { id: blockerId },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.severity !== undefined && { severity: data.severity }),
        ...(data.suggestedAction !== undefined && { suggestedAction: data.suggestedAction }),
        ...(data.resolved !== undefined && { resolved: data.resolved }),
      },
    });

    return NextResponse.json({ blocker: serializeBlocker(updated) }, { status: 200 });
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string; blockerId: string }> }
) {
  const { workspaceId, blockerId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const existing = await prisma.blocker.findFirst({
      where: { id: blockerId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Blocker not found." }, { status: 404 });
    }

    await prisma.blocker.delete({
      where: { id: blockerId },
    });

    return NextResponse.json({ deleted: true }, { status: 200 });
  });
}
