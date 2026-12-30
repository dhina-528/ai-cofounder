import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { blockerCreateSchema } from "@/lib/validation";

function serializeBlocker(blocker: {
  id: string;
  title: string;
  severity: string;
  suggestedAction: string;
  resolved: boolean;
}) {
  return {
    id: blocker.id,
    title: blocker.title,
    severity:
      blocker.severity === "low" || blocker.severity === "high"
        ? blocker.severity
        : ("medium" as const),
    suggestedAction: blocker.suggestedAction,
    resolved: Boolean(blocker.resolved),
  };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = blockerCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid blocker payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  return withDatabaseGuard(async () => {
    const created = await prisma.blocker.create({
      data: {
        workspaceId,
        title: data.title,
        severity: data.severity,
        suggestedAction: data.suggestedAction,
      },
    });

    return NextResponse.json({ blocker: serializeBlocker(created) }, { status: 201 });
  });
}
