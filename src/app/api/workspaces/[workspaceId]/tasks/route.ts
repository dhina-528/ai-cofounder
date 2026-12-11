import { NextResponse } from "next/server";
import { z } from "zod";
import { TaskPriority, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { recordAuditEvent } from "@/lib/security/audit";

const createTaskSchema = z.object({
  title: z.string().min(1, "Task title is required").max(200),
  description: z.string().max(4000).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  milestoneId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  estimatedHours: z.number().min(0).max(1000).nullable().optional(),
  labels: z.array(z.string()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const tasks = await prisma.task.findMany({
    where: { workspaceId },
    include: {
      milestone: { select: { id: true, title: true, monthNumber: true } },
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true, email: true } },
      predecessors: {
        include: {
          predecessor: { select: { id: true, title: true, status: true } },
        },
      },
      successors: {
        include: {
          successor: { select: { id: true, title: true, status: true } },
        },
      },
    },
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ tasks });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const task = await prisma.task.create({
    data: {
      workspaceId,
      title: parsed.data.title.trim(),
      description: parsed.data.description?.trim() ?? null,
      status: parsed.data.status ?? TaskStatus.TODO,
      priority: parsed.data.priority ?? TaskPriority.MEDIUM,
      milestoneId: parsed.data.milestoneId ?? null,
      projectId: parsed.data.projectId ?? null,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      estimatedHours: parsed.data.estimatedHours ?? null,
      labelsJson: parsed.data.labels ?? [],
    },
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "task.create",
    entityType: "Task",
    entityId: task.id,
  });

  return NextResponse.json({ task }, { status: 201 });
}
