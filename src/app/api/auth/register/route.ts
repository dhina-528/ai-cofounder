import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
} from "@/lib/db-errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validation";
import { initialAgents } from "@/lib/agent-data";
import { initialAiClone, initialOrgKnowledge } from "@/lib/mock-knowledge";
import { generateRoadmapFromOnboarding } from "@/lib/planner";

const REGISTER_WINDOW_MS = 15 * 60_000;
const REGISTER_IP_MAX = 10;
const REGISTER_EMAIL_MAX = 5;

function rateLimitExceededResponse(resetAt: Date) {
  const retryAfterSec = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: "Too many registration attempts. Please wait before trying again.",
      resetAt: resetAt.toISOString(),
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Remaining": "0",
      },
    }
  );
}

export async function POST(request: Request) {
  const clientIp = getClientIp(request);
  const ipRate = await checkRateLimit(
    `register:ip:${clientIp}`,
    REGISTER_IP_MAX,
    REGISTER_WINDOW_MS
  );
  if (!ipRate.allowed) {
    return rateLimitExceededResponse(ipRate.resetAt);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }

    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid registration input.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { name, email, password, role } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  const emailRate = await checkRateLimit(
    `register:email:${normalizedEmail}`,
    REGISTER_EMAIL_MAX,
    REGISTER_WINDOW_MS
  );
  if (!emailRate.allowed) {
    return rateLimitExceededResponse(emailRate.resetAt);
  }

  const founderRole = role?.trim() || "Founder";

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const starterOnboarding = {
      name: `${name}'s Startup`,
      tagline: "Turn unstructured ideas into a validated 90-day execution plan",
      description: "",
      targetAudience: "Early adopters & pilot customers",
      monetization: "B2B SaaS Subscription",
      currentStage: "ideation" as const,
      primaryGoal90Days: "Validate problem-solution fit and convert first pilot customers",
      biggestChallenge: "Securing unbiased customer discovery calls",
    };

    const starterMilestones = generateRoadmapFromOnboarding(starterOnboarding);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name,
          email: normalizedEmail,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: starterOnboarding.name,
          tagline: starterOnboarding.tagline,
          targetMarket: starterOnboarding.targetAudience,
          stage: starterOnboarding.currentStage,
          progressPercent: 0,
          readinessScore: 35,
          currentWeeklyGoal:
            "Complete onboarding or conduct 5 discovery calls with target buyers.",
          founderName: name,
          founderRole,
          onboardingData: starterOnboarding as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.startupProfile.create({
        data: {
          workspaceId: workspace.id,
          name: starterOnboarding.name,
          tagline: starterOnboarding.tagline,
          idea: starterOnboarding.tagline,
          stage: "ideation",
          onboardingCompleted: false,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      await tx.milestone.createMany({
        data: starterMilestones.map((m) => ({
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
        })),
      });

      await tx.agent.createMany({
        data: initialAgents.map((agent) => ({
          workspaceId: workspace.id,
          slug: agent.id,
          displayName: agent.displayName,
          role: agent.role,
          department: agent.department,
          avatar: agent.avatar,
          color: agent.color,
          model: agent.model,
          enabled: agent.enabled,
          schedule: agent.schedule,
          status: agent.status,
          skills: agent.skills,
          systemPrompt: agent.systemPrompt,
          routines: agent.routines as unknown as Prisma.InputJsonValue,
        })),
      });

      await tx.aiClone.create({
        data: {
          workspaceId: workspace.id,
          founderName: name,
          founderRole,
          decisionPrinciples: initialAiClone.decisionPrinciples,
          vetoRules: initialAiClone.vetoRules,
          communicationTone: initialAiClone.communicationTone,
          pastMistakes: initialAiClone.pastMistakes,
        },
      });

      await tx.orgKnowledge.create({
        data: {
          workspaceId: workspace.id,
          companyIdentity: `${starterOnboarding.name} – ${starterOnboarding.tagline}`,
          brandVoice: initialOrgKnowledge.brandVoice,
          valueProposition: initialOrgKnowledge.valueProposition,
          targetICP: starterOnboarding.targetAudience,
          elevatorPitch: initialOrgKnowledge.elevatorPitch,
          competitors: initialOrgKnowledge.competitors as unknown as Prisma.InputJsonValue,
          pricingTiers: initialOrgKnowledge.pricingTiers as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.channelIntegration.create({
        data: {
          workspaceId: workspace.id,
          preferredLlmProvider: "gemini",
        },
      });

      return { user, workspaceId: workspace.id };
    });

    return NextResponse.json(
      {
        user: result.user,
        workspaceId: result.workspaceId,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    if (isDatabaseUnavailableError(err)) {
      return databaseUnavailableResponse(
        "Account registration requires PostgreSQL. You can explore Demo Mode right away while the database is offline."
      );
    }

    console.error("Registration error:", err);
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again." },
      { status: 500 }
    );
  }
}
