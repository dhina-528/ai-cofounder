import { NextResponse } from "next/server";
import {
  buildStartupSystemInstruction,
  getAgentPersona,
} from "@/lib/llm/startup-context-prompt";
import {
  ChatHistoryTurn,
  PreferredLLMProvider,
  runLLMWithFallback,
  streamGeminiInteraction,
} from "@/lib/llm/server-client";
import type { AICloneProfile, OrgKnowledgeBase } from "@/types/knowledge";
import type { Milestone } from "@/types/milestone";
import type { StartupProject } from "@/types/startup";
import type { Task } from "@/types/task";

interface ChatRequestBody {
  message?: unknown;
  agentId?: unknown;
  agentDisplayName?: unknown;
  agentRole?: unknown;
  systemPrompt?: unknown;
  project?: Partial<StartupProject> | null;
  projectName?: unknown;
  targetMarket?: unknown;
  stage?: unknown;
  aiClone?: Partial<AICloneProfile> | null;
  orgKnowledge?: Partial<OrgKnowledgeBase> | null;
  milestones?: Milestone[];
  tasks?: Task[];
  history?: ChatHistoryTurn[];
  previousInteractionId?: unknown;
  preferredProvider?: unknown;
  useSearch?: unknown;
  stream?: unknown;
  council?: unknown;
}

function buildHeuristicReply(
  agentName: string,
  userQuery: string,
  projectName: string,
  targetMarket: string,
  stage: string
): string {
  if (agentName === "Scout") {
    return `[Scout • Customer Discovery Analysis]\n\nRegarding "${userQuery}" for ${projectName}:\n\n1. **The Mom Test Filter**: Do not ask ${targetMarket} if they want this feature. Ask: *"When was the last time this exact bottleneck cost you money or engineering hours?"*\n2. **Willingness-to-Pay Benchmark**: If they haven't tried to patch this with an ugly workaround (spreadsheets, Zapier, manual agency) in the last 60 days, they will not pay for software.\n3. **Immediate Action**: Book 3 discovery calls this week. Offer zero slides; spend 80% of the call asking about their existing workflow.`;
  }
  if (agentName === "Pulse") {
    const marketHead = targetMarket.split(" ")[0] || "workflows";
    return `[Pulse • Outbound & Growth Hook]\n\nFor ${projectName} targeting ${targetMarket}:\n\nHere is a high-converting zero-pitch angle for "${userQuery}":\n\n• **Subject**: Quick question on how your team manages ${marketHead}\n• **Copy**: "Hey {Name} — saw you lead operations at {Company}. We're assembling a benchmark on how teams handle this pain point. Not pitching anything—just doing 15-minute perspective calls with 5 leaders this week. Open to a brief chat?"\n\nZero-pitch research framing avoids immediate sales resistance.`;
  }
  if (agentName === "Nexus") {
    return `[Nexus • Technical Architecture & Scope Cut]\n\nAnalyzing technical execution for "${userQuery}":\n\n1. **The MVP Scope Cut**: Remove team permission logic, custom notification toggles, and secondary dashboards. Ship only the single atomic input-to-output loop.\n2. **Time-to-Value Target**: A new user from ${targetMarket} should reach the core 'aha' moment within 60 seconds of signing up.\n3. **Rule**: Every line of code written before customer payment is liability. Build strictly what validates willingness-to-pay.`;
  }
  return `[Alex Vanguard • Strategic Sprint Triage]\n\nReviewing strategic priority for "${userQuery}" in ${projectName} (${stage} stage):\n\n• **Current Sprint Objective**: Validate the core value proposition with real paying design partners.\n• **Immediate Priority**: Finish active sprint deliverables before branching into new feature ideas.\n• **Next Move**: Convert your latest discovery insights into one concrete deliverable in your 90-day roadmap today.`;
}

function parseProvider(value: unknown): PreferredLLMProvider {
  if (value === "gemini" || value === "anthropic" || value === "openai" || value === "local_heuristic") {
    return value;
  }
  return "gemini";
}

export async function POST(request: Request) {
  let body: ChatRequestBody;

  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body.message !== "string" || body.message.trim().length === 0) {
    return NextResponse.json({ error: "A non-empty message is required." }, { status: 400 });
  }

  const userQuery = body.message.trim();
  const agentId = typeof body.agentId === "string" ? body.agentId : "vanguard-strategy";
  const agentDisplayName = typeof body.agentDisplayName === "string" ? body.agentDisplayName : undefined;
  const agentRole = typeof body.agentRole === "string" ? body.agentRole : undefined;
  const agentSystemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt : undefined;

  const persona = getAgentPersona(agentId, agentDisplayName, agentRole, agentSystemPrompt);
  const projectName =
    body.project?.name?.trim() ||
    (typeof body.projectName === "string" && body.projectName.trim()) ||
    "your startup";
  const targetMarket =
    body.project?.targetMarket?.trim() ||
    (typeof body.targetMarket === "string" && body.targetMarket.trim()) ||
    "early adopters";
  const stage =
    body.project?.stage ||
    (typeof body.stage === "string" && body.stage.trim()) ||
    "validation";

  const systemInstruction = buildStartupSystemInstruction({
    agentId,
    agentDisplayName,
    agentRole,
    agentSystemPrompt,
    project: body.project,
    projectName,
    targetMarket,
    stage,
    aiClone: body.aiClone,
    orgKnowledge: body.orgKnowledge,
    milestones: Array.isArray(body.milestones) ? body.milestones : undefined,
    tasks: Array.isArray(body.tasks) ? body.tasks : undefined,
  });

  const history: ChatHistoryTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (item): item is ChatHistoryTurn =>
            Boolean(item) &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.text === "string" &&
            item.text.trim().length > 0
        )
        .slice(-10)
    : [];

  const preferredProvider = parseProvider(body.preferredProvider);
  const previousInteractionId =
    typeof body.previousInteractionId === "string" && body.previousInteractionId.trim()
      ? body.previousInteractionId.trim()
      : undefined;
  const useSearch = Boolean(body.useSearch);
  const wantsStream = Boolean(body.stream);
  const isCouncil = Boolean(body.council);

  if (isCouncil) {
    const councilMemberIds = ["vanguard-strategy", "scout-validation", "nexus-product"] as const;
    const councilReplies = await Promise.all(
      councilMemberIds.map(async (memberId) => {
        const memberPersona = getAgentPersona(memberId);
        const memberSystem = buildStartupSystemInstruction({
          agentId: memberId,
          project: body.project,
          projectName,
          targetMarket,
          stage,
          aiClone: body.aiClone,
          orgKnowledge: body.orgKnowledge,
          milestones: Array.isArray(body.milestones) ? body.milestones : undefined,
          tasks: Array.isArray(body.tasks) ? body.tasks : undefined,
        });
        const res = await runLLMWithFallback({
          prompt: `Provide your sharp 3-4 bullet point perspective on: "${userQuery}"`,
          systemInstruction: memberSystem,
          preferredProvider,
          history,
          deepThinking: memberPersona.defaultDeepThinking,
          useSearch: useSearch || memberId === "scout-validation",
          maxOutputTokens: 600,
        });
        return {
          persona: memberPersona,
          res,
          text:
            res?.text ||
            buildHeuristicReply(memberPersona.name, userQuery, projectName, targetMarket, stage),
        };
      })
    );

    const mergedSources = councilReplies.flatMap((r) => r.res?.sources ?? []);
    const uniqueSources = Array.from(
      new Map(mergedSources.map((s) => [s.url, s])).values()
    );
    const councilText = councilReplies
      .map((r) => `### ${r.persona.name} (${r.persona.role})\n${r.text}`)
      .join("\n\n---\n\n");

    const liveResult = councilReplies.find((r) => r.res)?.res;
    return NextResponse.json({
      mode: liveResult?.provider ?? "local_heuristic",
      model: liveResult ? `${liveResult.model} (Council x3)` : "heuristic-council-v1",
      agent: "Executive Council",
      sources: uniqueSources,
      message: councilText,
    });
  }

  const llmOptions = {
    prompt: userQuery,
    systemInstruction,
    preferredProvider,
    history,
    previousInteractionId,
    deepThinking: persona.defaultDeepThinking,
    useSearch,
    maxOutputTokens: 1400,
  };

  if (wantsStream && preferredProvider === "gemini") {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream({
      async start(controller) {
        const sendEvent = (eventName: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        const streamed = await streamGeminiInteraction(llmOptions, {
          onThought: (delta) => sendEvent("thought", { delta }),
          onText: (delta) => sendEvent("delta", { delta }),
          onSources: (sources) => sendEvent("sources", { sources }),
          onDone: (meta) =>
            sendEvent("done", {
              mode: "gemini",
              model: meta.model,
              agent: persona.name,
              interactionId: meta.interactionId,
            }),
        });

        if (!streamed) {
          const fallbackResult = await runLLMWithFallback(llmOptions);
          if (fallbackResult) {
            sendEvent("delta", { delta: fallbackResult.text });
            if (fallbackResult.sources) {
              sendEvent("sources", { sources: fallbackResult.sources });
            }
            sendEvent("done", {
              mode: fallbackResult.provider,
              model: fallbackResult.model,
              agent: persona.name,
              interactionId: fallbackResult.interactionId,
            });
          } else {
            const heuristicText = buildHeuristicReply(
              persona.name,
              userQuery,
              projectName,
              targetMarket,
              stage
            );
            sendEvent("delta", { delta: heuristicText });
            sendEvent("done", {
              mode: "local_heuristic",
              model: "heuristic-v1",
              agent: persona.name,
            });
          }
        }

        controller.close();
      },
    });

    return new Response(sseStream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  const llmResult = await runLLMWithFallback(llmOptions);
  if (llmResult) {
    return NextResponse.json({
      mode: llmResult.provider,
      model: llmResult.model,
      agent: persona.name,
      interactionId: llmResult.interactionId,
      thoughtSummary: llmResult.thoughtSummary,
      sources: llmResult.sources ?? [],
      message: llmResult.text,
    });
  }

  return NextResponse.json({
    mode: "local_heuristic",
    model: "heuristic-v1",
    agent: persona.name,
    sources: [],
    message: buildHeuristicReply(persona.name, userQuery, projectName, targetMarket, stage),
  });
}
