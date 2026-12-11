import { NextResponse } from "next/server";
import { WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "./session";

export const WRITE_ROLES: WorkspaceRole[] = [
  WorkspaceRole.FOUNDER,
  WorkspaceRole.CO_FOUNDER,
  WorkspaceRole.ADMIN,
  WorkspaceRole.MEMBER,
];

export const ADMIN_ROLES: WorkspaceRole[] = [
  WorkspaceRole.FOUNDER,
  WorkspaceRole.CO_FOUNDER,
  WorkspaceRole.ADMIN,
];

export type AuthUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireAuth(): Promise<
  { user: AuthUser; error?: never } | { user?: never; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireWorkspaceAccess(
  workspaceId: string,
  allowedRoles?: WorkspaceRole[]
): Promise<
  | {
      user: AuthUser;
      role: WorkspaceRole;
      workspaceId: string;
      error?: never;
    }
  | { user?: never; role?: never; workspaceId?: never; error: NextResponse }
> {
  const auth = await requireAuth();
  if (auth.error) return { error: auth.error };

  if (!workspaceId || typeof workspaceId !== "string") {
    return {
      error: NextResponse.json(
        { error: "Workspace ID is required." },
        { status: 400 }
      ),
    };
  }

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId: auth.user.id,
      },
    },
  });

  if (!membership) {
    return {
      error: NextResponse.json(
        { error: "Workspace not found or access denied." },
        { status: 403 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    return {
      error: NextResponse.json(
        { error: "Insufficient workspace permissions for this action." },
        { status: 403 }
      ),
    };
  }

  return {
    user: auth.user,
    role: membership.role,
    workspaceId,
  };
}
