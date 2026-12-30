import { NextResponse } from "next/server";
import { computeAdaptiveReschedule } from "@/lib/ai/adaptive-planner";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const state = await loadSerializedWorkspace(workspaceId, prisma);
    if (!state) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const rescheduled = computeAdaptiveReschedule(
      state.milestones,
      state.tasks,
      state.project.blockers
    );

    const originalById = new Map(state.milestones.map((m) => [m.id, m]));
    const changedMilestones = rescheduled.milestones.filter((m) => {
      const prev = originalById.get(m.id);
      return prev && (prev.status !== m.status || prev.targetDate !== m.targetDate);
    });

    const nextState = await prisma.$transaction(async (tx) => {
      for (const milestone of changedMilestones) {
        await tx.milestone.update({
          where: { id: milestone.id },
          data: {
            status: milestone.status,
            targetDate: milestone.targetDate,
          },
        });
      }

      return loadSerializedWorkspace(workspaceId, tx);
    });

    return NextResponse.json(
      {
        adjustmentsSummary: rescheduled.adjustmentsSummary,
        delayedCount: rescheduled.delayedCount,
        state: nextState,
      },
      { status: 200 }
    );
  });
}
