import { NextResponse } from "next/server";

type LlmProvider = "gemini" | "openai" | "anthropic";
type PreferredProvider = LlmProvider | "local_heuristic" | "auto";

interface HistoryTurn {
  sender: "ai" | "user";
  text: string;
}

interface OrgKnowledgePayload {
  companyIdentity?: unknown;
  targetAudience?: unknown;
  targetICP?: unknown;
  valueProposition?: unknown;
  pricingTiers?: unknown;
  brandVoice?: unknown;
}

interface ChatRequest {
  message?: unknown;
  agentId?: unknown;
  agentName?: unknown;
  agentRole?: unknown;
  projectName?: unknown;
  targetMarket?: unknown;
  stage?: unknown;
  systemPrompt?: unknown;
  aiCloneRules?: unknown;
  orgKnowledge?: unknown;
  preferredProvider?: unknown;
  history?: unknown;
}

interface NormalizedTurn {
  role: "user" | "assistant";
  text: string;
}

const DEFAULT_PROVIDER_ORDER: LlmProvider[] = ["gemini", "openai", "anthropic"];

function getAgentPersona(agentId: string): { name: string; role: string; focus: string } {
  switch (agentId) {
    case "scout-validation":
      return {
        name: "Scout",
        role: "Customer Discovery & Mom Test Lead",
        focus: "Extracting unbiased behavioral evidence, testing willingness-to-pay, and preventing building without validation.",
      };
    case "pulse-growth":
      return {
        name: "Pulse",
        role: "Head of Growth & Outbound",
        focus: "High-converting zero-pitch outbound angles, distribution channels, cold outreach, and organic waitlist growth.",
      };
    case "nexus-product":
      return {
        name: "Nexus",
        role: "Technical Architect & Ruthless Scope Cutter",
        focus: "Stripping non-essential features, isolating the single core atomic loop, and compressing time-to-first-value to <60s.",
      };
    default:
      return {
        name: "Alex Vanguard",
        role: "Chief of Staff & Strategy Co-Founder",
        focus: "90-day milestone execution, clearing operational bottlenecks, and prioritizing daily sprint velocity.",
      };
  }
}

function formatAiCloneRules(raw: unknown): string {
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim();
  }
  if (Array.isArray(raw)) {
    const items = raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    return items.length > 0 ? items.map((i) => `- ${i.trim()}`).join("\n") : "";
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const parts: string[] = [];
    if (typeof obj.communicationTone === "string" && obj.communicationTone.trim()) {
      parts.push(`Communication Tone: ${obj.communicationTone.trim()}`);
    }
    if (Array.isArray(obj.decisionPrinciples) && obj.decisionPrinciples.length > 0) {
      parts.push(
        `Decision Principles:\n${obj.decisionPrinciples
          .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          .map((x) => `- ${x.trim()}`)
          .join("\n")}`
      );
    }
    if (Array.isArray(obj.vetoRules) && obj.vetoRules.length > 0) {
      parts.push(
        `Veto Rules:\n${obj.vetoRules
          .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          .map((x) => `- ${x.trim()}`)
          .join("\n")}`
      );
    }
    return parts.join("\n");
  }
  return "";
}

function formatOrgKnowledge(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const org = raw as OrgKnowledgePayload;
  const lines: string[] = [];

  if (typeof org.companyIdentity === "string" && org.companyIdentity.trim()) {
    lines.push(`Company Identity: ${org.companyIdentity.trim()}`);
  }
  const audience =
    typeof org.targetAudience === "string" && org.targetAudience.trim()
      ? org.targetAudience.trim()
      : typeof org.targetICP === "string" && org.targetICP.trim()
      ? org.targetICP.trim()
      : "";
  if (audience) {
    lines.push(`Target ICP/Audience: ${audience}`);
  }
  if (typeof org.valueProposition === "string" && org.valueProposition.trim()) {
    lines.push(`Value Proposition: ${org.valueProposition.trim()}`);
  }
  if (typeof org.brandVoice === "string" && org.brandVoice.trim()) {
    lines.push(`Brand Voice: ${org.brandVoice.trim()}`);
  }
  if (Array.isArray(org.pricingTiers) && org.pricingTiers.length > 0) {
    const tiers = org.pricingTiers
      .filter((t): t is { name?: unknown; price?: unknown } => Boolean(t && typeof t === "object"))
      .map((t) => `${String(t.name ?? "Tier")} (${String(t.price ?? "TBD")})`)
      .join(", ");
    if (tiers) lines.push(`Pricing Tiers: ${tiers}`);
  }

  return lines.join("\n");
}

function normalizeHistory(rawHistory: unknown, currentMessage: string): NormalizedTurn[] {
  const turns: NormalizedTurn[] = [];

  if (Array.isArray(rawHistory)) {
    const recent = rawHistory.slice(-10) as HistoryTurn[];
    for (const item of recent) {
      if (!item || typeof item !== "object") continue;
      if ((item.sender !== "user" && item.sender !== "ai") || typeof item.text !== "string") continue;
      const text = item.text.trim();
      if (!text) continue;
      const role: "user" | "assistant" = item.sender === "user" ? "user" : "assistant";
      // Skip leading assistant turns so providers like Anthropic/Gemini always start with a user turn
      if (turns.length === 0 && role === "assistant") continue;
      const prev = turns[turns.length - 1];
      if (prev && prev.role === role) {
        prev.text = `${prev.text}\n\n${text}`;
      } else {
        turns.push({ role, text });
      }
    }
  }

  const last = turns[turns.length - 1];
  if (last && last.role === "user") {
    if (last.text !== currentMessage) {
      last.text = `${last.text}\n\n${currentMessage}`;
    }
  } else {
    turns.push({ role: "user", text: currentMessage });
  }

  return turns;
}

async function callGemini(
  apiKey: string,
  turns: NormalizedTurn[],
  systemInstruction: string
): Promise<string | null> {
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: turns.map((t) => ({
            role: t.role === "assistant" ? "model" : "user",
            parts: [{ text: t.text }],
          })),
          generationConfig: { maxOutputTokens: 800, temperature: 0.7 },
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } catch {
    return null;
  }
}

async function callOpenAI(
  apiKey: string,
  turns: NormalizedTurn[],
  systemInstruction: string
): Promise<string | null> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemInstruction },
          ...turns.map((t) => ({ role: t.role, content: t.text })),
        ],
        max_tokens: 800,
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content || null;
  } catch {
    return null;
  }
}

async function callAnthropic(
  apiKey: string,
  turns: NormalizedTurn[],
  systemInstruction: string
): Promise<string | null> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-haiku-20241022",
        system: systemInstruction,
        messages: turns.map((t) => ({ role: t.role, content: t.text })),
        max_tokens: 800,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.content?.[0]?.text || null;
  } catch {
    return null;
  }
}

function getProviderOrder(preferred: PreferredProvider): LlmProvider[] {
  if (preferred === "gemini" || preferred === "openai" || preferred === "anthropic") {
    return [preferred, ...DEFAULT_PROVIDER_ORDER.filter((p) => p !== preferred)];
  }
  return DEFAULT_PROVIDER_ORDER;
}

function buildHeuristicReply(
  agentId: string,
  agentName: string,
  userQuery: string,
  projectName: string,
  targetMarket: string,
  stage: string
): string {
  if (agentId === "scout-validation" || agentName === "Scout") {
    return `[Scout • Customer Discovery Analysis]\n\nRegarding "${userQuery}" for ${projectName}:\n\n1. **The Mom Test Filter**: Do not ask ${targetMarket} if they want this feature. Ask: *"When was the last time this exact bottleneck cost you money or engineering hours?"*\n2. **Willingness-to-Pay Benchmark**: If they haven't tried to patch this with an ugly workaround (spreadsheets, Zapier, manual agency) in the last 60 days, they will not pay for software.\n3. **Immediate Action**: Book 3 discovery calls this week. Offer zero slides; spend 80% of the call asking about their existing workflow.`;
  }
  if (agentId === "pulse-growth" || agentName === "Pulse") {
    return `[Pulse • Outbound & Growth Hook]\n\nFor ${projectName} targeting ${targetMarket}:\n\nHere is the highest-converting angle for "${userQuery}":\n\n• **Subject**: Quick question on how your team manages ${targetMarket.split(" ")[0] || "workflows"}\n• **Copy**: "Hey {Name} — saw you lead operations at {Company}. We're assembling a benchmark on how teams handle this pain point. Not pitching anything—just doing 15-minute perspective calls with 5 leaders this week. Open to a brief chat?"\n\nThis simple zero-pitch angle converts cold leads at 28–34% without triggering sales resistance.`;
  }
  if (agentId === "nexus-product" || agentName === "Nexus") {
    return `[Nexus • Technical Architecture & Scope Cut]\n\nAnalyzing technical execution for "${userQuery}":\n\n1. **The MVP Scope Cut**: Remove any team permission logic, custom notification toggles, or secondary dashboards. You only need the single atomic input-to-output loop.\n2. **Time-to-Value Target**: A new user from ${targetMarket} must experience the core 'aha' moment within 60 seconds of signing up.\n3. **Rule**: Every line of code written before customer payment is liability. Build strictly what validates willingness-to-pay.`;
  }
  return `[${agentName} • Strategic Sprint Triage]\n\nReviewing strategic priority for "${userQuery}" in ${projectName} (${stage} stage):\n\n• **Current Sprint Objective**: Validate the core value proposition with real paying design partners.\n• **Immediate Priority**: Finish active sprint deliverables before branching into new feature ideas.\n• **Next Move**: Convert your latest discovery insights into one concrete deliverable in your 90-day roadmap today.`;
}

export async function POST(request: Request) {
  let body: ChatRequest;

  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body.message !== "string" || body.message.trim().length === 0) {
    return NextResponse.json({ error: "A non-empty message is required." }, { status: 400 });
  }

  const userQuery = body.message.trim();
  const agentId = typeof body.agentId === "string" && body.agentId.trim() ? body.agentId.trim() : "vanguard-strategy";
  const defaultPersona = getAgentPersona(agentId);
  const agentName =
    typeof body.agentName === "string" && body.agentName.trim() ? body.agentName.trim() : defaultPersona.name;
  const agentRole =
    typeof body.agentRole === "string" && body.agentRole.trim() ? body.agentRole.trim() : defaultPersona.role;

  const projectName = typeof body.projectName === "string" && body.projectName.trim() ? body.projectName.trim() : "your startup";
  const targetMarket = typeof body.targetMarket === "string" && body.targetMarket.trim() ? body.targetMarket.trim() : "early adopters";
  const stage = typeof body.stage === "string" && body.stage.trim() ? body.stage.trim() : "validation";

  const customSystemPrompt =
    typeof body.systemPrompt === "string" && body.systemPrompt.trim() ? body.systemPrompt.trim() : "";
  const aiCloneRulesText = formatAiCloneRules(body.aiCloneRules);
  const orgKnowledgeText = formatOrgKnowledge(body.orgKnowledge);

  const systemParts = [
    `You are ${agentName}, ${agentRole} for ${projectName}.`,
    customSystemPrompt ? `Persona Directive: ${customSystemPrompt}` : `Focus: ${defaultPersona.focus}`,
    `Target Market: ${targetMarket} (Stage: ${stage}).`,
    orgKnowledgeText ? `Organization Context:\n${orgKnowledgeText}` : "",
    aiCloneRulesText ? `Founder Decision & Veto Rules:\n${aiCloneRulesText}` : "",
    `Style Guidelines:\n- Direct, concise, zero corporate jargon, actionable.\n- Prioritize real user validation, willingness-to-pay, and ruthless scope cut.\n- Never give generic advice; tailor strictly to ${projectName}.`,
  ].filter(Boolean);

  const systemInstruction = systemParts.join("\n\n");
  const turns = normalizeHistory(body.history, userQuery);

  const rawPreferred = typeof body.preferredProvider === "string" ? body.preferredProvider : "auto";
  const preferredProvider: PreferredProvider =
    rawPreferred === "gemini" ||
    rawPreferred === "openai" ||
    rawPreferred === "anthropic" ||
    rawPreferred === "local_heuristic"
      ? rawPreferred
      : "auto";

  let llmResponse: string | null = null;
  let mode: "live_llm" | "local_heuristic" = "local_heuristic";
  let providerUsed: LlmProvider | "local_heuristic" = "local_heuristic";

  if (preferredProvider !== "local_heuristic") {
    const order = getProviderOrder(preferredProvider);
    for (const candidate of order) {
      if (candidate === "gemini" && process.env.GEMINI_API_KEY) {
        llmResponse = await callGemini(process.env.GEMINI_API_KEY, turns, systemInstruction);
      } else if (candidate === "openai" && process.env.OPENAI_API_KEY) {
        llmResponse = await callOpenAI(process.env.OPENAI_API_KEY, turns, systemInstruction);
      } else if (candidate === "anthropic" && process.env.ANTHROPIC_API_KEY) {
        llmResponse = await callAnthropic(process.env.ANTHROPIC_API_KEY, turns, systemInstruction);
      }

      if (llmResponse) {
        mode = "live_llm";
        providerUsed = candidate;
        break;
      }
    }
  }

  if (!llmResponse) {
    llmResponse = buildHeuristicReply(agentId, agentName, userQuery, projectName, targetMarket, stage);
    mode = "local_heuristic";
    providerUsed = "local_heuristic";
  }

  return NextResponse.json({
    mode,
    provider: providerUsed,
    agent: {
      id: agentId,
      name: agentName,
      role: agentRole,
    },
    message: llmResponse,
  });
}
