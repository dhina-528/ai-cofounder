import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-helpers";
import { extractByokKeysFromRequest, hasAnyByokKey } from "@/lib/ai/byok";
import { analyzeStartupAndTailorPlan } from "@/lib/ai/startup-analyzer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { onboardingSchema } from "@/lib/validation";

const ANALYZE_WINDOW_MS = 60_000;
const ANALYZE_MAX_REQUESTS = 20;

export async function POST(request: Request) {
  let sessionUser = null;
  try {
    sessionUser = await getSessionUser();
  } catch {
    sessionUser = null;
  }

  const rateLimitKey = sessionUser
    ? `onboarding-analyze:user:${sessionUser.id}`
    : `onboarding-analyze:ip:${getClientIp(request)}`;

  const rateLimit = await checkRateLimit(
    rateLimitKey,
    ANALYZE_MAX_REQUESTS,
    ANALYZE_WINDOW_MS
  );

  if (!rateLimit.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before running another startup analysis.",
        resetAt: rateLimit.resetAt.toISOString(),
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid onboarding payload." },
      { status: 400 }
    );
  }

  const byokKeys = extractByokKeysFromRequest(request);
  const preferredProvider =
    body &&
    typeof body === "object" &&
    "preferredProvider" in body &&
    typeof (body as { preferredProvider?: unknown }).preferredProvider === "string"
      ? (body as { preferredProvider: string }).preferredProvider
      : undefined;

  const hasCustomOptions = hasAnyByokKey(byokKeys) || Boolean(preferredProvider);
  const analysis = hasCustomOptions
    ? await analyzeStartupAndTailorPlan(parsed.data, {
        ...(preferredProvider ? { preferredProvider } : {}),
        ...(hasAnyByokKey(byokKeys) ? { byokKeys } : {}),
      })
    : await analyzeStartupAndTailorPlan(parsed.data);

  return NextResponse.json(
    {
      mode: analysis.mode,
      provider: analysis.provider,
      analysis,
    },
    { status: 200 }
  );
}
