import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { taskUpdateSchema } from "@/lib/validation";
import { serializeWorkspaceState, syncWorkspaceProgress } from "@/lib/workspace-serializer";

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

  const existingTask = await prisma.task.findFirst({
    where: { id: taskId, workspaceId },
    select: { id: true },
  });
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

  const result = await prisma.$transaction(async (tx) => {
    await tx.task.update({
      where: { id: taskId },
      data: {
        ...(data.milestoneId !== undefined && { milestoneId: data.milestoneId }),
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.priority !== undefined && { priority: data.priority }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.dueDate !== undefined && { dueDate: data.dueDate }),
        ...(data.estimatedHours !== undefined && { estimatedHours: data.estimatedHours }),
        ...(data.aiCoFounderTip !== undefined && { aiCoFounderTip: data.aiCoFounderTip }),
        ...(data.assignedTo !== undefined && { assignedTo: data.assignedTo }),
      },
    });

    const synced = await syncWorkspaceProgress(tx, workspaceId);
    const state = serializeWorkspaceState(synced);
    const serializedTask = state.tasks.find((t) => t.id === taskId) ?? null;

    return { task: serializedTask, state };
  });

  return NextResponse.json(result, { status: 200 });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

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
}
