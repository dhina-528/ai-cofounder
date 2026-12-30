import { NextResponse } from "next/server";
import { z } from "zod";
import { AgentKey } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

const campaignSchema = z.object({
  entity: z.literal("campaign"),
  name: z.string().min(1).max(160),
  channel: z.string().min(1).max(80),
  objective: z.string().max(500).optional(),
  budget: z.number().min(0).optional(),
});

const launchItemSchema = z.object({
  entity: z.literal("launch"),
  phase: z.string().default("pre_launch"),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  ownerAgent: z.nativeEnum(AgentKey).default(AgentKey.PULSE),
});

const investorSchema = z.object({
  entity: z.literal("investor"),
  name: z.string().min(1).max(160),
  firm: z.string().max(160).optional(),
  stageFocus: z.string().max(100).optional(),
  checkSize: z.string().max(80).optional(),
  notes: z.string().max(2000).optional(),
});

const launchPatchSchema = z.object({
  entity: z.literal("launch"),
  id: z.string().trim().min(1, "Launch item id is required"),
  status: z.string().trim().min(1, "Status is required").max(40),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [campaigns, launchItems, investors] = await Promise.all([
      prisma.marketingCampaign.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.launchItem.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.investorRecord.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ campaigns, launchItems, investors });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const entity = body?.entity;

  if (entity === "campaign") {
    const parsed = campaignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid campaign." }, { status: 400 });
    }
    return withDatabaseGuard(async () => {
      const campaign = await prisma.marketingCampaign.create({
        data: {
          workspaceId,
          name: parsed.data.name.trim(),
          channel: parsed.data.channel.trim(),
          objective: parsed.data.objective ?? null,
          budget: parsed.data.budget ?? null,
        },
      });
      return NextResponse.json({ campaign }, { status: 201 });
    });
  }

  if (entity === "launch") {
    const parsed = launchItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid launch item." }, { status: 400 });
    }
    return withDatabaseGuard(async () => {
      const item = await prisma.launchItem.create({
        data: {
          workspaceId,
          phase: parsed.data.phase,
          title: parsed.data.title.trim(),
          description: parsed.data.description ?? null,
          ownerAgent: parsed.data.ownerAgent,
        },
      });
      return NextResponse.json({ launchItem: item }, { status: 201 });
    });
  }

  if (entity === "investor") {
    const parsed = investorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid investor record." }, { status: 400 });
    }
    return withDatabaseGuard(async () => {
      const investor = await prisma.investorRecord.create({
        data: {
          workspaceId,
          name: parsed.data.name.trim(),
          firm: parsed.data.firm ?? null,
          stageFocus: parsed.data.stageFocus ?? null,
          checkSize: parsed.data.checkSize ?? null,
          notes: parsed.data.notes ?? null,
        },
      });
      return NextResponse.json({ investor }, { status: 201 });
    });
  }

  return NextResponse.json({ error: "Unknown growth entity." }, { status: 400 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = launchPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    const updated = await prisma.launchItem.updateMany({
      where: { id: parsed.data.id, workspaceId },
      data: { status: parsed.data.status },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "Launch item not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  });
}
