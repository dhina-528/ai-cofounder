import { NextResponse } from "next/server";

export const DATABASE_UNAVAILABLE_CODE = "DATABASE_UNAVAILABLE" as const;

const PRISMA_UNAVAILABLE_ERROR_NAMES = new Set([
  "PrismaClientInitializationError",
  "PrismaClientRustPanicError",
]);

const PRISMA_UNAVAILABLE_CODES = new Set([
  "P1001",
  "P1002",
  "P1003",
  "P1008",
  "P1017",
]);

const UNREACHABLE_MESSAGE_FRAGMENTS = [
  "can't reach database server",
  "cant reach database server",
  "econnrefused",
  "econnreset",
  "etimedout",
  "enotfound",
  "connection terminated unexpectedly",
  "database server is running",
  "prismaclientinitializationerror",
  "error querying the database",
];

/**
 * Identify Prisma connectivity / initialization failures where PostgreSQL cannot be reached
 * so routes can return HTTP 503 with structured offline fallback signaling instead of HTTP 500.
 */
export function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== "object") {
    return (
      typeof err === "string" &&
      UNREACHABLE_MESSAGE_FRAGMENTS.some((fragment) =>
        err.toLowerCase().includes(fragment)
      )
    );
  }

  const record = err as {
    name?: unknown;
    code?: unknown;
    errorCode?: unknown;
    message?: unknown;
    cause?: unknown;
  };

  if (
    typeof record.name === "string" &&
    PRISMA_UNAVAILABLE_ERROR_NAMES.has(record.name)
  ) {
    return true;
  }

  for (const codeField of [record.code, record.errorCode]) {
    if (
      typeof codeField === "string" &&
      PRISMA_UNAVAILABLE_CODES.has(codeField.toUpperCase())
    ) {
      return true;
    }
  }

  if (typeof record.message === "string") {
    const normalized = record.message.toLowerCase();
    if (
      UNREACHABLE_MESSAGE_FRAGMENTS.some((fragment) =>
        normalized.includes(fragment)
      )
    ) {
      return true;
    }
  }

  if (record.cause && record.cause !== err) {
    return isDatabaseUnavailableError(record.cause);
  }

  return false;
}

/**
 * Return a consistent HTTP 503 JSON response indicating the PostgreSQL store is offline.
 */
export function databaseUnavailableResponse(message?: string): NextResponse {
  return NextResponse.json(
    {
      error:
        message ??
        "PostgreSQL database is currently unavailable. Continuing in offline Demo fallback mode.",
      code: DATABASE_UNAVAILABLE_CODE,
    },
    { status: 503 }
  );
}

/**
 * Execute a database-backed route action and translate connectivity errors to HTTP 503.
 */
export async function withDatabaseGuard<T extends Response = NextResponse>(
  run: () => Promise<T>,
  message?: string
): Promise<T | NextResponse> {
  try {
    return await run();
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      return databaseUnavailableResponse(message);
    }
    throw err;
  }
}
