import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { generateRoadmapFromOnboarding } from "@/lib/planner";
import { prisma } from "@/lib/prisma";
import { localImportSchema } from "@/lib/validation";
import {
  seedDefaultWorkspaceRelations,
  serializeWorkspaceState,
  syncWorkspaceProgress,
} from "@/lib/workspace-serializer";

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = localImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid local import payload." },
      { status: 400 }
    );
  }

  const { project, milestones, tasks, artifacts, onboardingData } = parsed.data;
  const founderName =
    project.founder?.name?.trim() || auth.user.name?.trim() || "Founder";
  const founderRole = project.founder?.role?.trim() || "Founder & Lead Builder";

  return withDatabaseGuard(async () => {
    const result = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name: project.name,
          tagline: project.tagline,
          description: project.description ?? null,
          targetMarket: project.targetMarket,
          stage: project.stage,
          currentWeeklyGoal: project.currentWeeklyGoal,
          founderName,
          founderRole,
          interviewsCompleted: project.metrics?.interviewsCompleted ?? 0,
          waitlistCount: project.metrics?.waitlistCount ?? 0,
          mvpProgress: project.metrics?.mvpProgress ?? 0,
          onboardingData: onboardingData
            ? (onboardingData as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: auth.user.id,
          role: "OWNER",
        },
      });

      const milestoneIdMap = new Map<string, string>();
      const sourceMilestones =
        milestones && milestones.length > 0
          ? milestones
          : onboardingData
          ? generateRoadmapFromOnboarding(onboardingData)
          : [];

      for (const m of sourceMilestones) {
        const created = await tx.milestone.create({
          data: {
            workspaceId: workspace.id,
            month: m.month,
            monthName: m.monthName,
            title: m.title,
            description: m.description,
            targetDate: m.targetDate,
            status: m.status,
            progressPercent: m.progressPercent,
            keyDeliverables: m.keyDeliverables,
            metricTarget: m.metricTarget ?? null,
          },
        });
        if (m.id) {
          milestoneIdMap.set(m.id, created.id);
        }
      }

      if (tasks && tasks.length > 0) {
        for (const t of tasks) {
          const mappedMilestoneId = t.milestoneId
            ? milestoneIdMap.get(t.milestoneId) ?? null
            : null;
          await tx.task.create({
            data: {
              workspaceId: workspace.id,
              milestoneId: mappedMilestoneId,
              title: t.title,
              description: t.description ?? null,
              status: t.status,
              priority: t.priority,
              category: t.category,
              dueDate: t.dueDate,
              estimatedHours: t.estimatedHours ?? null,
              aiCoFounderTip: t.aiCoFounderTip ?? null,
              assignedTo: t.assignedTo ?? null,
            },
          });
        }
      }

      if (project.blockers && project.blockers.length > 0) {
        for (const b of project.blockers) {
          await tx.blocker.create({
            data: {
              workspaceId: workspace.id,
              title: b.title,
              severity: b.severity,
              suggestedAction: b.suggestedAction,
            },
          });
        }
      }

      if (artifacts && artifacts.length > 0) {
        for (const a of artifacts) {
          await tx.artifact.create({
            data: {
              workspaceId: workspace.id,
              title: a.title,
              subtitle: a.subtitle ?? null,
              category: a.category,
              authorAgentId: a.authorAgentId,
              authorAgentName: a.authorAgentName,
              authorAvatar: a.authorAvatar,
              format: a.format,
              content: a.content,
              summary: a.summary,
              tags: a.tags,
              wordCount: a.content.split(/\s+/).filter(Boolean).length,
              isPinned: a.isPinned ?? false,
            },
          });
        }
      }

      await seedDefaultWorkspaceRelations(tx, workspace.id, onboardingData ?? null, {
        skipMilestonesAndTasks: true,
        founderName,
        founderRole,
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
