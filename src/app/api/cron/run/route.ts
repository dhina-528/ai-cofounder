import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { getProviderStatus } from "@/lib/ai/providers";
import { executeAgentWorkOnServer } from "@/lib/ai/agent-executor";

const cronRequestSchema = z
  .object({
    workspaceId: z.string().trim().min(1).max(100).optional(),
    windowKey: z.string().trim().min(1).max(60).optional(),
  })
  .optional();

function verifyCronSecret(request: Request):
  | { ok: true }
  | { ok: false; response: NextResponse } {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "CRON_SECRET is not configured on the server." },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const a = createHash("sha256").update(token, "utf8").digest();
  const b = createHash("sha256").update(secret, "utf8").digest();
  if (!timingSafeEqual(a, b)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { ok: true };
}

async function handleCronExecution(request: Request) {
  const authRes = verifyCronSecret(request);
  if (!authRes.ok) {
    return authRes.response;
  }

  const providerStatus = getProviderStatus();
  if (!providerStatus.anyConfigured) {
    return NextResponse.json(
      {
        error:
          "No AI provider API key is configured. Cron execution aborted rather than simulating AI output.",
        code: "AI_PROVIDER_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  let parsedBody: z.infer<typeof cronRequestSchema> = undefined;
  if (request.method === "POST") {
    try {
      const raw = await request.text();
      if (raw.trim()) {
        const res = cronRequestSchema.safeParse(JSON.parse(raw));
        if (!res.success) {
          return NextResponse.json(
            { error: res.error.issues[0]?.message || "Invalid cron payload." },
            { status: 400 }
          );
        }
        parsedBody = res.data;
      }
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }
  }

  // 5-minute idempotency window (or caller-supplied windowKey) to prevent duplicate runs
  const now = new Date();
  const bucket = Math.floor(now.getTime() / (5 * 60_000));
  const lockKey = `cron-lock:${parsedBody?.workspaceId ?? "all"}:${parsedBody?.windowKey ?? bucket}`;

  const lockExpiry = new Date(now.getTime() + 5 * 60_000);

  return withDatabaseGuard(async () => {
    let acquired = false;

    if (
      typeof prisma.rateLimitEntry.create === "function" &&
      typeof prisma.rateLimitEntry.updateMany === "function"
    ) {
      try {
        await prisma.rateLimitEntry.create({
          data: { key: lockKey, count: 1, resetAt: lockExpiry },
        });
        acquired = true;
      } catch (err) {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (code !== "P2002") {
          throw err;
        }
        const reclaimed = await prisma.rateLimitEntry.updateMany({
          where: {
            key: lockKey,
            resetAt: { lte: now },
          },
          data: { count: 1, resetAt: lockExpiry },
        });
        acquired = reclaimed.count > 0;
      }
    } else {
      // Compatibility fallback for minimal unit-test Prisma mocks lacking create/updateMany
      const existingLock = await prisma.rateLimitEntry.findUnique({
        where: { key: lockKey },
      });
      if (!existingLock || existingLock.resetAt.getTime() <= now.getTime()) {
        await prisma.rateLimitEntry.upsert({
          where: { key: lockKey },
          create: { key: lockKey, count: 1, resetAt: lockExpiry },
          update: { count: 1, resetAt: lockExpiry },
        });
        acquired = true;
      }
    }

    if (!acquired) {
      return NextResponse.json(
        {
          error: "Duplicate cron execution blocked for this time window.",
          skipped: true,
          lockKey,
        },
        { status: 409 }
      );
    }

    const agents = await prisma.agent.findMany({
      where: {
        enabled: true,
        ...(parsedBody?.workspaceId ? { workspaceId: parsedBody.workspaceId } : {}),
      },
      orderBy: { updatedAt: "asc" },
      take: 50,
    });

    const results: Array<{
      workspaceId: string;
      agentId: string;
      routineId?: string;
      status: "executed" | "failed";
      executionLogId?: string;
      error?: string;
    }> = [];

    for (const agent of agents) {
      const routines = Array.isArray(agent.routines)
        ? (agent.routines as Array<Record<string, unknown>>)
        : [];
      const firstRoutineId =
        typeof routines[0]?.id === "string" ? routines[0].id : undefined;

      try {
        const exec = await executeAgentWorkOnServer({
          workspaceId: agent.workspaceId,
          agentId: agent.slug,
          routineId: firstRoutineId,
        });
        results.push({
          workspaceId: agent.workspaceId,
          agentId: agent.slug,
          routineId: firstRoutineId,
          status: "executed",
          executionLogId: exec.executionLog.id,
        });
      } catch (err) {
        results.push({
          workspaceId: agent.workspaceId,
          agentId: agent.slug,
          routineId: firstRoutineId,
          status: "failed",
          error: err instanceof Error ? err.message : "Execution failed",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      lockKey,
      executedCount: results.filter((r) => r.status === "executed").length,
      failedCount: results.filter((r) => r.status === "failed").length,
      results,
    });
  });
}

export async function POST(request: Request) {
  return handleCronExecution(request);
}

export async function GET(request: Request) {
  return handleCronExecution(request);
}
