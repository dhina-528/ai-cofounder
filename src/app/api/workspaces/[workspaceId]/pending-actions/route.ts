import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { PendingActionItem } from "@/types/agent";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status")?.trim();
  const validStatus =
    statusFilter === "pending" ||
    statusFilter === "approved" ||
    statusFilter === "rejected"
      ? statusFilter
      : undefined;

  const rows = await prisma.pendingAction.findMany({
    where: {
      workspaceId,
      ...(validStatus ? { status: validStatus } : {}),
    },
    orderBy: { requestedAt: "desc" },
  });

  const pendingActions: PendingActionItem[] = rows.map((p) => ({
    id: p.id,
    workspaceId: p.workspaceId,
    agentId: p.agentId,
    actionType: p.actionType,
    title: p.title,
    description: p.description,
    payload:
      p.payload && typeof p.payload === "object" && !Array.isArray(p.payload)
        ? (p.payload as Record<string, unknown>)
        : {},
    status:
      p.status === "approved" || p.status === "rejected" ? p.status : "pending",
    requestedAt:
      p.requestedAt instanceof Date
        ? p.requestedAt.toISOString()
        : String(p.requestedAt),
    ...(p.resolvedAt
      ? {
          resolvedAt:
            p.resolvedAt instanceof Date
              ? p.resolvedAt.toISOString()
              : String(p.resolvedAt),
        }
      : {}),
  }));

  return NextResponse.json({ pendingActions }, { status: 200 });
}
