import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { runMultiAgentWorkflow } from "@/lib/agents/orchestrator";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import { AIProviderNotConfiguredError } from "@/lib/ai/providers";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
  withDatabaseGuard,
} from "@/lib/db-errors";
import { checkRateLimit } from "@/lib/rate-limit";

const orchestrateSchema = z.object({
  objective: z.string().min(5).max(2000),
  agents: z.array(z.nativeEnum(AgentKey)).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const rl = await checkRateLimit(`agent:orchestrate:${access.user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Orchestration rate limit exceeded." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = orchestrateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid objective." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    try {
      const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);
      const result = await runMultiAgentWorkflow({
        workspaceId,
        userId: access.user.id,
        objective: parsed.data.objective,
        agents: parsed.data.agents,
        byokKeys,
      });
      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      if (err instanceof AIProviderNotConfiguredError) {
        return NextResponse.json(
          { error: err.message, providerConfigured: false },
          { status: 503 }
        );
      }
      if (isDatabaseUnavailableError(err)) {
        return databaseUnavailableResponse();
      }
      console.error("Agent orchestration failed:", err);
      return NextResponse.json(
        { error: "Orchestration failed. Please verify your provider configuration and try again." },
        { status: 500 }
      );
    }
  });
}
