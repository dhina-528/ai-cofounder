import { NextResponse } from "next/server";
import { z } from "zod";
import { ConfidenceLevel, MemoryCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";

const docSchema = z.object({
  kind: z.literal("document").default("document"),
  title: z.string().min(1).max(200),
  docType: z.string().default("note"),
  content: z.string().min(1).max(50000),
  summary: z.string().max(1000).optional(),
  tags: z.array(z.string()).default([]),
});

const memorySchema = z.object({
  kind: z.literal("memory"),
  category: z.nativeEnum(MemoryCategory).default(MemoryCategory.STARTUP),
  content: z.string().min(1).max(2000),
  confidence: z.nativeEnum(ConfidenceLevel).default(ConfidenceLevel.CONFIRMED),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim();

  return withDatabaseGuard(async () => {
    const [documents, memories] = await Promise.all([
      prisma.knowledgeDocument.findMany({
        where: {
          workspaceId,
          ...(query
            ? {
                OR: [
                  { title: { contains: query, mode: "insensitive" } },
                  { content: { contains: query, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.memory.findMany({
        where: {
          workspaceId,
          isArchived: false,
          ...(query ? { content: { contains: query, mode: "insensitive" } } : {}),
        },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    return NextResponse.json({ documents, memories });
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
  if (body?.kind === "memory") {
    const parsed = memorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid memory." }, { status: 400 });
    }
    return withDatabaseGuard(async () => {
      const memory = await prisma.memory.create({
        data: {
          workspaceId,
          category: parsed.data.category,
          content: parsed.data.content.trim(),
          confidence: parsed.data.confidence,
          sourceType: "user",
        },
      });
      return NextResponse.json({ memory }, { status: 201 });
    });
  }

  const parsed = docSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid document." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    const document = await prisma.knowledgeDocument.create({
      data: {
        workspaceId,
        title: parsed.data.title.trim(),
        docType: parsed.data.docType,
        content: parsed.data.content,
        summary: parsed.data.summary ?? parsed.data.content.slice(0, 200),
        tagsJson: parsed.data.tags as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ document }, { status: 201 });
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
  const kind = url.searchParams.get("kind") || "document";
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  return withDatabaseGuard(async () => {
    if (kind === "memory") {
      await prisma.memory.updateMany({
        where: { id, workspaceId },
        data: { isArchived: true },
      });
    } else {
      await prisma.knowledgeDocument.deleteMany({ where: { id, workspaceId } });
    }

    return NextResponse.json({ ok: true });
  });
}
