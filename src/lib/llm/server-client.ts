import { GoogleGenAI } from "@google/genai";

export type PreferredLLMProvider = "gemini" | "anthropic" | "openai" | "local_heuristic";

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  text: string;
}

export interface GroundedSource {
  title: string;
  url: string;
}

export interface LLMCallOptions {
  prompt: string;
  systemInstruction: string;
  preferredProvider?: PreferredLLMProvider;
  history?: ChatHistoryTurn[];
  previousInteractionId?: string;
  deepThinking?: boolean;
  useSearch?: boolean;
  jsonSchema?: Record<string, unknown>;
  maxOutputTokens?: number;
}

export interface LLMCallResult {
  text: string;
  provider: Exclude<PreferredLLMProvider, "local_heuristic">;
  model: string;
  interactionId?: string;
  thoughtSummary?: string;
  sources?: GroundedSource[];
}

export const GEMINI_FAST_MODEL = process.env.GEMINI_FAST_MODEL || "gemini-4-hydrogen";
export const GEMINI_DEEP_MODEL = process.env.GEMINI_DEEP_MODEL || "gemini-4-neon";
export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-20241022";

function getGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || undefined;
}

export function getConfiguredProviders(): {
  gemini: boolean;
  openai: boolean;
  anthropic: boolean;
} {
  return {
    gemini: Boolean(getGeminiApiKey()),
    openai: Boolean(process.env.OPENAI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
  };
}

function buildConversationPrompt(prompt: string, history?: ChatHistoryTurn[]): string {
  if (!history || history.length === 0) return prompt;
  const recent = history.slice(-8);
  const transcript = recent
    .map((turn) => `${turn.role === "user" ? "Founder" : "Co-Founder"}: ${turn.text}`)
    .join("\n\n");
  return `Recent conversation context:\n${transcript}\n\nLatest Founder message:\n${prompt}`;
}

function extractInteractionOutputs(interaction: {
  id?: string;
  steps?: Array<Record<string, unknown>>;
}): { text: string; thoughtSummary?: string; sources: GroundedSource[] } {
  const textParts: string[] = [];
  const thoughtParts: string[] = [];
  const sources: GroundedSource[] = [];
  const seenUrls = new Set<string>();

  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        }
      }
    } else if (step.type === "thought" && Array.isArray(step.summary)) {
      for (const block of step.summary as Array<Record<string, unknown>>) {
        if (block.type === "text" && typeof block.text === "string") {
          thoughtParts.push(block.text);
        }
      }
    } else if (step.type === "google_search_result" && Array.isArray(step.result)) {
      for (const item of step.result as Array<Record<string, unknown>>) {
        const url = typeof item.url === "string" ? item.url : "";
        const title = typeof item.title === "string" ? item.title : url;
        if (url && !seenUrls.has(url)) {
          seenUrls.add(url);
          sources.push({ title, url });
        }
      }
    }
  }

  return {
    text: textParts.join("\n").trim(),
    thoughtSummary: thoughtParts.length > 0 ? thoughtParts.join("\n").trim() : undefined,
    sources,
  };
}

export async function callGeminiInteraction(options: LLMCallOptions): Promise<LLMCallResult | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const model = options.deepThinking ? GEMINI_DEEP_MODEL : GEMINI_FAST_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  // When previousInteractionId is provided, Gemini server keeps conversation state;
  // otherwise fold recent turns into input for stateless fallback continuity.
  const effectiveInput = options.previousInteractionId
    ? options.prompt
    : buildConversationPrompt(options.prompt, options.history);

  try {
    const interaction = await ai.interactions.create({
      model,
      input: effectiveInput,
      system_instruction: options.systemInstruction,
      previous_interaction_id: options.previousInteractionId,
      store: true,
      tools: options.useSearch ? [{ type: "google_search" }] : undefined,
      response_format: options.jsonSchema
        ? {
            type: "text",
            mime_type: "application/json",
            schema: options.jsonSchema,
          }
        : undefined,
      generation_config: {
        max_output_tokens: options.maxOutputTokens ?? 1400,
        thinking_level: options.deepThinking ? "high" : "low",
        thinking_summaries: "auto",
      },
    });

    const extracted = extractInteractionOutputs(
      interaction as unknown as { id?: string; steps?: Array<Record<string, unknown>> }
    );
    if (!extracted.text) return null;

    return {
      text: extracted.text,
      provider: "gemini",
      model,
      interactionId: interaction.id,
      thoughtSummary: extracted.thoughtSummary,
      sources: extracted.sources.length > 0 ? extracted.sources : undefined,
    };
  } catch {
    return null;
  }
}

export async function streamGeminiInteraction(
  options: LLMCallOptions,
  callbacks: {
    onThought?: (delta: string) => void;
    onText?: (delta: string) => void;
    onSources?: (sources: GroundedSource[]) => void;
    onDone?: (meta: { interactionId?: string; model: string }) => void;
  }
): Promise<boolean> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return false;

  const model = options.deepThinking ? GEMINI_DEEP_MODEL : GEMINI_FAST_MODEL;
  const ai = new GoogleGenAI({ apiKey });
  const effectiveInput = options.previousInteractionId
    ? options.prompt
    : buildConversationPrompt(options.prompt, options.history);

  try {
    const stream = await ai.interactions.create({
      model,
      input: effectiveInput,
      system_instruction: options.systemInstruction,
      previous_interaction_id: options.previousInteractionId,
      store: true,
      stream: true,
      tools: options.useSearch ? [{ type: "google_search" }] : undefined,
      generation_config: {
        max_output_tokens: options.maxOutputTokens ?? 1400,
        thinking_level: options.deepThinking ? "high" : "low",
        thinking_summaries: "auto",
      },
    });

    let interactionId: string | undefined;
    let emittedText = false;
    const seenUrls = new Set<string>();
    const sources: GroundedSource[] = [];

    for await (const event of stream) {
      if (event.event_type === "interaction.created" && event.interaction?.id) {
        interactionId = event.interaction.id;
      } else if (event.event_type === "step.delta") {
        const delta = event.delta as Record<string, unknown> | undefined;
        if (!delta) continue;
        if (delta.type === "text" && typeof delta.text === "string") {
          emittedText = true;
          callbacks.onText?.(delta.text);
        } else if (delta.type === "thought_summary" && delta.content && typeof delta.content === "object") {
          const content = delta.content as Record<string, unknown>;
          if (typeof content.text === "string") {
            callbacks.onThought?.(content.text);
          }
        } else if (delta.type === "google_search_result" && Array.isArray(delta.result)) {
          for (const item of delta.result as Array<Record<string, unknown>>) {
            const url = typeof item.url === "string" ? item.url : "";
            const title = typeof item.title === "string" ? item.title : url;
            if (url && !seenUrls.has(url)) {
              seenUrls.add(url);
              sources.push({ title, url });
            }
          }
          if (sources.length > 0) {
            callbacks.onSources?.(sources);
          }
        }
      } else if (event.event_type === "interaction.completed" && event.interaction?.id) {
        interactionId = event.interaction.id;
      }
    }

    if (emittedText) {
      callbacks.onDone?.({ interactionId, model });
    }
    return emittedText;
  } catch {
    return false;
  }
}

async function callOpenAI(options: LLMCallOptions): Promise<LLMCallResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: options.systemInstruction },
  ];
  for (const turn of (options.history ?? []).slice(-8)) {
    messages.push({ role: turn.role, content: turn.text });
  }
  messages.push({ role: "user", content: options.prompt });

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages,
        max_tokens: options.maxOutputTokens ?? 1200,
        temperature: 0.7,
        ...(options.jsonSchema ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text || typeof text !== "string") return null;
    return { text, provider: "openai", model: OPENAI_MODEL };
  } catch {
    return null;
  }
}

async function callAnthropic(options: LLMCallOptions): Promise<LLMCallResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const turn of (options.history ?? []).slice(-8)) {
    messages.push({ role: turn.role, content: turn.text });
  }
  messages.push({ role: "user", content: options.prompt });

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        system: options.systemInstruction,
        messages,
        max_tokens: options.maxOutputTokens ?? 1200,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.content?.[0]?.text;
    if (!text || typeof text !== "string") return null;
    return { text, provider: "anthropic", model: ANTHROPIC_MODEL };
  } catch {
    return null;
  }
}

export async function runLLMWithFallback(options: LLMCallOptions): Promise<LLMCallResult | null> {
  const preferred = options.preferredProvider ?? "gemini";
  if (preferred === "local_heuristic") {
    return null;
  }

  const order: Array<"gemini" | "openai" | "anthropic"> =
    preferred === "openai"
      ? ["openai", "gemini", "anthropic"]
      : preferred === "anthropic"
      ? ["anthropic", "gemini", "openai"]
      : ["gemini", "openai", "anthropic"];

  for (const provider of order) {
    const result =
      provider === "gemini"
        ? await callGeminiInteraction(options)
        : provider === "openai"
        ? await callOpenAI(options)
        : await callAnthropic(options);
    if (result) return result;
  }

  return null;
}
