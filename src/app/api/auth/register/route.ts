import { NextResponse } from "next/server";
import { z } from "zod";
import { WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { recordAuditEvent } from "@/lib/security/audit";
import { DEFAULT_AGENT_SEEDS } from "@/lib/agents/defaults";

const registerSchema = z.object({
  email: z.string().email("Valid email is required").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  name: z.string().min(1, "Name is required").max(120),
  workspaceName: z.string().min(1).max(120).optional(),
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

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`auth:register:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const wsName = parsed.data.workspaceName?.trim() || `${parsed.data.name.trim()}'s Startup`;

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        name: parsed.data.name.trim(),
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        locale: true,
      },
    });

    const workspace = await tx.workspace.create({
      data: {
        name: wsName,
        slug: slugify(wsName),
        stage: "idea",
        createdById: user.id,
      },
    });

    await tx.workspaceMembership.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        role: WorkspaceRole.FOUNDER,
      },
    });

    await tx.startupProfile.create({
      data: {
        workspaceId: workspace.id,
        name: wsName,
        stage: "idea",
      },
    });

    await tx.founderProfile.create({
      data: {
        userId: user.id,
        workspaceId: workspace.id,
        skills: [],
      },
    });

    await tx.agentConfig.createMany({
      data: DEFAULT_AGENT_SEEDS.map((a) => ({
        workspaceId: workspace.id,
        agentKey: a.agentKey,
        displayName: a.displayName,
        role: a.role,
        department: a.department,
        systemPrompt: a.systemPrompt,
        modelPreference: a.modelPreference,
        permissionsJson: a.permissions,
      })),
    });

    return { user, workspace };
  });

  await createSession(result.user.id, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });

  await recordAuditEvent({
    workspaceId: result.workspace.id,
    userId: result.user.id,
    action: "auth.register",
    entityType: "User",
    entityId: result.user.id,
    ipAddress: ip,
  });

  return NextResponse.json(
    {
      user: result.user,
      workspace: result.workspace,
    },
    { status: 201 }
  );
}
