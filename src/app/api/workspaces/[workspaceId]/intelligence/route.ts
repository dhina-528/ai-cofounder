import { NextResponse } from "next/server";
import { z } from "zod";
import { IntelligenceType, Prisma } from "@prisma/client";
import { generateStartupIntelligence } from "@/lib/ai/agent-runner";
import { resolveWorkspaceByokKeys } from "@/lib/ai/byok";
import { retrieveWorkspaceContext, sanitizeUntrustedText } from "@/lib/ai/context";
import { AiProviderNotConfiguredError, generateStructuredAI } from "@/lib/ai/providers";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
  withDatabaseGuard,
} from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordAuditEvent } from "@/lib/security/audit";
import { intelligenceGenerateSchema } from "@/lib/validation";
import { loadSerializedWorkspace } from "@/lib/workspace-serializer";

const generateReportSchema = z.object({
  type: z.nativeEnum(IntelligenceType),
  focusPrompt: z.string().max(1500).optional(),
});

const intelligenceOutputSchema = z.object({
  title: z.string(),
  summary: z.string(),
  confidenceScore: z.number().int().min(0).max(100),
  evidenceStatus: z.enum(["verified_user_data", "hypothesis", "mixed"]),
  confirmedFacts: z.array(z.string()),
  assumptionsAndHypotheses: z.array(z.string()),
  evidenceGaps: z.array(z.string()),
  sections: z.array(
    z.object({
      heading: z.string(),
      content: z.string(),
      items: z.array(z.string()).default([]),
    })
  ),
  recommendedExperiments: z.array(
    z.object({
      experiment: z.string(),
      successCriteria: z.string(),
    })
  ),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [reports, competitors] = await Promise.all([
      prisma.intelligenceReport.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.competitor.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ reports, competitors });
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const byokKeys = await resolveWorkspaceByokKeys(workspaceId, request);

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

      const parsedReport = generateReportSchema.safeParse(rawJson);
      if (parsedReport.success) {
        try {
          const ctx = await retrieveWorkspaceContext(
            workspaceId,
            access.user.id,
            parsedReport.data.type
          );

          const system = `You are SCOUT & ALEX performing Startup Intelligence analysis (${parsedReport.data.type}).
CRITICAL INTEGRITY RULES:
- Never fabricate market size statistics (TAM/SAM/SOM numbers), competitor revenue, citations, or customer validation.
- If external market data is unavailable, provide methodology and mark figures as "Needs external verification".
- Clearly distinguish confirmedFacts (from workspace/user) vs assumptionsAndHypotheses (AI reasoning).
- Do not claim an idea is validated based solely on LLM opinion.`;

          const prompt = `${ctx.contextMarkdown}

# INTELLIGENCE REQUEST
Analysis Type: ${parsedReport.data.type}
Additional Focus: ${sanitizeUntrustedText(
            parsedReport.data.focusPrompt || "Comprehensive startup analysis",
            1000
          )}`;

          const aiRes = await generateStructuredAI({
            workspaceId,
            userId: access.user.id,
            operation: `intelligence.${parsedReport.data.type.toLowerCase()}`,
            task: "research",
            byokKeys,
            system,
            prompt,
            schema: intelligenceOutputSchema,
          });

          const out = aiRes.object;
          const report = await prisma.intelligenceReport.create({
            data: {
              workspaceId,
              type: parsedReport.data.type,
              title: out.title,
              summary: out.summary,
              contentJson: out as Prisma.InputJsonValue,
              confidenceScore: out.confidenceScore,
              evidenceStatus: out.evidenceStatus,
              sourcesJson: out.confirmedFacts as Prisma.InputJsonValue,
            },
          });

          await recordAuditEvent({
            workspaceId,
            userId: access.user.id,
            action: "intelligence.generate",
            entityType: "IntelligenceReport",
            entityId: report.id,
            metadata: { type: parsedReport.data.type },
          });

          return NextResponse.json({ report }, { status: 201 });
        } catch (err) {
          if (err instanceof AiProviderNotConfiguredError) {
            return NextResponse.json(
              { error: err.message, providerConfigured: false },
              { status: 503 }
            );
          }
          if (isDatabaseUnavailableError(err)) {
            return databaseUnavailableResponse();
          }
          const msg =
            err instanceof Error ? err.message : "Failed to generate intelligence.";
          return NextResponse.json({ error: msg }, { status: 500 });
        }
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
      byokKeys,
      focusArea: parsedBody.focusArea,
    });

    return NextResponse.json({ report }, { status: 200 });
  });
}
