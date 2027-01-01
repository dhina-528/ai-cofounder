import { NextResponse } from "next/server";
import { AgentKey, ApprovalStatus, Prisma } from "@prisma/client";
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

    const dbMilestones =
      changedMilestones.length && typeof prisma.milestone.findMany === "function"
        ? await prisma.milestone.findMany({
            where: {
              workspaceId,
              id: { in: changedMilestones.map((m) => m.id) },
            },
            select: { id: true, title: true, isFounderApproved: true },
          })
        : [];
    const approvedIds = new Set(
      dbMilestones.filter((m) => m.isFounderApproved).map((m) => m.id)
    );

    const directUpdates = changedMilestones.filter((m) => !approvedIds.has(m.id));
    const approvalNeeded = changedMilestones.filter((m) => approvedIds.has(m.id));

    const nextState = await prisma.$transaction(async (tx) => {
      for (const milestone of directUpdates) {
        await tx.milestone.update({
          where: { id: milestone.id },
          data: {
            status: milestone.status,
            targetDate: milestone.targetDate,
          },
        });
      }

      if (approvalNeeded.length > 0 && tx.approvalRequest?.create) {
        await tx.approvalRequest.create({
          data: {
            workspaceId,
            requestedByAgent: AgentKey.ALEX,
            actionType: "adaptive_reschedule",
            target: `${approvalNeeded.length} founder-approved milestone(s)`,
            reason:
              "Adaptive reschedule detected dependency delays affecting founder-approved milestones. Founder approval is required before shifting these dates.",
            expectedImpact:
              rescheduled.adjustmentsSummary ||
              "Updates milestone target dates/statuses to match current task dependencies.",
            payloadJson: {
              milestones: approvalNeeded.map((m) => ({
                id: m.id,
                title: m.title,
                previousTargetDate: originalById.get(m.id)?.targetDate ?? null,
                previousStatus: originalById.get(m.id)?.status ?? null,
                targetDate: m.targetDate,
                status: m.status,
              })),
            } as unknown as Prisma.InputJsonValue,
            permissionRequired: "OWNER",
            status: ApprovalStatus.PENDING,
          },
        });
      }

      return loadSerializedWorkspace(workspaceId, tx);
    });

    const pendingApprovalNote =
      approvalNeeded.length > 0
        ? ` ${approvalNeeded.length} founder-approved milestone(s) were queued for approval in /approvals instead of being modified directly.`
        : "";

    return NextResponse.json(
      {
        adjustmentsSummary: `${rescheduled.adjustmentsSummary}${pendingApprovalNote}`.trim(),
        delayedCount: rescheduled.delayedCount,
        queuedApprovalCount: approvalNeeded.length,
        state: nextState,
      },
      { status: 200 }
    );
  });
}
