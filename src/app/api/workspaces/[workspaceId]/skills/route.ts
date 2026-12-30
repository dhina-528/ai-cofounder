import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { SKILL_REGISTRY } from "@/lib/skills/registry";
import { skillCatalog } from "@/lib/skills";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const executions = await prisma.skillExecution.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({
      skills: SKILL_REGISTRY,
      legacySkills: skillCatalog,
      executions,
    });
  });
}
