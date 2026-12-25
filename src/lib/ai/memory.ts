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

export {
  clearLocalVectorStore,
  cosineSimilarity,
  createEmbedding,
  createEmbeddingAdapter,
  createLocalVectorStore,
  createPineconeVectorStore,
  createQdrantVectorStore,
  embedTextFallback,
  getVectorStore,
  getVectorStoreConfigStatus,
  indexMemoryVector,
  semanticSearchMemories,
  type CreateEmbeddingOptions,
  type EmbeddingAdapter,
  type EmbeddingProvider,
  type VectorDocumentInput,
  type VectorSearchResult,
  type VectorStoreAdapter,
  type VectorStoreBackend,
  type VectorStoreConfigStatus,
} from "@/lib/ai/vector-memory";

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
