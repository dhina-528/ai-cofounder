import { NextResponse } from "next/server";
import { WorkspaceRole } from "@prisma/client";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";

const addMemberSchema = z.object({
  email: z.string().trim().email().max(255),
  role: z.nativeEnum(WorkspaceRole).default(WorkspaceRole.EDITOR),
});

const updateMemberSchema = z.object({
  memberId: z.string().min(1),
  role: z.nativeEnum(WorkspaceRole),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      members: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        createdAt: m.createdAt,
        user: m.user,
      })),
      currentUserRole: access.role,
    });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = addMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid member payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const normalizedEmail = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, image: true },
    });
    if (!user) {
      return NextResponse.json(
        {
          error:
            "No registered account matches that email yet. Ask your teammate to register first, then add them here.",
        },
        { status: 404 }
      );
    }

    const existing = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } },
    });
    if (existing) {
      return NextResponse.json(
        { error: "That user is already a member of this workspace." },
        { status: 409 }
      );
    }

    const member = await prisma.workspaceMember.create({
      data: {
        workspaceId,
        userId: user.id,
        role: parsed.data.role,
      },
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    });

    await prisma.notification.create({
      data: {
        workspaceId,
        userId: user.id,
        type: "workspace_invite",
        title: "Added to startup workspace",
        body: `You were added as ${member.role}.`,
        link: "/dashboard",
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "member.add",
      entityType: "WorkspaceMember",
      entityId: member.id,
      metadata: { targetUserId: user.id, role: member.role },
    });

    return NextResponse.json({ member }, { status: 201 });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "OWNER");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid role update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.workspaceMember.findFirst({
      where: { id: parsed.data.memberId, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (existing.role === WorkspaceRole.OWNER && parsed.data.role !== WorkspaceRole.OWNER) {
      const ownerCount = await prisma.workspaceMember.count({
        where: { workspaceId, role: WorkspaceRole.OWNER },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Cannot demote the last workspace owner." },
          { status: 400 }
        );
      }
    }

    const member = await prisma.workspaceMember.update({
      where: { id: existing.id },
      data: { role: parsed.data.role },
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "member.role.update",
      entityType: "WorkspaceMember",
      entityId: member.id,
      metadata: { role: member.role },
    });

    return NextResponse.json({ member });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const memberId = url.searchParams.get("memberId");
  if (!memberId) {
    return NextResponse.json({ error: "memberId is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const isSelf = existing.userId === access.user.id;
    if (!isSelf && access.role !== WorkspaceRole.OWNER) {
      return NextResponse.json(
        { error: "Only workspace owners can remove other members." },
        { status: 403 }
      );
    }

    if (existing.role === WorkspaceRole.OWNER) {
      const ownerCount = await prisma.workspaceMember.count({
        where: { workspaceId, role: WorkspaceRole.OWNER },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Cannot remove the last workspace owner." },
          { status: 400 }
        );
      }
    }

    await prisma.workspaceMember.delete({ where: { id: existing.id } });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "member.remove",
      entityType: "WorkspaceMember",
      entityId: existing.id,
      metadata: { removedUserId: existing.userId },
    });

    return NextResponse.json({ ok: true });
  });
}
