import { createHash } from "node:crypto";

export type VectorStoreBackend = "qdrant" | "pinecone" | "local";

export type EmbeddingProvider = "gemini" | "openai" | "local_fallback";

export interface VectorStoreConfigStatus {
  backend: VectorStoreBackend;
  configured: boolean;
  collection: string | null;
  hasApiKey: boolean;
}

export interface VectorDocumentInput {
  id: string;
  workspaceId: string;
  text: string;
  metadata?: Record<string, string | number | boolean | null>;
  vector?: number[];
}

export interface VectorSearchResult {
  id: string;
  workspaceId: string;
  text: string;
  score: number;
  metadata: Record<string, string | number | boolean | null>;
  backend: VectorStoreBackend;
}

export interface EmbeddingAdapter {
  provider: EmbeddingProvider;
  embed(text: string): Promise<number[]>;
}

export interface VectorStoreAdapter {
  backend: VectorStoreBackend;
  upsert(docs: VectorDocumentInput[]): Promise<void>;
  search(
    workspaceId: string,
    queryVector: number[],
    options?: {
      topK?: number;
      minScore?: number;
      category?: string;
    }
  ): Promise<VectorSearchResult[]>;
  deleteByIds(workspaceId: string, ids: string[]): Promise<void>;
}

export const DEFAULT_EMBEDDING_DIMENSIONS = 64;
const DEFAULT_QDRANT_COLLECTION = "ai_cofounder_memories";

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "but",
  "not",
  "you",
  "all",
  "can",
  "has",
  "was",
  "were",
  "been",
  "with",
  "that",
  "this",
  "from",
  "your",
  "have",
  "will",
  "about",
  "into",
  "than",
  "then",
  "them",
  "they",
  "our",
  "out",
  "how",
  "what",
  "when",
  "where",
  "who",
]);

function normalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0 || !Number.isFinite(norm)) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

function hashToken(token: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/**
 * Pure TypeScript deterministic embedding fallback (L2-normalized hashed token + bigram vector).
 * Ensures semantic fallback search works in Demo Mode and unit tests without external API keys.
 */
export function embedTextFallback(
  text: string,
  dimensions = DEFAULT_EMBEDDING_DIMENSIONS
): number[] {
  const safeDims = Math.max(8, Math.min(2048, Math.floor(dimensions)));
  const vec = new Array<number>(safeDims).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const h = hashToken(tok);
    const idx = h % safeDims;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.0;

    if (i < tokens.length - 1) {
      const bigram = `${tok}_${tokens[i + 1]}`;
      const bh = hashToken(bigram, 0x811c9dc5 ^ 0x9e3779b9);
      const bIdx = bh % safeDims;
      const bSign = (bh & 1) === 0 ? 1 : -1;
      vec[bIdx] += bSign * 0.5;
    }
  }

  return normalizeVector(vec);
}

/**
 * Computes cosine similarity between two numeric vectors in [-1, 1].
 * Returns 0 on empty, mismatched, or zero-norm vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) return 0;
  return Number((dot / denom).toFixed(6));
}

export interface CreateEmbeddingOptions {
  provider?: "auto" | EmbeddingProvider;
  apiKey?: string;
  model?: string;
  dimensions?: number;
}

export function toDeterministicUuid(input: string): string {
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input
    )
  ) {
    return input.toLowerCase();
  }
  const hex = createHash("sha256").update(input, "utf8").digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function createEmbeddingAdapter(
  options: CreateEmbeddingOptions = {}
): EmbeddingAdapter {
  const preferred = options.provider ?? "auto";
  const dimensions = options.dimensions ?? DEFAULT_EMBEDDING_DIMENSIONS;
  const explicitKey = options.apiKey?.trim() || "";
  const looksLikeOpenAiKey = explicitKey.startsWith("sk-");

  const geminiKey =
    explicitKey &&
    (preferred === "gemini" || (preferred === "auto" && !looksLikeOpenAiKey))
      ? explicitKey
      : process.env.GEMINI_API_KEY?.trim() ||
        process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const openaiKey =
    explicitKey &&
    (preferred === "openai" || (preferred === "auto" && looksLikeOpenAiKey))
      ? explicitKey
      : process.env.OPENAI_API_KEY?.trim();

  if (preferred === "gemini" || (preferred === "auto" && geminiKey)) {
    if (geminiKey) {
      const model = options.model ?? "gemini-embedding-001";
      return {
        provider: "gemini",
        async embed(text: string): Promise<number[]> {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:embedContent`;
          const res = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": geminiKey,
            },
            body: JSON.stringify({
              content: { parts: [{ text }] },
            }),
          });
          if (!res.ok) {
            throw new Error(`Gemini embedding request failed (${res.status}).`);
          }
          const json = (await res.json()) as { embedding?: { values?: number[] } };
          const values = json.embedding?.values;
          if (!Array.isArray(values) || values.length === 0) {
            throw new Error("Gemini embedding response missing values.");
          }
          return values;
        },
      };
    }
  }

  if (preferred === "openai" || (preferred === "auto" && openaiKey)) {
    if (openaiKey) {
      const model = options.model ?? "text-embedding-3-small";
      return {
        provider: "openai",
        async embed(text: string): Promise<number[]> {
          const res = await fetch("https://api.openai.com/v1/embeddings", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model,
              input: text,
            }),
          });
          if (!res.ok) {
            throw new Error(`OpenAI embedding request failed (${res.status}).`);
          }
          const json = (await res.json()) as {
            data?: Array<{ embedding?: number[] }>;
          };
          const values = json.data?.[0]?.embedding;
          if (!Array.isArray(values) || values.length === 0) {
            throw new Error("OpenAI embedding response missing values.");
          }
          return values;
        },
      };
    }
  }

  return {
    provider: "local_fallback",
    async embed(text: string): Promise<number[]> {
      return embedTextFallback(text, dimensions);
    },
  };
}

export async function createEmbedding(
  text: string,
  options: CreateEmbeddingOptions = {}
): Promise<{ vector: number[]; provider: EmbeddingProvider }> {
  const adapter = createEmbeddingAdapter(options);
  const vector = await adapter.embed(text);
  return { vector, provider: adapter.provider };
}

export function getVectorStoreConfigStatus(): VectorStoreConfigStatus {
  const qdrantUrl = process.env.QDRANT_URL?.trim();
  if (qdrantUrl) {
    return {
      backend: "qdrant",
      configured: true,
      collection: process.env.QDRANT_COLLECTION?.trim() || DEFAULT_QDRANT_COLLECTION,
      hasApiKey: Boolean(process.env.QDRANT_API_KEY?.trim()),
    };
  }

  const pineconeHost = process.env.PINECONE_INDEX_HOST?.trim();
  const pineconeApiKey = process.env.PINECONE_API_KEY?.trim();
  if (pineconeHost && pineconeApiKey) {
    return {
      backend: "pinecone",
      configured: true,
      collection: pineconeHost,
      hasApiKey: true,
    };
  }

  return {
    backend: "local",
    configured: false,
    collection: null,
    hasApiKey: false,
  };
}

interface StoredLocalVector {
  id: string;
  workspaceId: string;
  text: string;
  vector: number[];
  metadata: Record<string, string | number | boolean | null>;
}

const localStoreByWorkspace = new Map<string, Map<string, StoredLocalVector>>();

export function clearLocalVectorStore(workspaceId?: string): void {
  if (workspaceId) {
    localStoreByWorkspace.delete(workspaceId);
  } else {
    localStoreByWorkspace.clear();
  }
}

export function createLocalVectorStore(): VectorStoreAdapter {
  return {
    backend: "local",
    async upsert(docs: VectorDocumentInput[]): Promise<void> {
      for (const doc of docs) {
        if (!doc.workspaceId) {
          throw new Error("workspaceId is required for vector upsert.");
        }
        let bucket = localStoreByWorkspace.get(doc.workspaceId);
        if (!bucket) {
          bucket = new Map();
          localStoreByWorkspace.set(doc.workspaceId, bucket);
        }
        const vector = doc.vector ?? embedTextFallback(doc.text);
        bucket.set(doc.id, {
          id: doc.id,
          workspaceId: doc.workspaceId,
          text: doc.text,
          vector,
          metadata: doc.metadata ?? {},
        });
      }
    },
    async search(workspaceId, queryVector, options = {}) {
      const bucket = localStoreByWorkspace.get(workspaceId);
      if (!bucket) return [];

      const topK = options.topK ?? 8;
      const minScore = options.minScore ?? -1;

      const scored: VectorSearchResult[] = [];
      for (const item of bucket.values()) {
        if (options.category && item.metadata.category !== options.category) {
          continue;
        }
        const score = cosineSimilarity(queryVector, item.vector);
        if (score >= minScore) {
          scored.push({
            id: item.id,
            workspaceId: item.workspaceId,
            text: item.text,
            score,
            metadata: item.metadata,
            backend: "local",
          });
        }
      }

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    },
    async deleteByIds(workspaceId, ids) {
      const bucket = localStoreByWorkspace.get(workspaceId);
      if (!bucket) return;
      for (const id of ids) {
        bucket.delete(id);
      }
    },
  };
}

export interface QdrantConfig {
  url: string;
  apiKey?: string;
  collection?: string;
}

export function createQdrantVectorStore(config: QdrantConfig): VectorStoreAdapter {
  const baseUrl = config.url.replace(/\/+$/, "");
  const collection = config.collection?.trim() || DEFAULT_QDRANT_COLLECTION;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(config.apiKey ? { "api-key": config.apiKey } : {}),
  };

  return {
    backend: "qdrant",
    async upsert(docs: VectorDocumentInput[]): Promise<void> {
      if (docs.length === 0) return;
      const points = docs.map((doc) => {
        if (!doc.workspaceId) {
          throw new Error("workspaceId is required for Qdrant vector upsert.");
        }
        return {
          id: doc.id,
          vector: doc.vector ?? embedTextFallback(doc.text),
          payload: {
            ...(doc.metadata ?? {}),
            workspaceId: doc.workspaceId,
            text: doc.text,
          },
        };
      });

      const res = await fetch(
        `${baseUrl}/collections/${encodeURIComponent(collection)}/points?wait=true`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({ points }),
        }
      );
      if (!res.ok) {
        throw new Error(`Qdrant upsert failed (${res.status}).`);
      }
    },
    async search(workspaceId, queryVector, options = {}) {
      const must: Array<Record<string, unknown>> = [
        { key: "workspaceId", match: { value: workspaceId } },
      ];
      if (options.category) {
        must.push({ key: "category", match: { value: options.category } });
      }

      const res = await fetch(
        `${baseUrl}/collections/${encodeURIComponent(collection)}/points/search`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            vector: queryVector,
            limit: options.topK ?? 8,
            with_payload: true,
            ...(options.minScore !== undefined ? { score_threshold: options.minScore } : {}),
            filter: { must },
          }),
        }
      );
      if (!res.ok) {
        throw new Error(`Qdrant search failed (${res.status}).`);
      }

      const data = (await res.json()) as {
        result?: Array<{
          id: string | number;
          score: number;
          payload?: Record<string, unknown>;
        }>;
      };

      return (data.result ?? [])
        .filter((item) => item.payload?.workspaceId === workspaceId)
        .map((item) => {
          const payload = item.payload ?? {};
          const { text, workspaceId: wsId, ...rest } = payload;
          void wsId;
          return {
            id: String(item.id),
            workspaceId,
            text: typeof text === "string" ? text : "",
            score: item.score,
            metadata: rest as Record<string, string | number | boolean | null>,
            backend: "qdrant" as const,
          };
        });
    },
    async deleteByIds(workspaceId, ids) {
      if (ids.length === 0) return;
      const res = await fetch(
        `${baseUrl}/collections/${encodeURIComponent(collection)}/points/delete?wait=true`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            filter: {
              must: [
                { key: "workspaceId", match: { value: workspaceId } },
                { has_id: ids },
              ],
            },
          }),
        }
      );
      if (!res.ok) {
        throw new Error(`Qdrant delete failed (${res.status}).`);
      }
    },
  };
}

export interface PineconeConfig {
  indexHost: string;
  apiKey: string;
}

export function createPineconeVectorStore(config: PineconeConfig): VectorStoreAdapter {
  const host = config.indexHost.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Api-Key": config.apiKey,
  };

  return {
    backend: "pinecone",
    async upsert(docs: VectorDocumentInput[]): Promise<void> {
      if (docs.length === 0) return;

      // Group strictly by workspaceId so each workspace stays isolated in its own namespace
      const byWorkspace = new Map<string, VectorDocumentInput[]>();
      for (const doc of docs) {
        if (!doc.workspaceId) {
          throw new Error("workspaceId is required for Pinecone vector upsert.");
        }
        const list = byWorkspace.get(doc.workspaceId) ?? [];
        list.push(doc);
        byWorkspace.set(doc.workspaceId, list);
      }

      for (const [workspaceId, wsDocs] of byWorkspace.entries()) {
        const res = await fetch(`${host}/vectors/upsert`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            namespace: workspaceId,
            vectors: wsDocs.map((doc) => ({
              id: doc.id,
              values: doc.vector ?? embedTextFallback(doc.text),
              metadata: {
                ...(doc.metadata ?? {}),
                workspaceId,
                text: doc.text,
              },
            })),
          }),
        });
        if (!res.ok) {
          throw new Error(`Pinecone upsert failed (${res.status}).`);
        }
      }
    },
    async search(workspaceId, queryVector, options = {}) {
      const res = await fetch(`${host}/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          namespace: workspaceId,
          vector: queryVector,
          topK: options.topK ?? 8,
          includeMetadata: true,
          ...(options.category
            ? { filter: { category: { $eq: options.category } } }
            : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`Pinecone query failed (${res.status}).`);
      }

      const data = (await res.json()) as {
        matches?: Array<{
          id: string;
          score?: number;
          metadata?: Record<string, unknown>;
        }>;
      };

      const minScore = options.minScore ?? -1;
      return (data.matches ?? [])
        .filter((match) => (match.score ?? 0) >= minScore)
        .map((match) => {
          const meta = match.metadata ?? {};
          const { text, workspaceId: wsId, ...rest } = meta;
          void wsId;
          return {
            id: match.id,
            workspaceId,
            text: typeof text === "string" ? text : "",
            score: match.score ?? 0,
            metadata: rest as Record<string, string | number | boolean | null>,
            backend: "pinecone" as const,
          };
        });
    },
    async deleteByIds(workspaceId, ids) {
      if (ids.length === 0) return;
      const res = await fetch(`${host}/vectors/delete`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          namespace: workspaceId,
          ids,
        }),
      });
      if (!res.ok) {
        throw new Error(`Pinecone delete failed (${res.status}).`);
      }
    },
  };
}

export function getVectorStore(): VectorStoreAdapter {
  const status = getVectorStoreConfigStatus();
  if (status.backend === "qdrant" && process.env.QDRANT_URL?.trim()) {
    return createQdrantVectorStore({
      url: process.env.QDRANT_URL.trim(),
      apiKey: process.env.QDRANT_API_KEY?.trim(),
      collection: status.collection ?? DEFAULT_QDRANT_COLLECTION,
    });
  }
  if (
    status.backend === "pinecone" &&
    process.env.PINECONE_INDEX_HOST?.trim() &&
    process.env.PINECONE_API_KEY?.trim()
  ) {
    return createPineconeVectorStore({
      indexHost: process.env.PINECONE_INDEX_HOST.trim(),
      apiKey: process.env.PINECONE_API_KEY.trim(),
    });
  }
  return createLocalVectorStore();
}

export async function indexMemoryVector(params: {
  id: string;
  workspaceId: string;
  text: string;
  category?: string;
  metadata?: Record<string, string | number | boolean | null>;
  store?: VectorStoreAdapter;
  embeddingOptions?: CreateEmbeddingOptions;
}): Promise<{ backend: VectorStoreBackend; provider: EmbeddingProvider }> {
  const store = params.store ?? getVectorStore();
  const { vector, provider } = await createEmbedding(
    params.text,
    params.embeddingOptions
  );
  const storeId =
    store.backend === "qdrant" ? toDeterministicUuid(params.id) : params.id;
  await store.upsert([
    {
      id: storeId,
      workspaceId: params.workspaceId,
      text: params.text,
      vector,
      metadata: {
        ...(params.metadata ?? {}),
        sourceId: params.id,
        ...(params.category ? { category: params.category } : {}),
      },
    },
  ]);
  return { backend: store.backend, provider };
}

export async function semanticSearchMemories(params: {
  workspaceId: string;
  query: string;
  topK?: number;
  minScore?: number;
  category?: string;
  store?: VectorStoreAdapter;
  embeddingOptions?: CreateEmbeddingOptions;
}): Promise<VectorSearchResult[]> {
  const store = params.store ?? getVectorStore();
  const { vector } = await createEmbedding(params.query, params.embeddingOptions);
  return store.search(params.workspaceId, vector, {
    topK: params.topK,
    minScore: params.minScore,
    category: params.category,
  });
}
