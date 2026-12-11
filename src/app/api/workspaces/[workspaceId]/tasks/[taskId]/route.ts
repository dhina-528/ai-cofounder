import { NextResponse } from "next/server";
import { z } from "zod";
import { TaskPriority, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { recordAuditEvent } from "@/lib/security/audit";

const updateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  milestoneId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  estimatedHours: z.number().min(0).max(1000).nullable().optional(),
  labels: z.array(z.string()).optional(),
  subtasks: z.array(z.object({ id: z.string(), title: z.string(), done: z.boolean() })).optional(),
});

async function syncMilestoneProgress(milestoneId: string | null) {
  if (!milestoneId) return;
  const tasks = await prisma.task.findMany({ where: { milestoneId } });
  if (tasks.length === 0) return;
  const completed = tasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
  const progressPercent = Math.round((completed / tasks.length) * 100);
  const status =
    progressPercent === 100
      ? "completed"
      : progressPercent > 0
      ? "in_progress"
      : "planned";

  await prisma.milestone.update({
    where: { id: milestoneId },
    data: { progressPercent, status },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const existing = await prisma.task.findFirst({
    where: { id: taskId, workspaceId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const completedAt =
    nextStatus === TaskStatus.COMPLETED && existing.status !== TaskStatus.COMPLETED
      ? new Date()
      : nextStatus !== TaskStatus.COMPLETED
      ? null
      : existing.completedAt;

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title.trim() } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.priority !== undefined ? { priority: parsed.data.priority } : {}),
      ...(parsed.data.milestoneId !== undefined
        ? { milestoneId: parsed.data.milestoneId }
        : {}),
      ...(parsed.data.projectId !== undefined ? { projectId: parsed.data.projectId } : {}),
      ...(parsed.data.dueDate !== undefined
        ? { dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null }
        : {}),
      ...(parsed.data.estimatedHours !== undefined
        ? { estimatedHours: parsed.data.estimatedHours }
        : {}),
      ...(parsed.data.labels !== undefined ? { labelsJson: parsed.data.labels } : {}),
      ...(parsed.data.subtasks !== undefined
        ? { subtasksJson: parsed.data.subtasks }
        : {}),
      completedAt,
    },
  });

  await syncMilestoneProgress(updated.milestoneId);
  if (existing.milestoneId && existing.milestoneId !== updated.milestoneId) {
    await syncMilestoneProgress(existing.milestoneId);
  }

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "task.update",
    entityType: "Task",
    entityId: taskId,
    metadata: { status: updated.status },
  });

  return NextResponse.json({ task: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const existing = await prisma.task.findFirst({
    where: { id: taskId, workspaceId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await prisma.task.delete({ where: { id: taskId } });
  await syncMilestoneProgress(existing.milestoneId);

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "task.delete",
    entityType: "Task",
    entityId: taskId,
  });

  return NextResponse.json({ ok: true });
}
