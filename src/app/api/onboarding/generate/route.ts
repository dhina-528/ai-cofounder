import { NextResponse } from "next/server";
import { PreferredLLMProvider, runLLMWithFallback } from "@/lib/llm/server-client";
import { generateRoadmapFromOnboarding } from "@/lib/planner";
import type { Milestone } from "@/types/milestone";
import type { OnboardingFormValues } from "@/types/startup";
import type { Task } from "@/types/task";

interface OnboardingGenerateBody {
  values?: OnboardingFormValues;
  websiteUrl?: unknown;
  preferredProvider?: PreferredLLMProvider;
}

const ROADMAP_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    milestones: {
      type: "array",
      items: {
        type: "object",
        properties: {
          month: { type: "integer", enum: [1, 2, 3] },
          monthName: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          metricTarget: { type: "string" },
          keyDeliverables: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["month", "monthName", "title", "description", "metricTarget", "keyDeliverables"],
      },
    },
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          milestoneMonth: { type: "integer", enum: [1, 2, 3] },
          title: { type: "string" },
          description: { type: "string" },
          priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
          category: {
            type: "string",
            enum: ["product", "validation", "marketing", "tech", "fundraising"],
          },
          dueDate: { type: "string" },
          estimatedHours: { type: "number" },
          aiCoFounderTip: { type: "string" },
        },
        required: [
          "milestoneMonth",
          "title",
          "description",
          "priority",
          "category",
          "dueDate",
          "estimatedHours",
          "aiCoFounderTip",
        ],
      },
    },
  },
  required: ["milestones", "tasks"],
};

function isSafePublicHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return false;
  }
  if (/^(10\.|192\.168\.|169\.254\.|127\.)/.test(lower)) return false;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return false;
  return true;
}

async function fetchWebsiteSnippet(rawUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!isSafePublicHostname(parsed.hostname)) return null;
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AI-CoFounder-Context-Reader/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return cleaned.slice(0, 3000) || null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  let body: OnboardingGenerateBody;
  try {
    body = (await request.json()) as OnboardingGenerateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.values || !body.values.name) {
    return NextResponse.json({ error: "Onboarding form values are required." }, { status: 400 });
  }

  const values = body.values;
  const websiteSnippet =
    typeof body.websiteUrl === "string" && body.websiteUrl.trim()
      ? await fetchWebsiteSnippet(body.websiteUrl)
      : null;

  const prompt = `Synthesize a customized 90-day startup execution plan (3 milestones for Months 1-3 and 5 starter tasks).

Startup Details:
- Name: ${values.name}
- Tagline: ${values.tagline}
- Description: ${values.description}
- Target Audience: ${values.targetAudience}
- Monetization: ${values.monetization}
- Current Stage: ${values.currentStage}
- 90-Day Primary Goal: ${values.primaryGoal90Days}
- Biggest Challenge: ${values.biggestChallenge}
${websiteSnippet ? `\nExisting Website Context Snippet:\n${websiteSnippet}\n` : ""}

Return JSON with exactly 3 milestones (month 1, 2, 3) and 5 concrete tasks tailored specifically to this startup.`;

  const llmResult = await runLLMWithFallback({
    prompt,
    systemInstruction:
      "You are Alex Vanguard, Chief of Staff for early-stage startups. Generate hyper-specific, customer-validation-first 90-day milestones and tasks as valid JSON.",
    preferredProvider: body.preferredProvider ?? "gemini",
    deepThinking: true,
    jsonSchema: ROADMAP_SCHEMA,
    maxOutputTokens: 1800,
  });

  if (llmResult) {
    try {
      const parsed = JSON.parse(llmResult.text) as {
        milestones?: Array<{
          month: number;
          monthName: string;
          title: string;
          description: string;
          metricTarget: string;
          keyDeliverables: string[];
        }>;
        tasks?: Array<{
          milestoneMonth: number;
          title: string;
          description: string;
          priority: Task["priority"];
          category: Task["category"];
          dueDate: string;
          estimatedHours: number;
          aiCoFounderTip: string;
        }>;
      };

      if (Array.isArray(parsed.milestones) && parsed.milestones.length >= 3) {
        const milestones: Milestone[] = parsed.milestones.slice(0, 3).map((m, idx) => {
          const month = m.month || idx + 1;
          return {
            id: `m-${month}`,
            month,
            monthName: m.monthName,
            title: m.title,
            description: m.description,
            targetDate: new Date(Date.now() + month * 30 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split("T")[0],
            status: month === 1 ? "in_progress" : "planned",
            progressPercent: month === 1 ? 15 : 0,
            metricTarget: m.metricTarget,
            keyDeliverables: Array.isArray(m.keyDeliverables) ? m.keyDeliverables : [],
          };
        });

        const tasks: Task[] = (parsed.tasks ?? []).slice(0, 6).map((t, idx) => ({
          id: `t-${Date.now()}-${idx + 1}`,
          milestoneId: `m-${t.milestoneMonth || 1}`,
          title: t.title,
          description: t.description,
          status: idx === 0 ? "in_progress" : "todo",
          priority: t.priority,
          category: t.category,
          dueDate: t.dueDate,
          estimatedHours: t.estimatedHours,
          aiCoFounderTip: t.aiCoFounderTip,
        }));

        return NextResponse.json({
          mode: llmResult.provider,
          model: llmResult.model,
          websiteIngested: Boolean(websiteSnippet),
          milestones,
          tasks,
        });
      }
    } catch {
      // Fall through to deterministic template generator below
    }
  }

  return NextResponse.json({
    mode: "local_heuristic",
    model: "heuristic-v1",
    websiteIngested: Boolean(websiteSnippet),
    milestones: generateRoadmapFromOnboarding(values),
    tasks: [],
  });
}
