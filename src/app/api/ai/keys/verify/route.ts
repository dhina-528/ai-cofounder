import { NextResponse } from "next/server";
import { z } from "zod";
import {
  normalizeByokProvider,
  resolveWorkspaceByokKeys,
  sanitizeApiKey,
  verifyProviderApiKey,
} from "@/lib/ai/byok";
import { getSessionUser, requireWorkspaceAccess } from "@/lib/auth-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const verifySchema = z.object({
  provider: z.enum(["google", "gemini", "openai", "anthropic", "claude"]),
  apiKey: z.string().max(512).optional(),
  workspaceId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  const rlKey = sessionUser ? `verify-key:${sessionUser.id}` : `verify-key:${getClientIp(request)}`;
  const rateLimit = await checkRateLimit(rlKey, 15, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many key verification requests. Please wait a minute." },
      { status: 429 }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid verification request." },
      { status: 400 }
    );
  }

  const provider = normalizeByokProvider(parsed.data.provider);
  if (!provider) {
    return NextResponse.json({ error: "Unsupported AI provider." }, { status: 400 });
  }

  let candidateKey = sanitizeApiKey(parsed.data.apiKey);

  if (!candidateKey && parsed.data.workspaceId && sessionUser) {
    const access = await requireWorkspaceAccess(parsed.data.workspaceId, "VIEWER");
    if (!access.ok) return access.response;
    const stored = await resolveWorkspaceByokKeys(parsed.data.workspaceId, request);
    candidateKey = sanitizeApiKey(stored[provider]);
  }

  if (!candidateKey) {
    return NextResponse.json(
      {
        valid: false,
        provider,
        error: "Please paste a valid API key before verifying.",
      },
      { status: 400 }
    );
  }

  const result = await verifyProviderApiKey({
    provider,
    apiKey: candidateKey,
  });

  return NextResponse.json(result, { status: result.valid ? 200 : 422 });
}
