import { NextResponse } from "next/server";
import { ExecutionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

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
    const [tasks, milestones, executions, usage, usageAgg, artifacts, leads] =
      await Promise.all([
        prisma.task.findMany({ where: { workspaceId } }),
        prisma.milestone.findMany({ where: { workspaceId } }),
        prisma.agentExecution.findMany({ where: { workspaceId } }),
        prisma.usageRecord.findMany({
          where: { workspaceId },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        typeof prisma.usageRecord.aggregate === "function"
          ? prisma.usageRecord.aggregate({
              where: { workspaceId },
              _sum: {
                promptTokens: true,
                completionTokens: true,
                estimatedCostUsd: true,
              },
            })
          : Promise.resolve(null),
        prisma.artifact.count({ where: { workspaceId } }),
        prisma.leadContact.findMany({ where: { workspaceId } }),
      ]);

    const now = new Date();
    const completedTasks = tasks.filter(
      (t) => t.status.toLowerCase() === "completed" || t.status.toLowerCase() === "done"
    ).length;
    const overdueTasks = tasks.filter((t) => {
      const lower = t.status.toLowerCase();
      return (
        isDueDateOverdue(t.dueDate, now) &&
        lower !== "completed" &&
        lower !== "cancelled"
      );
    }).length;

    const completedExecs = executions.filter(
      (e) => e.status === ExecutionStatus.COMPLETED
    ).length;
    const failedExecs = executions.filter(
      (e) => e.status === ExecutionStatus.FAILED
    ).length;

    const totalPromptTokens =
      usageAgg?._sum?.promptTokens ??
      usage.reduce((s, u) => s + u.promptTokens, 0);
    const totalCompletionTokens =
      usageAgg?._sum?.completionTokens ??
      usage.reduce((s, u) => s + u.completionTokens, 0);
    const totalEstimatedCostUsd = Number(
      (
        usageAgg?._sum?.estimatedCostUsd ??
        usage.reduce((s, u) => s + u.estimatedCostUsd, 0)
      ).toFixed(4)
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
  });
}
