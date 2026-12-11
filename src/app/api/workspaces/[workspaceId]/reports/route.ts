import { NextResponse } from "next/server";
import { ExecutionStatus, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth/workspace";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const [tasks, milestones, executions, usage, artifacts, leads] = await Promise.all([
    prisma.task.findMany({ where: { workspaceId } }),
    prisma.milestone.findMany({ where: { workspaceId } }),
    prisma.agentExecution.findMany({ where: { workspaceId } }),
    prisma.usageRecord.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.artifact.count({ where: { workspaceId } }),
    prisma.leadContact.findMany({ where: { workspaceId } }),
  ]);

  const now = new Date();
  const completedTasks = tasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
  const overdueTasks = tasks.filter(
    (t) =>
      t.dueDate &&
      t.dueDate < now &&
      t.status !== TaskStatus.COMPLETED &&
      t.status !== TaskStatus.CANCELLED
  ).length;

  const completedExecs = executions.filter((e) => e.status === ExecutionStatus.COMPLETED).length;
  const failedExecs = executions.filter((e) => e.status === ExecutionStatus.FAILED).length;

  const totalPromptTokens = usage.reduce((s, u) => s + u.promptTokens, 0);
  const totalCompletionTokens = usage.reduce((s, u) => s + u.completionTokens, 0);
  const totalEstimatedCostUsd = Number(
    usage.reduce((s, u) => s + u.estimatedCostUsd, 0).toFixed(4)
  );

  const wonLeads = leads.filter((l) => l.stage === "WON").length;

  return NextResponse.json({
    execution: {
      totalTasks: tasks.length,
      completedTasks,
      completionRate: tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0,
      overdueTasks,
      totalMilestones: milestones.length,
      completedMilestones: milestones.filter((m) => m.status === "completed").length,
      artifactsGenerated: artifacts,
    },
    agents: {
      totalExecutions: executions.length,
      completedExecutions: completedExecs,
      failedExecutions: failedExecs,
      successRate:
        executions.length > 0 ? Math.round((completedExecs / executions.length) * 100) : 0,
    },
    aiUsage: {
      totalPromptTokens,
      totalCompletionTokens,
      totalTokens: totalPromptTokens + totalCompletionTokens,
      totalEstimatedCostUsd,
      recentRecords: usage.slice(0, 20),
    },
    crm: {
      totalLeads: leads.length,
      wonLeads,
      conversionRate: leads.length > 0 ? Math.round((wonLeads / leads.length) * 100) : 0,
    },
  });
}
