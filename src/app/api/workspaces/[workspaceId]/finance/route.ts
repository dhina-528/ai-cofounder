import { NextResponse } from "next/server";
import { z } from "zod";
import { FinancialType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { computeFinancialMetrics } from "@/lib/finance/analytics";

const recordSchema = z.object({
  type: z.nativeEnum(FinancialType),
  category: z.string().min(1).max(80),
  vendor: z.string().max(120).optional(),
  amount: z.number().positive("Amount must be positive"),
  currency: z.string().default("USD"),
  occurredAt: z.string().optional(),
  isRecurring: z.boolean().default(false),
  recurringInterval: z.string().optional(),
  notes: z.string().max(500).optional(),
  isEstimate: z.boolean().default(false),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId);
  if (access.error) return access.error;

  const [records, budgets, startup] = await Promise.all([
    prisma.financialRecord.findMany({
      where: { workspaceId },
      orderBy: { occurredAt: "desc" },
    }),
    prisma.financialBudget.findMany({ where: { workspaceId } }),
    prisma.startupProfile.findUnique({
      where: { workspaceId },
      select: { budget: true },
    }),
  ]);

  const metrics = computeFinancialMetrics(records, startup?.budget ?? 0);

  return NextResponse.json({
    records,
    budgets,
    startingBudget: startup?.budget ?? 0,
    metrics,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => null);
  const parsed = recordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid financial record." },
      { status: 400 }
    );
  }

  const record = await prisma.financialRecord.create({
    data: {
      workspaceId,
      type: parsed.data.type,
      category: parsed.data.category.trim(),
      vendor: parsed.data.vendor?.trim() ?? null,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      occurredAt: parsed.data.occurredAt ? new Date(parsed.data.occurredAt) : new Date(),
      isRecurring: parsed.data.isRecurring,
      recurringInterval: parsed.data.recurringInterval ?? null,
      notes: parsed.data.notes ?? null,
      isEstimate: parsed.data.isEstimate,
    },
  });

  return NextResponse.json({ record }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Record id is required." }, { status: 400 });
  }

  await prisma.financialRecord.deleteMany({ where: { id, workspaceId } });
  return NextResponse.json({ ok: true });
}
