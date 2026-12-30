import { NextResponse } from "next/server";
import { z } from "zod";
import { LeadStage } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

const leadSchema = z.object({
  kind: z.literal("lead").default("lead"),
  name: z.string().min(1).max(160),
  email: z.string().email().optional().or(z.literal("")),
  organization: z.string().max(160).optional(),
  segment: z.string().max(120).optional(),
  source: z.string().max(120).optional(),
  stage: z.nativeEnum(LeadStage).default(LeadStage.NEW),
  dealValue: z.number().min(0).optional(),
  notes: z.string().max(2000).optional(),
});

const feedbackSchema = z.object({
  kind: z.literal("feedback"),
  source: z.string().default("interview"),
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(4000),
  sentiment: z.enum(["positive", "neutral", "negative"]).default("neutral"),
  category: z.string().default("feature_request"),
  linkedFeatureId: z.string().optional(),
});

const leadPatchSchema = z.object({
  id: z.string().trim().min(1, "Lead id is required"),
  stage: z.nativeEnum(LeadStage),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [leads, feedback] = await Promise.all([
      prisma.leadContact.findMany({
        where: { workspaceId },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.customerFeedback.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ leads, feedback });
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
  if (body?.kind === "feedback") {
    const parsed = feedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid feedback." },
        { status: 400 }
      );
    }
    const linkedFeatureId = parsed.data.linkedFeatureId?.trim() || null;
    return withDatabaseGuard(async () => {
      if (linkedFeatureId) {
        const ownedFeature = await prisma.productFeature.findFirst({
          where: { id: linkedFeatureId, workspaceId },
          select: { id: true },
        });
        if (!ownedFeature) {
          return NextResponse.json(
            { error: "Linked product feature not found in this workspace." },
            { status: 404 }
          );
        }
      }

      const item = await prisma.customerFeedback.create({
        data: {
          workspaceId,
          source: parsed.data.source,
          title: parsed.data.title.trim(),
          content: parsed.data.content.trim(),
          sentiment: parsed.data.sentiment,
          category: parsed.data.category,
          linkedFeatureId,
        },
      });
      return NextResponse.json({ feedback: item }, { status: 201 });
    });
  }

  const parsed = leadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid lead." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const lead = await prisma.leadContact.create({
      data: {
        workspaceId,
        name: parsed.data.name.trim(),
        email: parsed.data.email || null,
        organization: parsed.data.organization ?? null,
        segment: parsed.data.segment ?? null,
        source: parsed.data.source ?? null,
        stage: parsed.data.stage,
        dealValue: parsed.data.dealValue ?? null,
        notes: parsed.data.notes ?? null,
      },
    });

    return NextResponse.json({ lead }, { status: 201 });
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
  const parsed = leadPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Lead id and valid stage are required." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const updated = await prisma.leadContact.updateMany({
      where: { id: parsed.data.id, workspaceId },
      data: { stage: parsed.data.stage },
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  });
}
