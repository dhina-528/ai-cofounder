import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { recordAuditEvent } from "@/lib/security/audit";

const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  locale: z.string().trim().min(2).max(20).optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  return withDatabaseGuard(async () => {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        timezone: true,
        locale: true,
        createdAt: true,
      },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({ user });
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.timezone !== undefined
          ? { timezone: parsed.data.timezone }
          : {}),
        ...(parsed.data.locale !== undefined ? { locale: parsed.data.locale } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        timezone: true,
        locale: true,
        createdAt: true,
      },
    });

    await recordAuditEvent({
      workspaceId: null,
      userId: auth.user.id,
      action: "user.profile.update",
      entityType: "User",
      entityId: auth.user.id,
      metadata: { fields: Object.keys(parsed.data) },
    });

    return NextResponse.json({ user: updated });
  });
}
