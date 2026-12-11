import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, workspaces: [] }, { status: 200 });
  }

  const memberships = await prisma.workspaceMembership.findMany({
    where: { userId: user.id },
    include: {
      workspace: {
        include: {
          startupProfile: {
            select: {
              name: true,
              stage: true,
              readinessScore: true,
              onboardingCompleted: true,
              tagline: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    user,
    workspaces: memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      stage: m.workspace.startupProfile?.stage ?? m.workspace.stage,
      tagline: m.workspace.startupProfile?.tagline ?? null,
      readinessScore: m.workspace.startupProfile?.readinessScore ?? 0,
      onboardingCompleted: m.workspace.startupProfile?.onboardingCompleted ?? false,
      role: m.role,
    })),
  });
}
