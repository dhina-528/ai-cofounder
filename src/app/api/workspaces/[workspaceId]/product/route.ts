import { NextResponse } from "next/server";
import { z } from "zod";
import { FeatureStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

const featureSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(3000).optional(),
  status: z.nativeEnum(FeatureStatus).default(FeatureStatus.IDEA),
  priorityFramework: z.enum(["RICE", "ICE", "MOSCOW"]).default("RICE"),
  reach: z.number().min(0).default(100),
  impact: z.number().min(0.1).max(10).default(2),
  confidence: z.number().min(0.1).max(1).default(0.7),
  effort: z.number().min(0.25).max(100).default(2),
  moscowTier: z.enum(["MUST", "SHOULD", "COULD", "WONT"]).optional(),
  userStories: z.array(z.string()).optional(),
  acceptanceCriteria: z.array(z.string()).optional(),
});

const featurePatchSchema = z.object({
  id: z.string().trim().min(1, "Feature id is required"),
  status: z.nativeEnum(FeatureStatus).optional(),
  moscowTier: z.enum(["MUST", "SHOULD", "COULD", "WONT"]).optional(),
});

function computeScore(data: z.infer<typeof featureSchema>): number {
  if (data.priorityFramework === "ICE") {
    return Number(
      (data.impact * (data.confidence * 10) * (10 / Math.max(1, data.effort))).toFixed(2)
    );
  }
  return Number(
    ((data.reach * data.impact * data.confidence) / Math.max(0.25, data.effort)).toFixed(2)
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const features = await prisma.productFeature.findMany({
      where: { workspaceId },
      orderBy: [{ score: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ features });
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
  const parsed = featureSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid feature." },
      { status: 400 }
    );
  }

  const score = computeScore(parsed.data);
  return withDatabaseGuard(async () => {
    const feature = await prisma.productFeature.create({
      data: {
        workspaceId,
        title: parsed.data.title.trim(),
        description: parsed.data.description?.trim() ?? null,
        status: parsed.data.status,
        priorityFramework: parsed.data.priorityFramework,
        reach: parsed.data.reach,
        impact: parsed.data.impact,
        confidence: parsed.data.confidence,
        effort: parsed.data.effort,
        score,
        moscowTier: parsed.data.moscowTier ?? null,
        userStoriesJson: (parsed.data.userStories ?? []) as Prisma.InputJsonValue,
        acceptanceCriteriaJson: (parsed.data.acceptanceCriteria ?? []) as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ feature }, { status: 201 });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = featurePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid feature update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.productFeature.findFirst({
      where: { id: parsed.data.id, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Feature not found." }, { status: 404 });
    }

    const updated = await prisma.productFeature.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.moscowTier !== undefined ? { moscowTier: parsed.data.moscowTier } : {}),
      },
    });

    return NextResponse.json({ feature: updated });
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
    return NextResponse.json({ error: "Feature id is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const deleted = await prisma.productFeature.deleteMany({ where: { id, workspaceId } });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Feature not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  });
}
