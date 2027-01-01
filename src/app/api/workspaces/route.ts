import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth-helpers";
import { analyzeStartupAndTailorPlan } from "@/lib/ai/startup-analyzer";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { onboardingSchema } from "@/lib/validation";
import {
  parseTailoredAnalysis,
  seedDefaultWorkspaceRelations,
  serializeWorkspaceState,
  stripSecretsFromOnboardingData,
  syncWorkspaceProgress,
} from "@/lib/workspace-serializer";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  return withDatabaseGuard(async () => {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: auth.user.id },
      include: {
        workspace: {
          include: {
            startupProfile: {
              select: { onboardingCompleted: true },
            },
          },
        },
      },
      orderBy: { workspace: { updatedAt: "desc" } },
    });

    const workspaces = memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      tagline: m.workspace.tagline,
      stage: m.workspace.stage,
      role: m.role,
      progressPercent: m.workspace.progressPercent,
      readinessScore: m.workspace.readinessScore,
      onboardingCompleted: m.workspace.startupProfile
        ? m.workspace.startupProfile.onboardingCompleted
        : true,
      updatedAt: m.workspace.updatedAt.toISOString(),
    }));

    return NextResponse.json({ workspaces }, { status: 200 });
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rate = await checkRateLimit(`workspace-create:${auth.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many workspace creation requests. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid onboarding payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const rawAnalysis =
    body && typeof body === "object" && "analysis" in body
      ? (body as { analysis?: unknown }).analysis
      : undefined;
  const analysis =
    parseTailoredAnalysis(rawAnalysis) ?? (await analyzeStartupAndTailorPlan(data));

  const founderName = auth.user.name?.trim() || "Founder";
  const founderRole = "Founder & Lead Builder";

  return withDatabaseGuard(async () => {
    const result = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name: data.name,
          tagline: data.tagline,
          description: data.description || null,
          targetMarket: data.targetAudience,
          stage: data.currentStage,
          currentWeeklyGoal: analysis.weeklyGoal,
          readinessScore: analysis.calibratedReadinessScore,
          founderName,
          founderRole,
          onboardingData: stripSecretsFromOnboardingData(
            data
          ) as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: auth.user.id,
          role: "OWNER",
        },
      });

      await seedDefaultWorkspaceRelations(tx, workspace.id, data, {
        founderName,
        founderRole,
        analysis,
        userId: auth.user.id,
      });

      const synced = await syncWorkspaceProgress(tx, workspace.id);
      return {
        workspaceId: workspace.id,
        state: serializeWorkspaceState(synced),
      };
    });

    return NextResponse.json(result, { status: 201 });
  });
}
