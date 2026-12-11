import { NextResponse } from "next/server";
import { z } from "zod";
import { ConfidenceLevel, MemoryCategory, TaskPriority, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { recordAuditEvent } from "@/lib/security/audit";

const onboardingSchema = z.object({
  // Founder fields
  background: z.string().max(2000).optional(),
  skills: z.array(z.string()).optional(),
  technicalExperience: z.string().max(500).optional(),
  businessExperience: z.string().max(500).optional(),
  availableHoursPerWeek: z.number().int().min(1).max(120).optional(),
  availableBudget: z.number().min(0).optional(),
  strengths: z.string().max(1000).optional(),
  supportAreas: z.string().max(1000).optional(),
  workingStyle: z.string().max(500).optional(),
  personalGoals: z.string().max(1000).optional(),

  // Startup fields
  name: z.string().min(1).max(120),
  tagline: z.string().max(300).optional(),
  idea: z.string().min(1).max(4000),
  problemStatement: z.string().max(2000).optional(),
  proposedSolution: z.string().max(2000).optional(),
  industry: z.string().max(120).optional(),
  category: z.string().max(120).optional(),
  targetCustomers: z.string().max(1000).optional(),
  geographicMarket: z.string().max(500).optional(),
  businessModel: z.string().max(500).optional(),
  stage: z.string().max(60).default("idea"),
  currentTraction: z.string().max(1000).optional(),
  teamSize: z.number().int().min(1).max(1000).default(1),
  budget: z.number().min(0).optional(),
  timeline: z.string().max(500).optional(),
  revenueGoals: z.string().max(500).optional(),
  majorChallenges: z.string().max(2000).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const [startupProfile, founderProfile] = await Promise.all([
    prisma.startupProfile.findUnique({ where: { workspaceId } }),
    prisma.founderProfile.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: access.user.id } },
    }),
  ]);

  return NextResponse.json({ startupProfile, founderProfile });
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

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    await tx.workspace.update({
      where: { id: workspaceId },
      data: { name: data.name.trim(), stage: data.stage },
    });

    const founderProfile = await tx.founderProfile.upsert({
      where: { workspaceId_userId: { workspaceId, userId: access.user.id } },
      update: {
        background: data.background ?? null,
        skills: data.skills ?? [],
        technicalExperience: data.technicalExperience ?? null,
        businessExperience: data.businessExperience ?? null,
        availableHoursPerWeek: data.availableHoursPerWeek ?? null,
        availableBudget: data.availableBudget ?? null,
        strengths: data.strengths ?? null,
        supportAreas: data.supportAreas ?? null,
        workingStyle: data.workingStyle ?? null,
        personalGoals: data.personalGoals ?? null,
      },
      create: {
        userId: access.user.id,
        workspaceId,
        background: data.background ?? null,
        skills: data.skills ?? [],
        technicalExperience: data.technicalExperience ?? null,
        businessExperience: data.businessExperience ?? null,
        availableHoursPerWeek: data.availableHoursPerWeek ?? null,
        availableBudget: data.availableBudget ?? null,
        strengths: data.strengths ?? null,
        supportAreas: data.supportAreas ?? null,
        workingStyle: data.workingStyle ?? null,
        personalGoals: data.personalGoals ?? null,
      },
    });

    const startupProfile = await tx.startupProfile.upsert({
      where: { workspaceId },
      update: {
        name: data.name.trim(),
        tagline: data.tagline ?? null,
        idea: data.idea,
        problemStatement: data.problemStatement ?? null,
        proposedSolution: data.proposedSolution ?? null,
        industry: data.industry ?? null,
        category: data.category ?? null,
        targetCustomers: data.targetCustomers ?? null,
        geographicMarket: data.geographicMarket ?? null,
        businessModel: data.businessModel ?? null,
        stage: data.stage,
        currentTraction: data.currentTraction ?? null,
        teamSize: data.teamSize,
        budget: data.budget ?? data.availableBudget ?? null,
        timeline: data.timeline ?? null,
        revenueGoals: data.revenueGoals ?? null,
        majorChallenges: data.majorChallenges ?? null,
        onboardingCompleted: true,
        readinessScore: 40,
      },
      create: {
        workspaceId,
        name: data.name.trim(),
        tagline: data.tagline ?? null,
        idea: data.idea,
        problemStatement: data.problemStatement ?? null,
        proposedSolution: data.proposedSolution ?? null,
        industry: data.industry ?? null,
        category: data.category ?? null,
        targetCustomers: data.targetCustomers ?? null,
        geographicMarket: data.geographicMarket ?? null,
        businessModel: data.businessModel ?? null,
        stage: data.stage,
        currentTraction: data.currentTraction ?? null,
        teamSize: data.teamSize,
        budget: data.budget ?? data.availableBudget ?? null,
        timeline: data.timeline ?? null,
        revenueGoals: data.revenueGoals ?? null,
        majorChallenges: data.majorChallenges ?? null,
        onboardingCompleted: true,
        readinessScore: 40,
      },
    });

    // Generate initial 90-day roadmap if none exists yet
    const existingRoadmaps = await tx.roadmap.count({ where: { workspaceId } });
    let roadmapId: string | null = null;
    if (existingRoadmaps === 0) {
      const roadmap = await tx.roadmap.create({
        data: {
          workspaceId,
          title: `${data.name.trim()} — 90-Day Execution Roadmap`,
          horizonDays: 90,
        },
      });
      roadmapId = roadmap.id;

      const dayMs = 24 * 60 * 60 * 1000;
      const now = Date.now();

      const m1 = await tx.milestone.create({
        data: {
          roadmapId: roadmap.id,
          workspaceId,
          monthNumber: 1,
          title: `Problem & Customer Discovery for ${data.name.trim()}`,
          description: `Validate core problem with ${data.targetCustomers || "target customers"} and confirm willingness-to-pay.`,
          targetDate: new Date(now + 30 * dayMs),
          status: "in_progress",
          metricTarget: "10+ customer discovery interviews & validated problem brief",
          deliverablesJson: [
            "Customer discovery interview script",
            "Competitor & alternative workaround matrix",
            "Validated problem-solution fit brief",
          ],
        },
      });

      const m2 = await tx.milestone.create({
        data: {
          roadmapId: roadmap.id,
          workspaceId,
          monthNumber: 2,
          title: `MVP Build & Closed Pilot`,
          description: `Deliver the minimal atomic product loop addressing ${data.problemStatement || data.idea.slice(0, 120)}.`,
          targetDate: new Date(now + 60 * dayMs),
          status: "planned",
          metricTarget: "3-5 active pilot users testing core workflow",
          deliverablesJson: [
            "MVP specification & core architecture",
            "Working pilot release",
            "Pilot feedback synthesis",
          ],
        },
      });

      const m3 = await tx.milestone.create({
        data: {
          roadmapId: roadmap.id,
          workspaceId,
          monthNumber: 3,
          title: `Launch & Initial Revenue`,
          description: `Execute go-to-market launch (${data.businessModel || "core pricing"}) toward ${data.revenueGoals || "first paying customers"}.`,
          targetDate: new Date(now + 90 * dayMs),
          status: "planned",
          metricTarget: data.revenueGoals || "First paying customers & repeatable acquisition loop",
          deliverablesJson: [
            "Go-to-market launch plan & landing page",
            "Pricing tiers & checkout setup",
            "Weekly growth experiment cadence",
          ],
        },
      });

      await tx.task.createMany({
        data: [
          {
            workspaceId,
            milestoneId: m1.id,
            title: `Draft 10 unbiased Mom Test questions for ${data.targetCustomers || "target users"}`,
            status: TaskStatus.TODO,
            priority: TaskPriority.HIGH,
            dueDate: new Date(now + 3 * dayMs),
          },
          {
            workspaceId,
            milestoneId: m1.id,
            title: "Run SCOUT competitor & workaround analysis",
            status: TaskStatus.TODO,
            priority: TaskPriority.HIGH,
            dueDate: new Date(now + 5 * dayMs),
          },
          {
            workspaceId,
            milestoneId: m2.id,
            title: "Define single-loop MVP scope with NEXUS",
            status: TaskStatus.BACKLOG,
            priority: TaskPriority.MEDIUM,
            dueDate: new Date(now + 20 * dayMs),
          },
          {
            workspaceId,
            milestoneId: m3.id,
            title: "Model initial pricing & runway with FINN",
            status: TaskStatus.BACKLOG,
            priority: TaskPriority.MEDIUM,
            dueDate: new Date(now + 45 * dayMs),
          },
        ],
      });
    }

    // Store confirmed founder & startup facts in long-term Memory
    await tx.memory.createMany({
      data: [
        {
          workspaceId,
          category: MemoryCategory.STARTUP,
          content: `Startup "${data.name.trim()}" (${data.stage} stage): ${data.idea}`,
          sourceType: "onboarding",
          confidence: ConfidenceLevel.CONFIRMED,
        },
        ...(data.targetCustomers
          ? [
              {
                workspaceId,
                category: MemoryCategory.CUSTOMER,
                content: `Target customers: ${data.targetCustomers}${data.geographicMarket ? ` in ${data.geographicMarket}` : ""}`,
                sourceType: "onboarding",
                confidence: ConfidenceLevel.CONFIRMED,
              },
            ]
          : []),
        ...(data.majorChallenges
          ? [
              {
                workspaceId,
                category: MemoryCategory.STARTUP,
                content: `Key founder-reported challenges: ${data.majorChallenges}`,
                sourceType: "onboarding",
                confidence: ConfidenceLevel.CONFIRMED,
              },
            ]
          : []),
      ],
    });

    return { founderProfile, startupProfile, roadmapId };
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "onboarding.complete",
    entityType: "StartupProfile",
    entityId: result.startupProfile.id,
  });

  return NextResponse.json(result, { status: 201 });
}
