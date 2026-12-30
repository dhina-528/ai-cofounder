import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  databaseUnavailableResponse,
  isDatabaseUnavailableError,
} from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";

export type WorkspaceRoleLevel = "OWNER" | "EDITOR" | "VIEWER";

export interface SessionUser {
  id: string;
  email?: string | null;
  name?: string | null;
}

const ROLE_RANK: Record<WorkspaceRoleLevel, number> = {
  OWNER: 3,
  EDITOR: 2,
  VIEWER: 1,
};

/**
 * Retrieve the currently authenticated user from the NextAuth session, or null.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  return {
    id: userId,
    email: session.user?.email ?? null,
    name: session.user?.name ?? null,
  };
}

/**
 * Require an authenticated user for API routes; returns a 401 NextResponse if unauthenticated.
 */
export async function requireAuth(): Promise<
  { ok: true; user: SessionUser } | { ok: false; response: NextResponse }
> {
  const user = await getSessionUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { ok: true, user };
}

/**
 * Require an authenticated user with at least `minRole` membership on `workspaceId`.
 * Returns 401 when unauthenticated and 403 when membership is missing or insufficient.
 */
export async function requireWorkspaceAccess(
  workspaceId: string,
  minRole: WorkspaceRoleLevel = "VIEWER"
): Promise<
  | { ok: true; user: SessionUser; role: WorkspaceRoleLevel }
  | { ok: false; response: NextResponse }
> {
  const authRes = await requireAuth();
  if (!authRes.ok) {
    return authRes;
  }

  if (!workspaceId || !workspaceId.trim()) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  let membership: { role: string } | null;
  try {
    membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: authRes.user.id,
        },
      },
      select: {
        role: true,
      },
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      return {
        ok: false,
        response: databaseUnavailableResponse(),
      };
    }
    throw err;
  }

  if (!membership) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const role = membership.role as WorkspaceRoleLevel;
  const currentRank = ROLE_RANK[role] ?? 0;
  const requiredRank = ROLE_RANK[minRole];

  if (currentRank < requiredRank) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return {
    ok: true,
    user: authRes.user,
    role,
  };
}
