import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
  withDatabaseGuard,
} from "@/lib/db-errors";
import {
  AiProviderExecutionError,
  AiProviderNotConfiguredError,
} from "@/lib/ai/providers";
import {
  agentExecuteRequestSchema,
  executeAgentWorkOnServer,
} from "@/lib/ai/agent-executor";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) {
    return access.response;
  }

  const rate = await checkRateLimit(`agent-exec:${access.user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before running another agent." },
      { status: 429 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = agentExecuteRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid execution payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    try {
      const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);
      const result = await executeAgentWorkOnServer({
        workspaceId,
        agentId: parsed.data.agentId,
        routineId: parsed.data.routineId,
        skillId: parsed.data.skillId,
        objective: parsed.data.objective,
        byokKeys,
      });

      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      if (err instanceof AiProviderNotConfiguredError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: 503 }
        );
      }
      if (err instanceof AiProviderExecutionError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: 502 }
        );
      }
      if (isDatabaseUnavailableError(err)) {
        return databaseUnavailableResponse();
      }
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to execute agent workflow.",
        },
        { status: 500 }
      );
    }
  });
}
