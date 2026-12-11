import { NextResponse } from "next/server";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth/workspace";
import { computeStartupHealth } from "@/lib/workspace-data/health";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const now = new Date();

  const [
    startupProfile,
    founderProfile,
    milestones,
    tasks,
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
    prisma.startupProfile.findUnique({ where: { workspaceId } }),
    prisma.founderProfile.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: access.user.id } },
    }),
    prisma.milestone.findMany({
      where: { workspaceId },
      orderBy: { monthNumber: "asc" },
    }),
    prisma.task.findMany({
      where: { workspaceId },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    }),
    prisma.agentExecution.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 10,
      include: { logs: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.pendingAction.count({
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
    prisma.workspaceMembership.count({ where: { workspaceId } }),
  ]);

  const completedTasks = tasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
  const blockedTasks = tasks.filter((t) => t.status === TaskStatus.BLOCKED).length;
  const overdueTasks = tasks.filter(
    (t) =>
      t.dueDate &&
      t.dueDate < now &&
      t.status !== TaskStatus.COMPLETED &&
      t.status !== TaskStatus.CANCELLED
  );

  const health = computeStartupHealth({
    onboardingCompleted: startupProfile?.onboardingCompleted ?? false,
    hasProblemStatement: Boolean(startupProfile?.problemStatement),
    hasTargetCustomers: Boolean(startupProfile?.targetCustomers),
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
      inProgress: tasks.filter((t) => t.status === TaskStatus.IN_PROGRESS).length,
      todo: tasks.filter((t) => t.status === TaskStatus.TODO).length,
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
}
