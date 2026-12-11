import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES, requireWorkspaceAccess } from "@/lib/auth/workspace";
import { recordAuditEvent } from "@/lib/security/audit";

const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  stage: z.string().min(1).max(40).optional(),
  description: z.string().max(1000).nullable().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      startupProfile: true,
      founderProfiles: {
        where: { userId: access.user.id },
      },
      memberships: {
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      },
    },
  });

  if (!workspace) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  return NextResponse.json({
    workspace,
    role: access.role,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, ADMIN_ROLES);
  if (access.error) return access.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const workspace = await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.stage !== undefined ? { stage: parsed.data.stage } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
    },
  });

  await recordAuditEvent({
    workspaceId,
    userId: access.user.id,
    action: "workspace.update",
    entityType: "Workspace",
    entityId: workspaceId,
  });

  return NextResponse.json({ workspace });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, ["FOUNDER"]);
  if (access.error) return access.error;

  await prisma.workspace.delete({ where: { id: workspaceId } });

  await recordAuditEvent({
    userId: access.user.id,
    action: "workspace.delete",
    entityType: "Workspace",
    entityId: workspaceId,
  });

  return NextResponse.json({ ok: true });
}
