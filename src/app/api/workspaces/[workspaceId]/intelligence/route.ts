import { NextResponse } from "next/server";
import { z } from "zod";
import { IntelligenceType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { retrieveWorkspaceContext, sanitizeUntrustedText } from "@/lib/ai/context";
import { AIProviderNotConfiguredError, generateStructuredAI } from "@/lib/ai/providers";
import { recordAuditEvent } from "@/lib/security/audit";

const generateIntelligenceSchema = z.object({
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
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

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
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = generateIntelligenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request." },
      { status: 400 }
    );
  }

  try {
    const ctx = await retrieveWorkspaceContext(
      workspaceId,
      access.user.id,
      parsed.data.type
    );

    const system = `You are SCOUT & ALEX performing Startup Intelligence analysis (${parsed.data.type}).
CRITICAL INTEGRITY RULES:
- Never fabricate market size statistics (TAM/SAM/SOM numbers), competitor revenue, citations, or customer validation.
- If external market data is unavailable, provide methodology and mark figures as "Needs external verification".
- Clearly distinguish confirmedFacts (from workspace/user) vs assumptionsAndHypotheses (AI reasoning).
- Do not claim an idea is validated based solely on LLM opinion.`;

    const prompt = `${ctx.contextMarkdown}

# INTELLIGENCE REQUEST
Analysis Type: ${parsed.data.type}
Additional Focus: ${sanitizeUntrustedText(parsed.data.focusPrompt || "Comprehensive startup analysis", 1000)}`;

    const aiRes = await generateStructuredAI({
      workspaceId,
      userId: access.user.id,
      operation: `intelligence.${parsed.data.type.toLowerCase()}`,
      task: "research",
      system,
      prompt,
      schema: intelligenceOutputSchema,
    });

    const out = aiRes.object;
    const report = await prisma.intelligenceReport.create({
      data: {
        workspaceId,
        type: parsed.data.type,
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
      metadata: { type: parsed.data.type },
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    if (err instanceof AIProviderNotConfiguredError) {
      return NextResponse.json(
        { error: err.message, providerConfigured: false },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : "Failed to generate intelligence.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
