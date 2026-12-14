import { NextResponse } from "next/server";
import { buildStartupSystemInstruction } from "@/lib/llm/startup-context-prompt";
import { PreferredLLMProvider, runLLMWithFallback } from "@/lib/llm/server-client";
import type { Skill } from "@/lib/skills";
import type { AICloneProfile, OrgKnowledgeBase } from "@/types/knowledge";
import type { Milestone } from "@/types/milestone";
import type { StartupProject } from "@/types/startup";
import type { Task, TaskCategory, TaskPriority } from "@/types/task";

interface SkillRunBody {
  skill?: Skill;
  targetUrl?: unknown;
  project?: Partial<StartupProject>;
  milestones?: Milestone[];
  tasks?: Task[];
  aiClone?: Partial<AICloneProfile>;
  orgKnowledge?: Partial<OrgKnowledgeBase>;
  preferredProvider?: PreferredLLMProvider;
}

interface StructuredSkillOutput {
  output: string;
  deliverableTitle: string;
  milestoneMonth: 1 | 2 | 3;
  suggestedTask?: {
    title: string;
    description: string;
    priority: TaskPriority;
    category: TaskCategory;
    dueDate: string;
  };
}

const SKILL_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    output: { type: "string" },
    deliverableTitle: { type: "string" },
    milestoneMonth: { type: "integer", enum: [1, 2, 3] },
    suggestedTask: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
        category: {
          type: "string",
          enum: ["product", "validation", "marketing", "tech", "fundraising"],
        },
        dueDate: { type: "string" },
      },
      required: ["title", "description", "priority", "category", "dueDate"],
    },
  },
  required: ["output", "deliverableTitle", "milestoneMonth"],
};

function isSafePublicUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(10\.|192\.168\.|169\.254\.|127\.)/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchPageAuditExcerpt(rawUrl: string): Promise<string | null> {
  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) return null;
  try {
    const res = await fetch(safeUrl.toString(), {
      headers: { "User-Agent": "AI-CoFounder-Skill-Inspector/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)]
      .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
      .filter(Boolean)
      .slice(0, 3);
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 2200);
    return `URL: ${safeUrl.toString()}\nTitle: ${titleMatch?.[1]?.trim() || "None"}\nH1s: ${
      h1Matches.join(" | ") || "None"
    }\nBody Excerpt: ${text}`;
  } catch {
    return null;
  }
}

function buildHeuristicSkillOutput(
  skill: Skill,
  project: Partial<StartupProject>,
  pageExcerpt: string | null
): StructuredSkillOutput {
  const name = project.name || "Your Startup";
  const market = project.targetMarket || "target buyers";
  const tagline = project.tagline || "core workflow value";

  switch (skill.id) {
    case "seo-audit":
      return {
        output: `[SEO & Content Architecture Audit — ${name}]\n\n${
          pageExcerpt ? `Inspected Live URL Context:\n${pageExcerpt.slice(0, 280)}...\n\n` : ""
        }• H1 Value Clarity: Focus headline directly on "${tagline}" for ${market}.\n• Above-the-Fold Friction: Pair primary CTA with concrete social proof or 60-second demo preview.\n• Semantic Hierarchy: Ensure H2 sections mirror buyer objections (Cost, Setup Time, Security).`,
        deliverableTitle: `SEO & Landing Copy Audit for ${name}`,
        milestoneMonth: 1,
        suggestedTask: {
          title: `Rewrite hero H1 & CTA proof block for ${name} landing page`,
          description: `Align headline directly with ${market} pain point and shorten waitlist form.`,
          priority: "high",
          category: "marketing",
          dueDate: "This Week",
        },
      };

    case "article-writing":
      return {
        output: `# Why ${market} Are Replacing Manual Workarounds with ${name}\n\n1. **The Hidden Cost**: Teams lose hours every week stitching together spreadsheets and ad-hoc tools.\n2. **The Shift**: "${tagline}" compresses multi-step workflows into one verifiable loop.\n3. **Early Design Partner Lesson**: Real adoption starts when time-to-first-value drops under 60 seconds.`,
        deliverableTitle: `Thought-Leadership Draft for ${name}`,
        milestoneMonth: 1,
        suggestedTask: {
          title: `Publish founder teardown post to LinkedIn & niche communities`,
          description: `Use the ${name} thought-leadership draft to drive qualified discovery conversations.`,
          priority: "high",
          category: "marketing",
          dueDate: "This Sprint",
        },
      };

    case "research-serp":
      return {
        output: `[Competitive SERP & Wedge Recon — ${name}]\n\n• Target ICP: ${market}\n• Search Intent Cluster: Teams searching for workflow automation around "${tagline}" usually compare spreadsheets vs. heavy enterprise suites.\n• Pricing Anchor: Transparent $99–$299/mo self-serve pilot tier undercuts enterprise demo gates.`,
        deliverableTitle: `SERP & Competitor Wedge Brief for ${name}`,
        milestoneMonth: 1,
      };

    case "financial-yesterday": {
      const mrr = project.financials?.monthlyRevenue ?? 0;
      const burn = project.financials?.monthlyBurn ?? 0;
      return {
        output: `[Revenue & Financial Triage — ${name}]\n\n• Current MRR: $${mrr.toLocaleString()}/mo\n• Monthly Burn: $${burn.toLocaleString()}/mo\n• Action Checklist:\n  1. Verify Stripe checkout & pilot invoice flow before adding feature tiers.\n  2. Convert at least 2 free design partners to paid beta commitments ($99–$199/mo).`,
        deliverableTitle: `Revenue & Runway Triage Checklist (${name})`,
        milestoneMonth: 3,
      };
    }

    case "db-morning-triage":
      return {
        output: `[System & Funnel Telemetry Audit — ${name}]\n\n• Open Sprint Tasks: ${project.metrics?.tasksRemainingThisWeek ?? 0}\n• MVP Progress: ${project.metrics?.mvpProgress ?? 0}%\n• Priority Telemetry Checks:\n  1. Track onboarding step-2 drop-off.\n  2. Log median time-to-first-value (<60s target).\n  3. Verify zero silent errors on /api/chat and routine runs.`,
        deliverableTitle: `Activation Telemetry & Reliability Audit (${name})`,
        milestoneMonth: 2,
      };

    default:
      return {
        output: `[Funnel Conversion Inspector — ${name}]\n\n• Waitlist Count: ${project.metrics?.waitlistCount ?? 0}\n• Discovery Calls: ${project.metrics?.interviewsCompleted ?? 0}\n• Recommended Experiment: A/B test problem-led headline vs. outcome-led headline for ${market}.`,
        deliverableTitle: `Funnel Conversion Audit (${name})`,
        milestoneMonth: 1,
      };
  }
}

export async function POST(request: Request) {
  let body: SkillRunBody;
  try {
    body = (await request.json()) as SkillRunBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.skill || !body.skill.id) {
    return NextResponse.json({ error: "Skill definition is required." }, { status: 400 });
  }

  const skill = body.skill;
  const project = body.project ?? {};
  const pageExcerpt =
    typeof body.targetUrl === "string" && body.targetUrl.trim()
      ? await fetchPageAuditExcerpt(body.targetUrl)
      : null;

  const systemInstruction = buildStartupSystemInstruction({
    agentId:
      skill.category === "finance"
        ? "vanguard-strategy"
        : skill.category === "ops"
        ? "nexus-product"
        : skill.category === "writing" || skill.category === "growth"
        ? "pulse-growth"
        : "scout-validation",
    project,
    aiClone: body.aiClone,
    orgKnowledge: body.orgKnowledge,
    milestones: body.milestones,
    tasks: body.tasks,
  });

  const useSearch = skill.id === "research-serp" || skill.id === "seo-audit";
  const prompt = `Execute skill "${skill.displayName}" (${skill.id}).
Skill Instructions: ${skill.instructions}
Output Format Preference: ${skill.outputFormat}
${pageExcerpt ? `\nLive Page Inspection Data:\n${pageExcerpt}\n` : ""}

Return valid JSON matching the schema with:
- output: complete, detailed, concrete result ready to read/copy
- deliverableTitle: concise 1-line deliverable name
- milestoneMonth: 1, 2, or 3
- suggestedTask (optional): 1 concrete follow-up sprint task.`;

  const llmResult = await runLLMWithFallback({
    prompt,
    systemInstruction,
    preferredProvider: body.preferredProvider ?? "gemini",
    useSearch,
    jsonSchema: SKILL_RESPONSE_SCHEMA,
    maxOutputTokens: 1600,
  });

  if (llmResult) {
    try {
      const parsed = JSON.parse(llmResult.text) as StructuredSkillOutput;
      if (parsed && parsed.output && parsed.deliverableTitle) {
        return NextResponse.json({
          mode: llmResult.provider,
          model: llmResult.model,
          sources: llmResult.sources ?? [],
          result: parsed,
        });
      }
    } catch {
      // Fall through to heuristic fallback
    }
  }

  return NextResponse.json({
    mode: "local_heuristic",
    model: "heuristic-v1",
    sources: [],
    result: buildHeuristicSkillOutput(skill, project, pageExcerpt),
  });
}
