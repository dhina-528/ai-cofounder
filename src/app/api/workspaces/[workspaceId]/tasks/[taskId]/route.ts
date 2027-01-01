import { NextResponse } from "next/server";
import {
  getBlockingDependencies,
  hasCircularDependency,
} from "@/lib/ai/adaptive-planner";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { taskUpdateSchema } from "@/lib/validation";
import { serializeWorkspaceState, syncWorkspaceProgress } from "@/lib/workspace-serializer";
import type { TaskStatus } from "@/types/task";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await params;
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

  const parsed = taskUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid task update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const workspaceTasks = await prisma.task.findMany({
      where: { workspaceId },
      select: {
        id: true,
        title: true,
        status: true,
        dependsOnTaskIds: true,
      },
    });

    const existingTask = workspaceTasks.find((t) => t.id === taskId);
    if (!existingTask) {
      return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }

    const data = parsed.data;
    if (data.milestoneId) {
      const milestone = await prisma.milestone.findFirst({
        where: { id: data.milestoneId, workspaceId },
        select: { id: true },
      });
      if (!milestone) {
        return NextResponse.json(
          { error: "Milestone not found in this workspace." },
          { status: 404 }
        );
      }
    }

    let normalizedDeps: string[] | undefined;
    if (data.dependsOnTaskIds !== undefined) {
      normalizedDeps = Array.from(
        new Set(data.dependsOnTaskIds.map((id) => id.trim()).filter(Boolean))
      );

      const workspaceTaskIds = new Set(workspaceTasks.map((t) => t.id));
      const unknownDep = normalizedDeps.find((depId) => !workspaceTaskIds.has(depId));
      if (unknownDep) {
        return NextResponse.json(
          { error: `Dependency task "${unknownDep}" was not found in this workspace.` },
          { status: 400 }
        );
      }

      if (hasCircularDependency(workspaceTasks, taskId, normalizedDeps)) {
        return NextResponse.json(
          { error: "Circular task dependency detected." },
          { status: 400 }
        );
      }
    }

    const effectiveDeps = normalizedDeps ?? existingTask.dependsOnTaskIds ?? [];
    if (data.status === "completed" && effectiveDeps.length > 0) {
      const typedWorkspaceTasks = workspaceTasks.map((t) => ({
        id: t.id,
        title: t.title,
        status: (t.status === "completed" || t.status === "in_progress"
          ? t.status
          : "todo") as TaskStatus,
      }));
      const blockingTasks = getBlockingDependencies(typedWorkspaceTasks, {
        dependsOnTaskIds: effectiveDeps,
      });
      if (blockingTasks.length > 0) {
        return NextResponse.json(
          {
            error: "Task is blocked by incomplete dependencies.",
            blockingTasks: blockingTasks.map((t) => ({
              id: t.id,
              title: t.title,
              status: t.status,
            })),
          },
          { status: 409 }
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          ...(data.milestoneId !== undefined && { milestoneId: data.milestoneId }),
          ...(data.title !== undefined && { title: data.title }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.status !== undefined && {
            status: data.status,
            completedAt: data.status === "completed" ? new Date() : null,
          }),
          ...(data.priority !== undefined && { priority: data.priority }),
          ...(data.category !== undefined && { category: data.category }),
          ...(data.dueDate !== undefined && { dueDate: data.dueDate }),
          ...(data.estimatedHours !== undefined && { estimatedHours: data.estimatedHours }),
          ...(data.aiCoFounderTip !== undefined && { aiCoFounderTip: data.aiCoFounderTip }),
          ...(data.assignedTo !== undefined && { assignedTo: data.assignedTo }),
          ...(normalizedDeps !== undefined && { dependsOnTaskIds: normalizedDeps }),
        },
      });

      // Keep TaskDependency join table synchronized with Task.dependsOnTaskIds.
      if (normalizedDeps !== undefined && tx.taskDependency?.deleteMany) {
        await tx.taskDependency.deleteMany({
          where: {
            workspaceId,
            successorId: taskId,
            ...(normalizedDeps.length > 0
              ? { predecessorId: { notIn: normalizedDeps } }
              : {}),
          },
        });
        if (normalizedDeps.length > 0 && tx.taskDependency?.upsert) {
          for (const predecessorId of normalizedDeps) {
            await tx.taskDependency.upsert({
              where: {
                predecessorId_successorId: { predecessorId, successorId: taskId },
              },
              create: {
                workspaceId,
                predecessorId,
                successorId: taskId,
                type: "FINISH_TO_START",
              },
              update: {},
            });
          }
        }
      }

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      const state = serializeWorkspaceState(synced);
      const serializedTask = state.tasks.find((t) => t.id === taskId) ?? null;

      return { task: serializedTask, state };
    });

    return NextResponse.json(result, { status: 200 });
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const existingTask = await prisma.task.findFirst({
      where: { id: taskId, workspaceId },
      select: { id: true },
    });
    if (!existingTask) {
      return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.task.delete({
        where: { id: taskId },
      });

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      return {
        deleted: true,
        state: serializeWorkspaceState(synced),
      };
    });

    return NextResponse.json(result, { status: 200 });
  });
}
