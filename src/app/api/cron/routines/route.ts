import { NextResponse } from "next/server";
import { ExecutionStatus, Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (!cronSecret || token !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized cron trigger." }, { status: 401 });
  }

  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const hourBucket = now.toISOString().slice(0, 13);

  const routines = await prisma.automationRoutine.findMany({
    where: { enabled: true },
  });

  const results: Array<{ routineId: string; status: string; detail?: string }> = [];

  for (const routine of routines) {
    const idempotencyKey = `${routine.id}:${hourBucket}`;
    const existingRun = await prisma.automationRun.findUnique({
      where: { idempotencyKey },
    });
    if (existingRun) {
      results.push({ routineId: routine.id, status: "skipped_duplicate" });
      continue;
    }

    const run = await prisma.automationRun.create({
      data: {
        workspaceId: routine.workspaceId,
        routineId: routine.id,
        idempotencyKey,
        status: ExecutionStatus.RUNNING,
      },
    });

    try {
      const [tasks, milestones] = await Promise.all([
        prisma.task.findMany({ where: { workspaceId: routine.workspaceId } }),
        prisma.milestone.findMany({ where: { workspaceId: routine.workspaceId } }),
      ]);

      const overdue = tasks.filter(
        (t) =>
          t.dueDate &&
          t.dueDate < now &&
          t.status !== TaskStatus.COMPLETED &&
          t.status !== TaskStatus.CANCELLED
      );
      const blocked = tasks.filter((t) => t.status === TaskStatus.BLOCKED);
      const topPriorities = tasks
        .filter((t) => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED)
        .slice(0, 3)
        .map((t) => t.title);

      const summary = `Proactive check: ${overdue.length} overdue, ${blocked.length} blocked, ${milestones.length} milestones tracked.`;

      await prisma.dailyBriefing.upsert({
        where: {
          workspaceId_dateKey: {
            workspaceId: routine.workspaceId,
            dateKey,
          },
        },
        update: {
          summary,
          prioritiesJson: topPriorities as Prisma.InputJsonValue,
          blockersJson: blocked.map((b) => b.title) as Prisma.InputJsonValue,
          risksJson: overdue.map((o) => `Overdue: ${o.title}`) as Prisma.InputJsonValue,
          nextBestAction:
            blocked[0]?.title
              ? `Unblock "${blocked[0].title}"`
              : topPriorities[0] || "Define today's top milestone task",
        },
        create: {
          workspaceId: routine.workspaceId,
          dateKey,
          summary,
          prioritiesJson: topPriorities as Prisma.InputJsonValue,
          blockersJson: blocked.map((b) => b.title) as Prisma.InputJsonValue,
          risksJson: overdue.map((o) => `Overdue: ${o.title}`) as Prisma.InputJsonValue,
          nextBestAction:
            blocked[0]?.title
              ? `Unblock "${blocked[0].title}"`
              : topPriorities[0] || "Define today's top milestone task",
        },
      });

      if (overdue.length > 0 || blocked.length > 0) {
        await prisma.notification.create({
          data: {
            workspaceId: routine.workspaceId,
            type: "proactive_alert",
            title: `Proactive Alert: ${overdue.length} overdue, ${blocked.length} blocked`,
            body: summary,
            link: "/planner",
          },
        });
      }

      await prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: ExecutionStatus.COMPLETED,
          summary,
          completedAt: new Date(),
        },
      });
      await prisma.automationRoutine.update({
        where: { id: routine.id },
        data: { lastRunAt: new Date() },
      });

      results.push({ routineId: routine.id, status: "completed", detail: summary });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Routine failed";
      await prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: ExecutionStatus.FAILED,
          errorMessage: msg,
          completedAt: new Date(),
        },
      });
      results.push({ routineId: routine.id, status: "failed", detail: msg });
    }
  }

  return NextResponse.json({ processed: results.length, results });
}
