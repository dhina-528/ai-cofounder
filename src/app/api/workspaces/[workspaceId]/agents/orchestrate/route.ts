import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { runMultiAgentWorkflow } from "@/lib/agents/orchestrator";
import { AIProviderNotConfiguredError } from "@/lib/ai/providers";

const orchestrateSchema = z.object({
  objective: z.string().min(5).max(2000),
  agents: z.array(z.nativeEnum(AgentKey)).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = orchestrateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid objective." },
      { status: 400 }
    );
  }

  try {
    const result = await runMultiAgentWorkflow({
      workspaceId,
      userId: access.user.id,
      objective: parsed.data.objective,
      agents: parsed.data.agents,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AIProviderNotConfiguredError) {
      return NextResponse.json(
        { error: err.message, providerConfigured: false },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : "Orchestration failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
