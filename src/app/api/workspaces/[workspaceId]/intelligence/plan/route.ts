import { NextResponse } from "next/server";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import {
  AiProviderExecutionError,
  AiProviderNotConfiguredError,
} from "@/lib/ai/providers";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
  withDatabaseGuard,
} from "@/lib/db-errors";
import {
  intelligencePlanRequestSchema,
  runStartupIntelligenceAndPlan,
} from "@/lib/ai/intelligence-planner";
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

  const rate = await checkRateLimit(`intel-plan:${access.user.id}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before regenerating your adaptive plan." },
      { status: 429 }
    );
  }

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = intelligencePlanRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid intelligence request payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    try {
      const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);
      const result = await runStartupIntelligenceAndPlan({
        workspaceId,
        focusArea: parsed.data.focusArea,
        persistChanges: parsed.data.persistChanges,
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
      console.error("Startup Intelligence execution failed:", err);
      return NextResponse.json(
        { error: "Failed to run Startup Intelligence." },
        { status: 500 }
      );
    }
  });
}
