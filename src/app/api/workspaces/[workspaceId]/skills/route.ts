import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth/workspace";
import { SKILL_REGISTRY } from "@/lib/skills/registry";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const executions = await prisma.skillExecution.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    skills: SKILL_REGISTRY,
    executions,
  });
}
