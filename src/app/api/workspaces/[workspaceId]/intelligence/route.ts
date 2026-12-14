import { NextResponse } from "next/server";
import { generateStartupIntelligence } from "@/lib/ai/agent-runner";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { intelligenceGenerateSchema } from "@/lib/validation";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const rateLimit = await checkRateLimit(`ai-intel:${access.user.id}`, 20, 60_000);
  if (!rateLimit.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before generating another report.",
        resetAt: rateLimit.resetAt.toISOString(),
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  let parsedBody: {
    preferredProvider?: "google" | "gemini" | "openai" | "anthropic" | "local_heuristic" | "auto";
    focusArea?: string;
  } = {};

  const rawText = await request.text();
  if (rawText.trim().length > 0) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const parsed = intelligenceGenerateSchema.safeParse(rawJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid intelligence request payload." },
        { status: 400 }
      );
    }
    parsedBody = parsed.data;
  }

  const state = await loadSerializedWorkspace(workspaceId, prisma);
  if (!state) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const report = await generateStartupIntelligence({
    project: state.project,
    milestones: state.milestones,
    tasks: state.tasks,
    blockers: state.project.blockers,
    aiClone: state.aiClone,
    orgKnowledge: state.orgKnowledge,
    preferredProvider:
      parsedBody.preferredProvider ?? state.integrations.preferredLlmProvider,
    focusArea: parsedBody.focusArea,
  });

  return NextResponse.json({ report }, { status: 200 });
}
