import { prisma } from "@/lib/prisma";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
let memoryCounter = 0;

function cleanupExpiredMemoryBuckets(nowMs: number): void {
  if (memoryBuckets.size < 1000) return;
  for (const [key, bucket] of memoryBuckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      memoryBuckets.delete(key);
    }
  }
}

export function checkInMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const nowMs = Date.now();
  cleanupExpiredMemoryBuckets(nowMs);

  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + windowMs;
    memoryBuckets.set(key, { count: 1, resetAtMs });
    return {
      allowed: 1 <= limit,
      remaining: Math.max(0, limit - 1),
      resetAt: new Date(resetAtMs),
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: new Date(existing.resetAtMs),
  };
}

export function resetInMemoryRateLimits(): void {
  memoryBuckets.clear();
}

async function checkUpstashRateLimit(
  url: string,
  token: string,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult | null> {
  try {
    const nowMs = Date.now();
    const windowStart = nowMs - windowMs;
    memoryCounter = (memoryCounter + 1) % 1_000_000;
    const member = `${nowMs}-${memoryCounter}-${Math.random().toString(36).slice(2, 8)}`;
    const redisKey = `rl:${key}`;
    const baseUrl = url.replace(/\/+$/, "");

    const res = await fetch(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["ZREMRANGEBYSCORE", redisKey, 0, windowStart],
        ["ZADD", redisKey, nowMs, member],
        ["ZCARD", redisKey],
        ["PEXPIRE", redisKey, windowMs],
      ]),
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return null;
    }

    const payload = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    if (!Array.isArray(payload) || payload.length < 3 || payload[2]?.error) {
      return null;
    }

    const count = Number(payload[2]?.result ?? 0);
    if (!Number.isFinite(count)) {
      return null;
    }

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: new Date(nowMs + windowMs),
    };
  } catch {
    return null;
  }
}

async function checkPostgresRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = new Date();
  const nextResetAt = new Date(now.getTime() + windowMs);

  const attempt = () =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.rateLimitEntry.findUnique({
        where: { key },
      });

      if (!existing || existing.resetAt <= now) {
        const entry = await tx.rateLimitEntry.upsert({
          where: { key },
          create: {
            key,
            count: 1,
            resetAt: nextResetAt,
          },
          update: {
            count: 1,
            resetAt: nextResetAt,
          },
        });

        return {
          allowed: 1 <= limit,
          remaining: Math.max(0, limit - 1),
          resetAt: entry.resetAt,
        };
      }

      const updated = await tx.rateLimitEntry.update({
        where: { key },
        data: {
          count: { increment: 1 },
        },
      });

      return {
        allowed: updated.count <= limit,
        remaining: Math.max(0, limit - updated.count),
        resetAt: updated.resetAt,
      };
    });

  try {
    return await attempt();
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "P2002" || code === "P2034") {
      return attempt();
    }
    throw err;
  }
}

/**
 * Pluggable rate limiter:
 * 1. Uses Upstash Redis REST sliding window when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set.
 * 2. Otherwise uses PostgreSQL `rateLimitEntry` inside a transaction.
 * 3. Gracefully falls back to an in-memory Map only if DB/Redis is unreachable.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    const upstashResult = await checkUpstashRateLimit(
      upstashUrl,
      upstashToken,
      key,
      limit,
      windowMs
    );
    if (upstashResult) {
      return upstashResult;
    }
  }

  try {
    return await checkPostgresRateLimit(key, limit, windowMs);
  } catch {
    return checkInMemoryRateLimit(key, limit, windowMs);
  }
}

export function getClientIp(request: Request): string {
  const realIp =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    // Prefer the rightmost proxy-appended hop over a caller-controlled prefix.
    const hop = parts[parts.length - 1];
    if (hop) return hop;
  }
  return "anonymous";
}
