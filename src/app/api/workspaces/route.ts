import { NextResponse } from "next/server";
import { z } from "zod";
import { WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/workspace";
import { recordAuditEvent } from "@/lib/security/audit";
import { DEFAULT_AGENT_SEEDS } from "@/lib/agents/defaults";

const createWorkspaceSchema = z.object({
  name: z.string().min(1, "Workspace name is required").max(120),
  stage: z.string().min(1).max(40).optional(),
  description: z.string().max(1000).optional(),
});

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "startup"}-${suffix}`;
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const memberships = await prisma.workspaceMembership.findMany({
    where: { userId: auth.user.id },
    include: {
      workspace: {
        include: {
          startupProfile: {
            select: {
              name: true,
              stage: true,
              tagline: true,
              readinessScore: true,
              onboardingCompleted: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    workspaces: memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      stage: m.workspace.startupProfile?.stage ?? m.workspace.stage,
      description: m.workspace.description,
      tagline: m.workspace.startupProfile?.tagline ?? null,
      readinessScore: m.workspace.startupProfile?.readinessScore ?? 0,
      onboardingCompleted: m.workspace.startupProfile?.onboardingCompleted ?? false,
      role: m.role,
      createdAt: m.workspace.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const name = parsed.data.name.trim();
  const stage = parsed.data.stage || "idea";

  const workspace = await prisma.$transaction(async (tx) => {
    const ws = await tx.workspace.create({
      data: {
        name,
        slug: slugify(name),
        stage,
        description: parsed.data.description?.trim() ?? null,
        createdById: auth.user.id,
      },
    });

    await tx.workspaceMembership.create({
      data: {
        workspaceId: ws.id,
        userId: auth.user.id,
        role: WorkspaceRole.FOUNDER,
      },
    });

    await tx.startupProfile.create({
      data: {
        workspaceId: ws.id,
        name,
        stage,
      },
    });

    await tx.founderProfile.create({
      data: {
        userId: auth.user.id,
        workspaceId: ws.id,
        skills: [],
      },
    });

    await tx.agentConfig.createMany({
      data: DEFAULT_AGENT_SEEDS.map((a) => ({
        workspaceId: ws.id,
        agentKey: a.agentKey,
        displayName: a.displayName,
        role: a.role,
        department: a.department,
        systemPrompt: a.systemPrompt,
        modelPreference: a.modelPreference,
        permissionsJson: a.permissions,
      })),
    });

    return ws;
  });

  await recordAuditEvent({
    workspaceId: workspace.id,
    userId: auth.user.id,
    action: "workspace.create",
    entityType: "Workspace",
    entityId: workspace.id,
  });

  return NextResponse.json({ workspace }, { status: 201 });
}
