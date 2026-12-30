import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const DB_CHECK_TIMEOUT_MS = 800;

async function checkDatabaseReachable(): Promise<boolean> {
  const client = prisma as unknown as {
    $queryRaw?: (strings: TemplateStringsArray) => Promise<unknown>;
  };

  if (typeof client.$queryRaw !== "function") {
    return false;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Database health probe timed out"));
        }, DB_CHECK_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  let checkDb = false;
  let strict = false;

  if (request?.url) {
    try {
      const { searchParams } = new URL(request.url);
      checkDb =
        searchParams.get("check") === "db" ||
        searchParams.get("deep") === "1";
      strict = searchParams.get("strict") === "1";
    } catch {
      // ignore invalid URL objects in direct invocations
    }
  }

  if (!checkDb) {
    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
        service: "ai-cofounder-api",
        version: "1.0.0",
      },
      { status: 200 }
    );
  }

  const dbReachable = await checkDatabaseReachable();
  const statusCode = strict && !dbReachable ? 503 : 200;

  return NextResponse.json(
    {
      status: dbReachable ? "ok" : "degraded",
      database: dbReachable ? "connected" : "unavailable",
      mode: dbReachable ? "full-stack" : "demo-fallback",
      timestamp: new Date().toISOString(),
      service: "ai-cofounder-api",
      version: "1.0.0",
    },
    { status: statusCode }
  );
}
