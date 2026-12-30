import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { deliverableSchema } from "@/lib/validation";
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

  const parsed = deliverableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid deliverable payload." },
      { status: 400 }
    );
  }

  const { milestoneId, deliverable } = parsed.data;

  return withDatabaseGuard(async () => {
    const milestone = milestoneId
      ? await prisma.milestone.findFirst({
          where: { id: milestoneId, workspaceId },
        })
      : await prisma.milestone.findFirst({
          where: { workspaceId },
          orderBy: [{ month: "asc" }],
        });

    if (!milestone) {
      return NextResponse.json({ error: "Milestone not found." }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.milestone.update({
        where: { id: milestone.id },
        data: {
          keyDeliverables: [...milestone.keyDeliverables, deliverable],
        },
      });

      const state = await loadSerializedWorkspace(workspaceId, tx);
      return {
        milestone: state?.milestones.find((m) => m.id === updated.id) ?? null,
        state,
      };
    });

    return NextResponse.json(result, { status: 200 });
  });
}
