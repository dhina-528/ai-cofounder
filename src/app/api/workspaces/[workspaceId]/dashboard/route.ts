import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { computeStartupHealth } from "@/lib/workspace-data/health";

function isCompletedStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "completed" || s === "done";
}

function isDueDateOverdue(dueDate: string | null | undefined, now: Date): boolean {
  if (!dueDate) return false;
  if (!/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return false;
  const parsed = new Date(dueDate);
  return !Number.isNaN(parsed.getTime()) && parsed < now;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const now = new Date();

    const [
      workspace,
      startupProfile,
      founderProfile,
      milestones,
      tasks,
      blockers,
      executions,
      pendingApprovalsCount,
      recentDecisions,
      notifications,
      latestBriefing,
      recentArtifacts,
      intelligenceReportsCount,
      competitorsCount,
      financialRecordsCount,
      leadsCount,
      feedbackCount,
      campaignsCount,
      teamMembersCount,
    ] = await Promise.all([
      prisma.workspace.findUnique({ where: { id: workspaceId } }),
      prisma.startupProfile.findUnique({ where: { workspaceId } }),
      prisma.founderProfile.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: access.user.id } },
      }),
      prisma.milestone.findMany({
        where: { workspaceId },
        orderBy: { month: "asc" },
      }),
      prisma.task.findMany({
        where: { workspaceId },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      }),
      prisma.blocker.findMany({
        where: { workspaceId, resolved: false },
      }),
      prisma.agentExecution.findMany({
        where: { workspaceId },
        orderBy: { startedAt: "desc" },
        take: 10,
        include: { logs: { orderBy: { createdAt: "asc" } } },
      }),
      prisma.approvalRequest.count({
        where: { workspaceId, status: "PENDING" },
      }),
      prisma.decision.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.notification.findMany({
        where: { workspaceId, isRead: false },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.dailyBriefing.findFirst({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.artifact.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          title: true,
          type: true,
          category: true,
          agentKey: true,
          authorAgentName: true,
          summary: true,
          createdAt: true,
        },
      }),
      prisma.intelligenceReport.count({ where: { workspaceId } }),
      prisma.competitor.count({ where: { workspaceId } }),
      prisma.financialRecord.count({ where: { workspaceId } }),
      prisma.leadContact.count({ where: { workspaceId } }),
      prisma.customerFeedback.count({ where: { workspaceId } }),
      prisma.marketingCampaign.count({ where: { workspaceId } }),
      prisma.workspaceMember.count({ where: { workspaceId } }),
    ]);

    const completedTasks = tasks.filter((t) => isCompletedStatus(t.status)).length;
    const blockedTasks = tasks.filter(
      (t) => t.status.toLowerCase() === "blocked"
    ).length + blockers.length;
    const overdueTasks = tasks.filter((t) => {
      const lower = t.status.toLowerCase();
      return (
        isDueDateOverdue(t.dueDate, now) &&
        lower !== "completed" &&
        lower !== "cancelled"
      );
    });

    const health = computeStartupHealth({
      onboardingCompleted: startupProfile?.onboardingCompleted ?? Boolean(workspace?.onboardingData),
      hasProblemStatement: Boolean(startupProfile?.problemStatement || workspace?.description),
      hasTargetCustomers: Boolean(startupProfile?.targetCustomers || workspace?.targetMarket),
      hasBusinessModel: Boolean(startupProfile?.businessModel),
      totalTasks: tasks.length,
      completedTasks,
      blockedTasks,
      overdueTasks: overdueTasks.length,
      milestonesCount: milestones.length,
      completedMilestones: milestones.filter((m) => m.status === "completed").length,
      intelligenceReportsCount,
      competitorsCount,
      financialRecordsCount,
      leadsCount,
      feedbackCount,
      campaignsCount,
      teamMembersCount,
    });

    return NextResponse.json({
      workspaceId,
      role: access.role,
      startupProfile,
      founderProfile,
      health,
      taskStats: {
        total: tasks.length,
        completed: completedTasks,
        inProgress: tasks.filter((t) => t.status.toLowerCase() === "in_progress").length,
        todo: tasks.filter((t) => t.status.toLowerCase() === "todo").length,
        blocked: blockedTasks,
        overdue: overdueTasks.length,
      },
      milestones,
      tasks: tasks.slice(0, 20),
      overdueTasks,
      recentExecutions: executions,
      pendingApprovalsCount,
      recentDecisions,
      unreadNotifications: notifications,
      latestBriefing,
      recentArtifacts,
    });
  });
}
