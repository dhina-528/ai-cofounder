import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey, DependencyType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import {
  analyzeBlockerImpact,
  wouldCreateCycle,
} from "@/lib/execution/adaptive-planner";

const createDepSchema = z.object({
  predecessorId: z.string().min(1),
  successorId: z.string().min(1),
  type: z.nativeEnum(DependencyType).default(DependencyType.FINISH_TO_START),
});

function isDueDateOverdue(dueDate: string | null | undefined, now: Date): boolean {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return false;
  const parsed = new Date(dueDate);
  return !Number.isNaN(parsed.getTime()) && parsed < now;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const taskId = url.searchParams.get("analyzeTaskId");

  return withDatabaseGuard(async () => {
    const [tasks, dependencies, milestones] = await Promise.all([
      prisma.task.findMany({ where: { workspaceId } }),
      prisma.taskDependency.findMany({ where: { workspaceId } }),
      prisma.milestone.findMany({ where: { workspaceId } }),
    ]);

    if (taskId) {
      const impact = analyzeBlockerImpact(tasks, dependencies, milestones, taskId);
      if (!impact) {
        return NextResponse.json({ error: "Task not found." }, { status: 404 });
      }
      return NextResponse.json({ impact, dependencies });
    }

    const now = new Date();
    const blockedOrOverdue = tasks.filter((t) => {
      const lower = t.status.toLowerCase();
      return (
        lower === "blocked" ||
        (isDueDateOverdue(t.dueDate, now) && lower !== "completed" && lower !== "cancelled")
      );
    });
    const impactReports = blockedOrOverdue
      .map((t) => analyzeBlockerImpact(tasks, dependencies, milestones, t.id))
      .filter(Boolean);

    return NextResponse.json({ dependencies, impactReports });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = createDepSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid dependency payload." },
      { status: 400 }
    );
  }

  const { predecessorId, successorId, type } = parsed.data;
  return withDatabaseGuard(async () => {
    const [pred, succ, existingDeps] = await Promise.all([
      prisma.task.findFirst({ where: { id: predecessorId, workspaceId } }),
      prisma.task.findFirst({ where: { id: successorId, workspaceId } }),
      prisma.taskDependency.findMany({ where: { workspaceId } }),
    ]);

    if (!pred || !succ) {
      return NextResponse.json(
        { error: "Both tasks must belong to this workspace." },
        { status: 404 }
      );
    }

    if (wouldCreateCycle(existingDeps, predecessorId, successorId)) {
      return NextResponse.json(
        { error: "Circular dependency detected: this link would create a cycle." },
        { status: 409 }
      );
    }

    const dependency = await prisma.taskDependency.create({
      data: { workspaceId, predecessorId, successorId, type },
    });

    if (pred.status.toLowerCase() === "blocked") {
      await prisma.approvalRequest.create({
        data: {
          workspaceId,
          requestedByAgent: AgentKey.ALEX,
          actionType: "adaptive_reschedule",
          target: succ.title,
          reason: `Task "${succ.title}" depends on blocked task "${pred.title}".`,
          expectedImpact: "Downstream sprint schedule adjustment",
          payloadJson: {
            predecessorId,
            successorId,
            recommendation: "Review milestone timeline or parallelize successor work.",
          } as Prisma.InputJsonValue,
          permissionRequired: "founder_approval",
        },
      });
    }

    return NextResponse.json({ dependency }, { status: 201 });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Dependency id is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    await prisma.taskDependency.deleteMany({ where: { id, workspaceId } });
    return NextResponse.json({ ok: true });
  });
}
