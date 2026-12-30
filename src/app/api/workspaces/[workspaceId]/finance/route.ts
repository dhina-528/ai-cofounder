import { NextResponse } from "next/server";
import { z } from "zod";
import { FinancialType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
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
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [records, budgets, startup, workspace] = await Promise.all([
      prisma.financialRecord.findMany({
        where: { workspaceId },
        orderBy: { occurredAt: "desc" },
      }),
      prisma.financialBudget.findMany({ where: { workspaceId } }),
      prisma.startupProfile.findUnique({
        where: { workspaceId },
        select: { budget: true },
      }),
      prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { financials: true },
      }),
    ]);

    const wsCash =
      workspace?.financials &&
      typeof workspace.financials === "object" &&
      "cashOnHand" in workspace.financials &&
      typeof workspace.financials.cashOnHand === "number"
        ? workspace.financials.cashOnHand
        : 0;

    const startingCash =
      startup?.budget != null && startup.budget > 0 ? startup.budget : wsCash;
    const metrics = computeFinancialMetrics(records, startingCash);

    return NextResponse.json({
      records,
      budgets,
      startingBudget: startingCash,
      metrics,
    });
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
  const parsed = recordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid financial record." },
      { status: 400 }
    );
  }

  let occurredAt = new Date();
  if (parsed.data.occurredAt) {
    const parsedDate = new Date(parsed.data.occurredAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid occurredAt date format." },
        { status: 400 }
      );
    }
    occurredAt = parsedDate;
  }

  return withDatabaseGuard(async () => {
    const record = await prisma.financialRecord.create({
      data: {
        workspaceId,
        type: parsed.data.type,
        category: parsed.data.category.trim(),
        vendor: parsed.data.vendor?.trim() ?? null,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        occurredAt,
        isRecurring: parsed.data.isRecurring,
        recurringInterval: parsed.data.recurringInterval ?? null,
        notes: parsed.data.notes ?? null,
        isEstimate: parsed.data.isEstimate,
      },
    });

    return NextResponse.json({ record }, { status: 201 });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Record id is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const deleted = await prisma.financialRecord.deleteMany({ where: { id, workspaceId } });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Financial record not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  });
}
