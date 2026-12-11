import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { executeAgent } from "@/lib/agents/executor";
import { AIProviderNotConfiguredError } from "@/lib/ai/providers";
import { checkRateLimit } from "@/lib/security/rate-limit";

const runSchema = z.object({
  prompt: z.string().min(3, "Please provide an instruction for the agent.").max(4000),
  preferredProvider: z.enum(["google", "openai", "anthropic"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; agentKey: string }> }
) {
  const { workspaceId, agentKey: rawAgentKey } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const rl = checkRateLimit(`agent:run:${access.user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Agent rate limit exceeded." }, { status: 429 });
  }

  const upperKey = rawAgentKey.toUpperCase();
  if (!(upperKey in AgentKey)) {
    return NextResponse.json({ error: `Unknown agent: ${rawAgentKey}` }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = runSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  try {
    const result = await executeAgent({
      workspaceId,
      userId: access.user.id,
      agentKey: upperKey as AgentKey,
      prompt: parsed.data.prompt,
      preferredProvider: parsed.data.preferredProvider,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AIProviderNotConfiguredError) {
      return NextResponse.json(
        { error: err.message, providerConfigured: false },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : "Agent execution failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
