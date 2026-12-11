import { ConfidenceLevel, MemoryCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function createWorkspaceMemory(params: {
  workspaceId: string;
  category: MemoryCategory;
  content: string;
  sourceType?: string;
  sourceRef?: string;
  confidence?: ConfidenceLevel;
}) {
  return prisma.memory.create({
    data: {
      workspaceId: params.workspaceId,
      category: params.category,
      content: params.content.trim(),
      sourceType: params.sourceType ?? "ai",
      sourceRef: params.sourceRef ?? null,
      confidence: params.confidence ?? ConfidenceLevel.HYPOTHESIS,
    },
  });
}

export async function searchWorkspaceMemories(
  workspaceId: string,
  options?: { category?: MemoryCategory; query?: string; includeArchived?: boolean }
) {
  return prisma.memory.findMany({
    where: {
      workspaceId,
      ...(options?.includeArchived ? {} : { isArchived: false }),
      ...(options?.category ? { category: options.category } : {}),
      ...(options?.query
        ? { content: { contains: options.query, mode: "insensitive" } }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
}
