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
  status: "completed" | "failed";
  error?: string;
}

const MAX_ORCHESTRATION_STEPS = 6;

export async function runMultiAgentWorkflow(params: {
  workspaceId: string;
  userId: string;
  objective: string;
  agents?: AgentKey[];
  preferredProvider?: "google" | "openai" | "anthropic";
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

    let lastErr: unknown;
    let stepSucceeded = false;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await executeAgent({
          workspaceId: params.workspaceId,
          userId: params.userId,
          agentKey,
          prompt,
          triggerType: "orchestration",
          preferredProvider: params.preferredProvider,
          byokKeys: params.byokKeys,
        });

        results.push({
          agentKey,
          executionId: res.execution.id,
          artifactId: res.artifact.id,
          headline: res.output.headline,
          summary: res.output.executiveSummary,
          status: "completed",
        });

        const deliverablePreview = res.output.deliverableMarkdown
          ? res.output.deliverableMarkdown.slice(0, 600)
          : "";
        accumulatedContext += `\n[${agentKey} Finding]: ${res.output.headline} — ${res.output.executiveSummary}${
          deliverablePreview ? `\n${deliverablePreview}` : ""
        }\n`;
        stepSucceeded = true;
        break;
      } catch (err) {
        lastErr = err;
        // Retry once only on likely transient errors
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        const transient =
          attempt === 0 &&
          (msg.includes("timeout") ||
            msg.includes("429") ||
            msg.includes("502") ||
            msg.includes("503") ||
            msg.includes("504"));
        if (!transient) break;
      }
    }

    if (!stepSucceeded) {
      const errorMsg =
        lastErr instanceof Error ? lastErr.message : "Agent execution failed.";
      results.push({
        agentKey,
        executionId: "",
        artifactId: "",
        headline: `${agentKey} step failed`,
        summary: errorMsg,
        status: "failed",
        error: errorMsg,
      });
      accumulatedContext += `\n[${agentKey} Failed]: ${errorMsg}\n`;
    }
  }

  const completedSteps = results.filter((r) => r.status === "completed");
  if (completedSteps.length === 0) {
    throw new Error(
      `All agents in the orchestration failed (${results
        .map((r) => `${r.agentKey}: ${r.error ?? "failed"}`)
        .join("; ")}).`
    );
  }

  const failedSteps = results.filter((r) => r.status === "failed");
  const decision = await prisma.decision.create({
    data: {
      workspaceId: params.workspaceId,
      title: `Multi-Agent Plan: ${params.objective.slice(0, 100)}`,
      description: `Collaborative plan synthesized by ${completedSteps
        .map((r) => r.agentKey)
        .join(", ")}${
        failedSteps.length > 0
          ? ` (${failedSteps.length} step(s) failed: ${failedSteps
              .map((r) => r.agentKey)
              .join(", ")})`
          : ""
      }.`,
      context: accumulatedContext,
      optionsJson: completedSteps.map(
        (r) => `${r.agentKey}: ${r.headline}`
      ) as Prisma.InputJsonValue,
      evidenceJson: completedSteps
        .map((r) => r.artifactId)
        .filter(Boolean) as Prisma.InputJsonValue,
      recommendation:
        completedSteps[completedSteps.length - 1]?.summary ||
        "Review generated artifacts and approve next steps.",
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
    metadata: {
      agents: sequence,
      stepsCompleted: completedSteps.length,
      stepsFailed: failedSteps.length,
    },
  });

  return { steps: results, decision };
}
