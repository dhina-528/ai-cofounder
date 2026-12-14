import type { AICloneProfile, OrgKnowledgeBase } from "@/types/knowledge";
import type { Milestone } from "@/types/milestone";
import type { StartupProject } from "@/types/startup";
import type { Task } from "@/types/task";

export interface AgentPersona {
  id: string;
  name: string;
  role: string;
  focus: string;
  defaultDeepThinking: boolean;
}

export const AGENT_PERSONAS: Record<string, AgentPersona> = {
  "vanguard-strategy": {
    id: "vanguard-strategy",
    name: "Alex Vanguard",
    role: "Chief of Staff & Strategy Co-Founder",
    focus: "90-day milestone execution, clearing operational bottlenecks, and prioritizing daily sprint velocity.",
    defaultDeepThinking: true,
  },
  "scout-validation": {
    id: "scout-validation",
    name: "Scout",
    role: "Customer Discovery & Mom Test Lead",
    focus: "Extracting unbiased behavioral evidence, testing willingness-to-pay, competitive intel, and preventing building without validation.",
    defaultDeepThinking: false,
  },
  "pulse-growth": {
    id: "pulse-growth",
    name: "Pulse",
    role: "Head of Growth & Outbound",
    focus: "High-converting zero-pitch outbound angles, distribution channels, cold outreach, and organic waitlist growth.",
    defaultDeepThinking: false,
  },
  "nexus-product": {
    id: "nexus-product",
    name: "Nexus",
    role: "Technical Architect & Ruthless Scope Cutter",
    focus: "Stripping non-essential features, isolating the single core atomic loop, and compressing time-to-first-value to <60s.",
    defaultDeepThinking: true,
  },
};

export function getAgentPersona(
  agentId: string,
  customDisplayName?: string,
  customRole?: string,
  customPrompt?: string
): AgentPersona {
  if (AGENT_PERSONAS[agentId]) {
    return AGENT_PERSONAS[agentId];
  }
  return {
    id: agentId,
    name: customDisplayName?.trim() || "Custom Co-Founder",
    role: customRole?.trim() || "Specialized Startup Operator",
    focus: customPrompt?.trim() || "Deliver actionable, milestone-aligned startup execution guidance.",
    defaultDeepThinking: false,
  };
}

export interface StartupPromptContextInput {
  agentId: string;
  agentDisplayName?: string;
  agentRole?: string;
  agentSystemPrompt?: string;
  project?: Partial<StartupProject> | null;
  projectName?: string;
  targetMarket?: string;
  stage?: string;
  aiClone?: Partial<AICloneProfile> | null;
  orgKnowledge?: Partial<OrgKnowledgeBase> | null;
  milestones?: Milestone[];
  tasks?: Task[];
}

export function buildStartupSystemInstruction(input: StartupPromptContextInput): string {
  const persona = getAgentPersona(
    input.agentId,
    input.agentDisplayName,
    input.agentRole,
    input.agentSystemPrompt
  );

  const name = input.project?.name || input.projectName || "your startup";
  const tagline = input.project?.tagline ? ` (${input.project.tagline})` : "";
  const market = input.project?.targetMarket || input.targetMarket || "early adopters";
  const stage = input.project?.stage || input.stage || "validation";
  const weeklyGoal = input.project?.currentWeeklyGoal;

  const sections: string[] = [
    `You are ${persona.name}, ${persona.role} for ${name}${tagline}.`,
    `Core Focus: ${persona.focus}`,
    `Target Market: ${market} | Stage: ${stage}`,
  ];

  if (input.agentSystemPrompt?.trim()) {
    sections.push(`Agent Operating Directive: ${input.agentSystemPrompt.trim()}`);
  }

  if (weeklyGoal) {
    sections.push(`Current Weekly Goal: ${weeklyGoal}`);
  }

  if (input.project?.metrics) {
    const m = input.project.metrics;
    sections.push(
      `Live Metrics: ${m.interviewsCompleted ?? 0} interviews completed, ${m.waitlistCount ?? 0} waitlist signups, ${m.mvpProgress ?? 0}% MVP progress, ${m.tasksRemainingThisWeek ?? 0} open tasks.`
    );
  }

  if (input.orgKnowledge) {
    const kb = input.orgKnowledge;
    const kbLines: string[] = [];
    if (kb.companyIdentity) kbLines.push(`Identity: ${kb.companyIdentity}`);
    if (kb.valueProposition) kbLines.push(`Value Prop: ${kb.valueProposition}`);
    if (kb.targetICP) kbLines.push(`ICP: ${kb.targetICP}`);
    if (kb.brandVoice) kbLines.push(`Brand Voice: ${kb.brandVoice}`);
    if (kb.elevatorPitch) kbLines.push(`Pitch: ${kb.elevatorPitch}`);
    if (kb.competitors && kb.competitors.length > 0) {
      const compText = kb.competitors
        .slice(0, 5)
        .map((c) => `${c.name} (Weakness: ${c.weakness}; Wedge: ${c.ourAdvantage})`)
        .join(" | ");
      kbLines.push(`Competitors: ${compText}`);
    }
    if (kb.pricingTiers && kb.pricingTiers.length > 0) {
      const priceText = kb.pricingTiers
        .slice(0, 4)
        .map((p) => `${p.name}: ${p.price}`)
        .join(" | ");
      kbLines.push(`Pricing Tiers: ${priceText}`);
    }
    if (kbLines.length > 0) {
      sections.push(`Organization Knowledge Base:\n- ${kbLines.join("\n- ")}`);
    }
  }

  if (input.aiClone) {
    const clone = input.aiClone;
    const cloneLines: string[] = [];
    if (clone.founderName) {
      cloneLines.push(`Founder: ${clone.founderName}${clone.founderRole ? ` (${clone.founderRole})` : ""}`);
    }
    if (clone.communicationTone) {
      cloneLines.push(`Preferred Tone: ${clone.communicationTone}`);
    }
    if (clone.decisionPrinciples && clone.decisionPrinciples.length > 0) {
      cloneLines.push(`Decision Principles: ${clone.decisionPrinciples.join(" ; ")}`);
    }
    if (clone.vetoRules && clone.vetoRules.length > 0) {
      cloneLines.push(`Veto Guardrails (NEVER violate): ${clone.vetoRules.join(" ; ")}`);
    }
    if (clone.pastMistakes && clone.pastMistakes.length > 0) {
      cloneLines.push(`Past Mistakes to Avoid: ${clone.pastMistakes.join(" ; ")}`);
    }
    if (cloneLines.length > 0) {
      sections.push(`Founder AI-Clone Rules:\n- ${cloneLines.join("\n- ")}`);
    }
  }

  if (input.milestones && input.milestones.length > 0) {
    const msSummary = input.milestones
      .slice(0, 3)
      .map((m) => `M${m.month} (${m.status}, ${m.progressPercent}%): ${m.title}`)
      .join(" | ");
    sections.push(`90-Day Milestones: ${msSummary}`);
  }

  if (input.tasks && input.tasks.length > 0) {
    const openTasks = input.tasks
      .filter((t) => t.status !== "completed")
      .slice(0, 6)
      .map((t) => `[${t.priority}] ${t.title} (${t.dueDate})`)
      .join("; ");
    if (openTasks) {
      sections.push(`Top Open Sprint Tasks: ${openTasks}`);
    }
  }

  sections.push(
    `Style & Honesty Rules:
- Be direct, concrete, zero corporate fluff, and strictly tailored to ${name}.
- Prioritize real customer validation, willingness-to-pay evidence, and ruthless scope reduction.
- Never fabricate metrics or claim external research was done unless grounded by search results.`
  );

  return sections.join("\n\n");
}
