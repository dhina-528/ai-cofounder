import { NextResponse } from "next/server";
import {
  ANTHROPIC_MODEL,
  GEMINI_DEEP_MODEL,
  GEMINI_FAST_MODEL,
  OPENAI_MODEL,
  getConfiguredProviders,
} from "@/lib/llm/server-client";

export async function GET() {
  const providers = getConfiguredProviders();
  const hasLiveLlm = providers.gemini || providers.openai || providers.anthropic;

  return NextResponse.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      service: "AI Co-Founder API Engine",
      version: "2.0.0",
      framework: "Next.js 16.5.1",
      environment: process.env.NODE_ENV || "development",
      features: {
        roadmapGenerator: "active",
        taskScheduler: "active",
        aiRoutines: hasLiveLlm ? "live_llm" : "heuristic_fallback",
        streamingChat: providers.gemini ? "interactions_sse" : "standard",
        searchGrounding: providers.gemini ? "google_search" : "unavailable",
        llmBackend: hasLiveLlm ? "configured" : "local_heuristic",
      },
      providers,
      models: {
        geminiFast: GEMINI_FAST_MODEL,
        geminiDeep: GEMINI_DEEP_MODEL,
        openai: OPENAI_MODEL,
        anthropic: ANTHROPIC_MODEL,
      },
    },
    { status: 200 }
  );
}
