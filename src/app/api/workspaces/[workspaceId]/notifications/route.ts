import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

const markReadSchema = z.object({
  notificationId: z.string().optional(),
  markAllRead: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const notifications = await prisma.notification.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ notifications });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => ({}));
  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    if (parsed.data.markAllRead) {
      await prisma.notification.updateMany({
        where: { workspaceId, isRead: false },
        data: { isRead: true },
      });
    } else if (parsed.data.notificationId) {
      await prisma.notification.updateMany({
        where: { id: parsed.data.notificationId, workspaceId },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ ok: true });
  });
}
