import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";

const projectCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(["active", "paused", "completed", "archived"]).default("active"),
});

const projectUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["active", "paused", "completed", "archived"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const projects = await prisma.project.findMany({
      where: { workspaceId },
      include: { _count: { select: { tasks: true } } },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ projects });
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
  const parsed = projectCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid project payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const project = await prisma.project.create({
      data: {
        workspaceId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        status: parsed.data.status,
      },
      include: { _count: { select: { tasks: true } } },
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "project.create",
      entityType: "Project",
      entityId: project.id,
      metadata: { name: project.name },
    });

    return NextResponse.json({ project }, { status: 201 });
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
  const parsed = projectUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid project update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const existing = await prisma.project.findFirst({
      where: { id: parsed.data.id, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description }
          : {}),
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      },
      include: { _count: { select: { tasks: true } } },
    });

    return NextResponse.json({ project });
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
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const res = await prisma.project.deleteMany({
      where: { id, workspaceId },
    });
    if (res.count === 0) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "project.delete",
      entityType: "Project",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  });
}
