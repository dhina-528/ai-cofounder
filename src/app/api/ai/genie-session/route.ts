import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  extractByokKeysFromRequest,
  resolveWorkspaceByokKeys,
  sanitizeApiKey,
} from "@/lib/ai/byok";
import { getSessionUser, requireWorkspaceAccess } from "@/lib/auth-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const GENIE_MODEL = "models/genie-4";
const GENIE_API_VERSION = "v1beta";
const GENIE_MAX_DURATION_SECONDS = 120;

const postBodySchema = z
  .object({
    workspaceId: z.string().trim().min(1).max(120).optional(),
  })
  .optional();

const deleteBodySchema = z.object({
  interactionId: z
    .string()
    .trim()
    .min(1, "interactionId is required.")
    .max(256, "interactionId is too long.")
    .refine((val) => !/[/?#\s]/.test(val), "Invalid interactionId format."),
  workspaceId: z.string().trim().min(1).max(120).optional(),
});

function scrubSecret(message: string, secret?: string): string {
  let scrubbed = message.replace(/AIza[0-9A-Za-z_-]{16,}/g, "[REDACTED]");
  if (secret) {
    scrubbed = scrubbed.replaceAll(secret, "[REDACTED]");
  }
  return scrubbed;
}

function extractUpstreamStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  for (const field of ["status", "httpStatus", "statusCode", "code"]) {
    const val = record[field];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
  }
  return undefined;
}

function classifyGenieError(
  err: unknown,
  apiKey?: string
): { status: 402 | 422 | 503; code: string; error: string } {
  const rawMessage =
    err instanceof Error ? err.message : "Failed to initialize Genie 4 live session.";
  const safeMessage = scrubSecret(rawMessage, apiKey).slice(0, 280);
  const upstreamStatus = extractUpstreamStatus(err);

  if (
    upstreamStatus === 402 ||
    /free\s*tier|paid\s*tier|billing|payment\s*required|quota|resource_exhausted|tier\s*1/i.test(
      safeMessage
    )
  ) {
    return {
      status: 402,
      code: "GENIE_PAID_TIER_REQUIRED",
      error:
        "Genie 4 Live World requires a paid-tier Gemini API key (Tier 1+ with billing enabled).",
    };
  }

  if (
    upstreamStatus === 400 ||
    upstreamStatus === 401 ||
    upstreamStatus === 403 ||
    upstreamStatus === 404 ||
    upstreamStatus === 422 ||
    /api_key_invalid|invalid\s*api\s*key|permission_denied|unauthenticated|invalid_argument|not_found|unsupported/i.test(
      safeMessage
    )
  ) {
    return {
      status: 422,
      code: "GENIE_SESSION_REJECTED",
      error:
        safeMessage ||
        "Genie 4 rejected the session request. Verify your Gemini API key and model access.",
    };
  }

  return {
    status: 503,
    code: "GENIE_SERVICE_UNAVAILABLE",
    error:
      safeMessage ||
      "Genie 4 Live World is temporarily unavailable. Please try again shortly.",
  };
}

async function resolveGenieApiKey(
  request: Request,
  workspaceId?: string
): Promise<
  | { ok: true; apiKey: string; source: "byok" | "workspace" | "server" }
  | { ok: false; response: NextResponse }
> {
  const headerKeys = extractByokKeysFromRequest(request);
  if (headerKeys.google) {
    return { ok: true, apiKey: headerKeys.google, source: "byok" };
  }

  if (workspaceId) {
    const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
    if (!access.ok) {
      return { ok: false, response: access.response };
    }
    const workspaceKeys = await resolveWorkspaceByokKeys(workspaceId, request);
    if (workspaceKeys.google) {
      return { ok: true, apiKey: workspaceKeys.google, source: "workspace" };
    }
  }

  const serverKey = sanitizeApiKey(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );
  if (serverKey) {
    return { ok: true, apiKey: serverKey, source: "server" };
  }

  return {
    ok: false,
    response: NextResponse.json(
      {
        error:
          "Genie 4 Live World requires a paid-tier Gemini API key. Provide an x-byok-gemini-key header or configure GEMINI_API_KEY.",
        code: "GENIE_API_KEY_MISSING",
      },
      { status: 503 }
    ),
  };
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  const rlKey = user
    ? `genie-session:${user.id}`
    : `genie-session:${getClientIp(request)}`;
  const rate = await checkRateLimit(rlKey, 10, 60_000);
  if (!rate.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rate.resetAt.getTime() - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error: "Too many Genie 4 session requests. Please wait a moment.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  let rawBody: unknown;
  const rawText = await request.text().catch(() => "");
  if (rawText.trim().length > 0) {
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON request body.",
          code: "INVALID_JSON",
        },
        { status: 400 }
      );
    }
  }

  const parsed = postBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid session request.",
        code: "INVALID_REQUEST",
      },
      { status: 422 }
    );
  }

  const resolved = await resolveGenieApiKey(request, parsed.data?.workspaceId);
  if (!resolved.ok) {
    return resolved.response;
  }

  const serverAi = new GoogleGenAI({
    apiKey: resolved.apiKey,
    apiVersion: GENIE_API_VERSION,
  });

  let interactionId: string | undefined;

  try {
    const interaction = await serverAi.interactions.create(
      {
        model: GENIE_MODEL,
        api_version: GENIE_API_VERSION,
      },
      { timeout_ms: 30_000 }
    );

    interactionId = interaction?.id;
    if (!interactionId) {
      return NextResponse.json(
        {
          error: "Genie 4 did not return an interaction ID.",
          code: "GENIE_SESSION_INCOMPLETE",
        },
        { status: 503 }
      );
    }

    const tokenResp = await serverAi.interactions.authTokens.create(
      interactionId,
      { api_version: GENIE_API_VERSION },
      { timeout_ms: 30_000 }
    );

    if (!tokenResp?.auth_token) {
      await serverAi.interactions
        .cancel(
          interactionId,
          { api_version: GENIE_API_VERSION },
          { timeout_ms: 15_000 }
        )
        .catch(() => {});
      return NextResponse.json(
        {
          error: "Genie 4 did not return an ephemeral auth token.",
          code: "GENIE_TOKEN_MISSING",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      interactionId,
      authToken: tokenResp.auth_token,
      expiresAt: tokenResp.expires_at ?? null,
      model: GENIE_MODEL,
      maxDurationSeconds: GENIE_MAX_DURATION_SECONDS,
    });
  } catch (err) {
    if (interactionId) {
      await serverAi.interactions
        .cancel(
          interactionId,
          { api_version: GENIE_API_VERSION },
          { timeout_ms: 15_000 }
        )
        .catch(() => {});
    }

    const classified = classifyGenieError(err, resolved.apiKey);
    return NextResponse.json(
      {
        error: classified.error,
        code: classified.code,
      },
      { status: classified.status }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  const rlKey = user
    ? `genie-session-cancel:${user.id}`
    : `genie-session-cancel:${getClientIp(request)}`;
  const rate = await checkRateLimit(rlKey, 20, 60_000);
  if (!rate.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rate.resetAt.getTime() - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error: "Too many cancellation requests. Please wait a moment.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  const url = new URL(request.url);
  const queryId = url.searchParams.get("interactionId") ?? undefined;
  const queryWorkspaceId = url.searchParams.get("workspaceId") ?? undefined;
  let bodyData: Record<string, unknown> = {};
  if (!queryId || !queryWorkspaceId) {
    try {
      const json = (await request.json()) as unknown;
      if (json && typeof json === "object") {
        bodyData = json as Record<string, unknown>;
      }
    } catch {
      bodyData = {};
    }
  }

  const parsed = deleteBodySchema.safeParse({
    interactionId: queryId ?? bodyData.interactionId,
    workspaceId:
      queryWorkspaceId ??
      (typeof bodyData.workspaceId === "string"
        ? bodyData.workspaceId
        : undefined),
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Valid interactionId is required.",
        code: "INVALID_REQUEST",
      },
      { status: 400 }
    );
  }

  const resolved = await resolveGenieApiKey(request, parsed.data.workspaceId);
  if (!resolved.ok) {
    return resolved.response;
  }

  const serverAi = new GoogleGenAI({
    apiKey: resolved.apiKey,
    apiVersion: GENIE_API_VERSION,
  });

  try {
    await serverAi.interactions.cancel(
      parsed.data.interactionId,
      { api_version: GENIE_API_VERSION },
      { timeout_ms: 15_000 }
    );
    return NextResponse.json({
      cancelled: true,
      interactionId: parsed.data.interactionId,
    });
  } catch (err) {
    const safeMsg = scrubSecret(
      err instanceof Error ? err.message : "Failed to cancel Genie 4 session.",
      resolved.apiKey
    );
    const upstreamStatus = extractUpstreamStatus(err);
    if (
      upstreamStatus === 404 ||
      /already\s*(completed|cancelled|canceled)|not_found/i.test(safeMsg)
    ) {
      return NextResponse.json({
        cancelled: true,
        alreadyClosed: true,
        interactionId: parsed.data.interactionId,
      });
    }

    const classified = classifyGenieError(err, resolved.apiKey);
    return NextResponse.json(
      {
        error: classified.error,
        code: classified.code,
      },
      { status: classified.status }
    );
  }
}
