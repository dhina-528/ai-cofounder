import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { taskCreateSchema } from "@/lib/validation";
import { serializeWorkspaceState, syncWorkspaceProgress } from "@/lib/workspace-serializer";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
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

  const parsed = taskCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid task payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  return withDatabaseGuard(async () => {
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

    const normalizedDeps = Array.from(
      new Set((data.dependsOnTaskIds ?? []).map((id) => id.trim()).filter(Boolean))
    );
    if (normalizedDeps.length > 0) {
      const existingDeps = await prisma.task.findMany({
        where: { workspaceId, id: { in: normalizedDeps } },
        select: { id: true },
      });
      if (existingDeps.length !== normalizedDeps.length) {
        return NextResponse.json(
          { error: "One or more dependency tasks were not found in this workspace." },
          { status: 400 }
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const createdTask = await tx.task.create({
        data: {
          workspaceId,
          milestoneId: data.milestoneId ?? null,
          title: data.title,
          description: data.description ?? null,
          status: data.status,
          priority: data.priority,
          category: data.category,
          dueDate: data.dueDate,
          estimatedHours: data.estimatedHours ?? null,
          aiCoFounderTip: data.aiCoFounderTip ?? null,
          assignedTo: data.assignedTo ?? null,
          dependsOnTaskIds: normalizedDeps,
          completedAt: data.status === "completed" ? new Date() : null,
        },
      });

      if (normalizedDeps.length > 0 && tx.taskDependency?.upsert) {
        for (const predecessorId of normalizedDeps) {
          await tx.taskDependency.upsert({
            where: {
              predecessorId_successorId: {
                predecessorId,
                successorId: createdTask.id,
              },
            },
            create: {
              workspaceId,
              predecessorId,
              successorId: createdTask.id,
              type: "FINISH_TO_START",
            },
            update: {},
          });
        }
      }

      const synced = await syncWorkspaceProgress(tx, workspaceId);
      const state = serializeWorkspaceState(synced);
      const serializedTask = state.tasks.find((t) => t.id === createdTask.id) ?? null;

      return { task: serializedTask, state };
    });

    return NextResponse.json(result, { status: 201 });
  });
}
