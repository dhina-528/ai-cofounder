import { ExecutionStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  mergeByokKeys,
  resolveWorkspaceByokKeys,
  type ByokKeyOverrides,
} from "@/lib/ai/byok";
import { retrieveWorkspaceContext, sanitizeUntrustedText } from "@/lib/ai/context";
import { AIProviderName, generateStructuredAI } from "@/lib/ai/providers";
import { AGENT_UI_META } from "@/lib/agents/defaults";
import { getSkillByKey } from "./registry";
import { recordAuditEvent } from "@/lib/security/audit";

const skillOutputSchema = z.object({
  title: z.string(),
  summary: z.string(),
  contentMarkdown: z.string(),
  evidenceUsed: z.array(z.string()),
  assumptions: z.array(z.string()),
  nextActions: z.array(z.string()),
});

export async function executePlatformSkill(params: {
  workspaceId: string;
  userId: string;
  skillKey: string;
  inputs: Record<string, string>;
  preferredProvider?: AIProviderName;
  byokKeys?: ByokKeyOverrides | null;
}) {
  const skill = getSkillByKey(params.skillKey);
  if (!skill) {
    throw new Error(`Unknown skill: ${params.skillKey}`);
  }

  for (const field of skill.inputFields) {
    if (field.required && !params.inputs[field.name]?.trim()) {
      throw new Error(`Missing required input: ${field.label}`);
    }
  }

  const execution = await prisma.skillExecution.create({
    data: {
      workspaceId: params.workspaceId,
      skillKey: skill.key,
      agentKey: skill.agentKey,
      status: ExecutionStatus.RUNNING,
      inputJson: params.inputs as Prisma.InputJsonValue,
    },
  });

  try {
    const ctx = await retrieveWorkspaceContext(
      params.workspaceId,
      params.userId,
      skill.displayName
    );

    const formattedInputs = Object.entries(params.inputs)
      .filter(([, v]) => v && v.trim().length > 0)
      .map(([k, v]) => `- ${k}: ${sanitizeUntrustedText(v, 500)}`)
      .join("\n");

    const system = `You are executing the "${skill.displayName}" startup skill on behalf of agent ${skill.agentKey}.
Instructions: ${skill.instructions}
Rules:
- Ground every recommendation in the workspace context.
- Never fabricate market stats, competitor figures, or actual revenue.
- Explicitly list confirmed facts in evidenceUsed and AI estimates in assumptions.`;

    const prompt = `${ctx.contextMarkdown}

# SKILL INPUTS
${formattedInputs || "No extra inputs provided; use startup workspace context."}

Generate the complete ${skill.displayName} deliverable in clean Markdown.`;

    const storedByokKeys = await resolveWorkspaceByokKeys(params.workspaceId);
    const resolvedByokKeys = mergeByokKeys(storedByokKeys, params.byokKeys);

    const aiRes = await generateStructuredAI({
      workspaceId: params.workspaceId,
      userId: params.userId,
      operation: `skill.${skill.key}`,
      task: skill.category === "finance" ? "analytical" : "strategic",
      preferredProvider: params.preferredProvider,
      byokKeys: resolvedByokKeys,
      system,
      prompt,
      schema: skillOutputSchema,
    });

    const out = aiRes.object;
    const meta = AGENT_UI_META[skill.agentKey];

    const artifact = await prisma.artifact.create({
      data: {
        workspaceId: params.workspaceId,
        title: out.title,
        type: `skill:${skill.key}`,
        category: skill.category,
        authorAgentId: meta.id,
        authorAgentName: meta.displayName,
        authorAvatar: meta.avatar,
        format: "markdown",
        content: out.contentMarkdown,
        summary: out.summary,
        agentKey: skill.agentKey,
        tags: [skill.category, skill.key, "skill"],
        sourceRefsJson: out.evidenceUsed as Prisma.InputJsonValue,
      },
    });

    const updated = await prisma.skillExecution.update({
      where: { id: execution.id },
      data: {
        status: ExecutionStatus.COMPLETED,
        outputJson: out as Prisma.InputJsonValue,
        artifactId: artifact.id,
        provider: aiRes.provider,
        model: aiRes.model,
        tokenCount: aiRes.promptTokens + aiRes.completionTokens,
        completedAt: new Date(),
      },
    });

    await recordAuditEvent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      action: "skill.execute",
      entityType: "SkillExecution",
      entityId: execution.id,
      metadata: { skillKey: skill.key, artifactId: artifact.id },
    });

    return { execution: updated, artifact, output: out };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Skill execution failed";
    await prisma.skillExecution.update({
      where: { id: execution.id },
      data: {
        status: ExecutionStatus.FAILED,
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    throw err;
  }
}
