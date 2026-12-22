import { AgentKey, DecisionStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ByokKeyOverrides } from "@/lib/ai/byok";
import { executeAgent } from "./executor";
import { recordAuditEvent } from "@/lib/security/audit";

export interface OrchestrationStepResult {
  agentKey: AgentKey;
  executionId: string;
  artifactId: string;
  headline: string;
  summary: string;
}

const MAX_ORCHESTRATION_STEPS = 6;

export async function runMultiAgentWorkflow(params: {
  workspaceId: string;
  userId: string;
  objective: string;
  agents?: AgentKey[];
  byokKeys?: ByokKeyOverrides | null;
}) {
  const sequence: AgentKey[] = (
    params.agents && params.agents.length > 0
      ? params.agents
      : [AgentKey.ALEX, AgentKey.SCOUT, AgentKey.NEXUS, AgentKey.FINN, AgentKey.PULSE]
  ).slice(0, MAX_ORCHESTRATION_STEPS);

  const results: OrchestrationStepResult[] = [];
  let accumulatedContext = `Primary Founder Objective: ${params.objective}\n`;

  for (const agentKey of sequence) {
    const prompt = `${accumulatedContext}

Your role in this multi-agent collaboration is ${agentKey}. Build directly on prior team findings without duplicating work.`;

    const res = await executeAgent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      agentKey,
      prompt,
      triggerType: "orchestration",
      byokKeys: params.byokKeys,
    });

    results.push({
      agentKey,
      executionId: res.execution.id,
      artifactId: res.artifact.id,
      headline: res.output.headline,
      summary: res.output.executiveSummary,
    });

    accumulatedContext += `\n[${agentKey} Finding]: ${res.output.headline} — ${res.output.executiveSummary}\n`;
  }

  const decision = await prisma.decision.create({
    data: {
      workspaceId: params.workspaceId,
      title: `Multi-Agent Plan: ${params.objective.slice(0, 100)}`,
      description: `Collaborative plan synthesized by ${sequence.join(", ")}.`,
      context: accumulatedContext,
      optionsJson: results.map((r) => `${r.agentKey}: ${r.headline}`) as Prisma.InputJsonValue,
      evidenceJson: results.map((r) => r.artifactId) as Prisma.InputJsonValue,
      recommendation:
        results[results.length - 1]?.summary || "Review generated artifacts and approve next steps.",
      ownerId: params.userId,
      status: DecisionStatus.PROPOSED,
    },
  });

  await recordAuditEvent({
    workspaceId: params.workspaceId,
    userId: params.userId,
    action: "agent.orchestrate",
    entityType: "Decision",
    entityId: decision.id,
    metadata: { agents: sequence, stepsCompleted: results.length },
  });

  return { steps: results, decision };
}
