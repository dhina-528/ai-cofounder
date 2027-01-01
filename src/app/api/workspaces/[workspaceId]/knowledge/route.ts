import { NextResponse } from "next/server";
import { z } from "zod";
import { ConfidenceLevel, MemoryCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import {
  getVectorStore,
  indexMemoryVector,
  toDeterministicUuid,
} from "@/lib/ai/vector-memory";

const docSchema = z.object({
  kind: z.literal("document").default("document"),
  title: z.string().min(1).max(200),
  docType: z.string().min(1).max(60).default("note"),
  content: z.string().min(1).max(50000),
  summary: z.string().max(1000).optional(),
  tags: z.array(z.string().max(60)).max(25).default([]),
});

const memorySchema = z.object({
  kind: z.literal("memory"),
  category: z.nativeEnum(MemoryCategory).default(MemoryCategory.STARTUP),
  content: z.string().min(1).max(2000),
  confidence: z.nativeEnum(ConfidenceLevel).default(ConfidenceLevel.CONFIRMED),
});

const patchKnowledgeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("document"),
    id: z.string().min(1),
    title: z.string().min(1).max(200).optional(),
    docType: z.string().min(1).max(60).optional(),
    content: z.string().min(1).max(50000).optional(),
    summary: z.string().max(1000).optional(),
    tags: z.array(z.string().max(60)).max(25).optional(),
  }),
  z.object({
    kind: z.literal("memory"),
    id: z.string().min(1),
    category: z.nativeEnum(MemoryCategory).optional(),
    content: z.string().min(1).max(2000).optional(),
    confidence: z.nativeEnum(ConfidenceLevel).optional(),
  }),
]);

async function bestEffortIndexVector(params: {
  id: string;
  workspaceId: string;
  text: string;
  category: string;
  metadata?: Record<string, string | number | boolean | null>;
}) {
  try {
    await indexMemoryVector(params);
  } catch {
    // Best-effort vector indexing; primary Postgres record remains authoritative.
  }
}

async function bestEffortDeleteVector(workspaceId: string, rawId: string) {
  try {
    const store = getVectorStore();
    const id = store.backend === "qdrant" ? toDeterministicUuid(rawId) : rawId;
    await store.deleteByIds(workspaceId, [id]);
  } catch {
    // Best-effort vector deletion.
  }
}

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
      await bestEffortIndexVector({
        id: `memory:${memory.id}`,
        workspaceId,
        text: memory.content,
        category: memory.category,
        metadata: { kind: "memory", confidence: memory.confidence },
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
    await bestEffortIndexVector({
      id: `doc:${document.id}`,
      workspaceId,
      text: `${document.title}\n${document.summary ?? ""}\n${document.content.slice(0, 2000)}`,
      category: "RESEARCH",
      metadata: { kind: "document", docType: document.docType },
    });

    return NextResponse.json({ document }, { status: 201 });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => null);
  const parsed = patchKnowledgeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  return withDatabaseGuard(async () => {
    if (parsed.data.kind === "memory") {
      const existing = await prisma.memory.findFirst({
        where: { id: parsed.data.id, workspaceId, isArchived: false },
      });
      if (!existing) {
        return NextResponse.json({ error: "Memory not found." }, { status: 404 });
      }
      const memory = await prisma.memory.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
          ...(parsed.data.content !== undefined ? { content: parsed.data.content.trim() } : {}),
          ...(parsed.data.confidence !== undefined ? { confidence: parsed.data.confidence } : {}),
        },
      });
      await bestEffortIndexVector({
        id: `memory:${memory.id}`,
        workspaceId,
        text: memory.content,
        category: memory.category,
        metadata: { kind: "memory", confidence: memory.confidence },
      });
      return NextResponse.json({ memory });
    }

    const existing = await prisma.knowledgeDocument.findFirst({
      where: { id: parsed.data.id, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const document = await prisma.knowledgeDocument.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title.trim() } : {}),
        ...(parsed.data.docType !== undefined ? { docType: parsed.data.docType } : {}),
        ...(parsed.data.content !== undefined ? { content: parsed.data.content } : {}),
        ...(parsed.data.summary !== undefined ? { summary: parsed.data.summary } : {}),
        ...(parsed.data.tags !== undefined
          ? { tagsJson: parsed.data.tags as Prisma.InputJsonValue }
          : {}),
        version: { increment: 1 },
      },
    });
    await bestEffortIndexVector({
      id: `doc:${document.id}`,
      workspaceId,
      text: `${document.title}\n${document.summary ?? ""}\n${document.content.slice(0, 2000)}`,
      category: "RESEARCH",
      metadata: { kind: "document", docType: document.docType },
    });
    return NextResponse.json({ document });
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
      const res = await prisma.memory.updateMany({
        where: { id, workspaceId },
        data: { isArchived: true },
      });
      await bestEffortDeleteVector(workspaceId, `memory:${id}`);
      if (res.count === 0) {
        return NextResponse.json({ error: "Memory not found." }, { status: 404 });
      }
    } else {
      const res = await prisma.knowledgeDocument.deleteMany({
        where: { id, workspaceId },
      });
      await bestEffortDeleteVector(workspaceId, `doc:${id}`);
      if (res.count === 0) {
        return NextResponse.json({ error: "Document not found." }, { status: 404 });
      }
    }

    return NextResponse.json({ ok: true });
  });
}
