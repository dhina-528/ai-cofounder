import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { recordAuditEvent } from "@/lib/security/audit";

const createMilestoneSchema = z.object({
  roadmapId: z.string().optional(),
  monthNumber: z.number().int().min(1).max(12),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  targetDate: z.string(),
  metricTarget: z.string().max(500).optional(),
  deliverables: z.array(z.string()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const roadmaps = await prisma.roadmap.findMany({
      where: { workspaceId },
      include: {
        milestones: {
          orderBy: { month: "asc" },
          include: {
            tasks: {
              orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ roadmaps });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  let roadmapId = parsed.data.roadmapId?.trim() || undefined;
  return withDatabaseGuard(async () => {
    if (roadmapId) {
      const ownedRoadmap = await prisma.roadmap.findFirst({
        where: { id: roadmapId, workspaceId },
        select: { id: true },
      });
      if (!ownedRoadmap) {
        return NextResponse.json(
          { error: "Roadmap not found in this workspace." },
          { status: 404 }
        );
      }
    } else {
      const existingRoadmap = await prisma.roadmap.findFirst({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      });
      if (existingRoadmap) {
        roadmapId = existingRoadmap.id;
      } else {
        const createdRoadmap = await prisma.roadmap.create({
          data: {
            workspaceId,
            title: "90-Day Startup Execution Roadmap",
            horizonDays: 90,
          },
        });
        roadmapId = createdRoadmap.id;
      }
    }

    const delivs = parsed.data.deliverables ?? [];
    const milestone = await prisma.milestone.create({
      data: {
        roadmapId,
        workspaceId,
        month: parsed.data.monthNumber,
        monthName: `Month ${parsed.data.monthNumber}`,
        title: parsed.data.title.trim(),
        description: parsed.data.description?.trim() ?? "",
        targetDate: parsed.data.targetDate,
        metricTarget: parsed.data.metricTarget?.trim() ?? null,
        keyDeliverables: delivs,
        deliverablesJson: delivs,
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "milestone.create",
      entityType: "Milestone",
      entityId: milestone.id,
    });

    return NextResponse.json({ milestone }, { status: 201 });
  });
}
