// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLocalVectorStore,
  cosineSimilarity,
  createEmbedding,
  createLocalVectorStore,
  createPineconeVectorStore,
  createQdrantVectorStore,
  embedTextFallback,
  getVectorStoreConfigStatus,
  indexMemoryVector,
  semanticSearchMemories,
} from "@/lib/ai/vector-memory";

describe("vector-memory", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    clearLocalVectorStore();
    process.env = { ...originalEnv };
    delete process.env.QDRANT_URL;
    delete process.env.QDRANT_API_KEY;
    delete process.env.QDRANT_COLLECTION;
    delete process.env.PINECONE_INDEX_HOST;
    delete process.env.PINECONE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
    globalThis.fetch = originalFetch;
  });

  it("computes cosine similarity accurately and handles edge cases", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 5);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it("produces deterministic normalized fallback embeddings", () => {
    const a = embedTextFallback("B2B SaaS customer discovery interviews");
    const b = embedTextFallback("B2B SaaS customer discovery interviews");
    const c = embedTextFallback("Kubernetes container networking autoscaling");

    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 5);
    expect(cosineSimilarity(a, c)).toBeLessThan(0.5);
  });

  it("detects vector store configuration status from environment", () => {
    expect(getVectorStoreConfigStatus()).toMatchObject({
      backend: "local",
      configured: false,
      collection: null,
      hasApiKey: false,
    });

    process.env.QDRANT_URL = "http://localhost:6333";
    process.env.QDRANT_COLLECTION = "custom_memories";
    process.env.QDRANT_API_KEY = "q-secret";
    expect(getVectorStoreConfigStatus()).toEqual({
      backend: "qdrant",
      configured: true,
      collection: "custom_memories",
      hasApiKey: true,
    });

    delete process.env.QDRANT_URL;
    process.env.PINECONE_INDEX_HOST = "https://idx-123.svc.pinecone.io";
    process.env.PINECONE_API_KEY = "pc-secret";
    expect(getVectorStoreConfigStatus()).toEqual({
      backend: "pinecone",
      configured: true,
      collection: "https://idx-123.svc.pinecone.io",
      hasApiKey: true,
    });
  });

  it("enforces strict workspace isolation and ranking in local fallback store", async () => {
    const store = createLocalVectorStore();

    await indexMemoryVector({
      id: "m-ws1-pricing",
      workspaceId: "ws-1",
      text: "Enterprise annual pricing tiers with SOC2 compliance add-on",
      category: "STARTUP",
      store,
      embeddingOptions: { provider: "local_fallback" },
    });
    await indexMemoryVector({
      id: "m-ws1-design",
      workspaceId: "ws-1",
      text: "Minimalist obsidian gold brand identity palette",
      category: "PREFERENCE",
      store,
      embeddingOptions: { provider: "local_fallback" },
    });
    await indexMemoryVector({
      id: "m-ws2-pricing",
      workspaceId: "ws-2",
      text: "Secret competitor pricing tiers for workspace two",
      category: "STARTUP",
      store,
      embeddingOptions: { provider: "local_fallback" },
    });

    const results = await semanticSearchMemories({
      workspaceId: "ws-1",
      query: "pricing tiers SOC2",
      topK: 5,
      store,
      embeddingOptions: { provider: "local_fallback" },
    });

    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.every((r) => r.workspaceId === "ws-1")).toBe(true);
    expect(results[0].id).toBe("m-ws1-pricing");
    expect(results.some((r) => r.id === "m-ws2-pricing")).toBe(false);

    await store.deleteByIds("ws-1", ["m-ws1-pricing"]);
    const afterDelete = await semanticSearchMemories({
      workspaceId: "ws-1",
      query: "pricing tiers",
      category: "STARTUP",
      store,
      embeddingOptions: { provider: "local_fallback" },
    });
    expect(afterDelete).toHaveLength(0);
  });

  it("sends workspace-filtered REST payloads for Qdrant upsert, search, and delete", async () => {
    const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/points/search")) {
        return new Response(
          JSON.stringify({
            result: [
              {
                id: "q-1",
                score: 0.91,
                payload: { workspaceId: "ws-alpha", text: "ICP notes", category: "CUSTOMER" },
              },
              {
                id: "q-leak",
                score: 0.99,
                payload: { workspaceId: "ws-other", text: "Should be filtered out" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const qdrant = createQdrantVectorStore({
      url: "http://qdrant.local:6333/",
      apiKey: "test-key",
      collection: "cofounder_mem",
    });

    await qdrant.upsert([
      {
        id: "q-1",
        workspaceId: "ws-alpha",
        text: "ICP notes",
        vector: [0.1, 0.2, 0.3],
        metadata: { category: "CUSTOMER" },
      },
    ]);

    const upsertCall = fetchSpy.mock.calls[0];
    expect(upsertCall[0]).toBe(
      "http://qdrant.local:6333/collections/cofounder_mem/points?wait=true"
    );
    expect(upsertCall[1].headers["api-key"]).toBe("test-key");
    const upsertBody = JSON.parse(upsertCall[1].body);
    expect(upsertBody.points[0].payload.workspaceId).toBe("ws-alpha");

    const hits = await qdrant.search("ws-alpha", [0.1, 0.2, 0.3], {
      topK: 4,
      category: "CUSTOMER",
    });
    const searchBody = JSON.parse(fetchSpy.mock.calls[1][1].body);
    expect(searchBody.filter.must).toEqual([
      { key: "workspaceId", match: { value: "ws-alpha" } },
      { key: "category", match: { value: "CUSTOMER" } },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      id: "q-1",
      workspaceId: "ws-alpha",
      text: "ICP notes",
      backend: "qdrant",
    });

    await qdrant.deleteByIds("ws-alpha", ["q-1"]);
    const deleteBody = JSON.parse(fetchSpy.mock.calls[2][1].body);
    expect(deleteBody.filter.must).toEqual([
      { key: "workspaceId", match: { value: "ws-alpha" } },
      { has_id: ["q-1"] },
    ]);
  });

  it("uses workspaceId namespaces for Pinecone upsert, query, and delete", async () => {
    const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/query")) {
        return new Response(
          JSON.stringify({
            matches: [
              {
                id: "p-1",
                score: 0.88,
                metadata: { workspaceId: "ws-beta", text: "Launch checklist", category: "EXECUTION" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const pinecone = createPineconeVectorStore({
      indexHost: "https://my-idx.svc.pinecone.io/",
      apiKey: "pc-key",
    });

    await pinecone.upsert([
      {
        id: "p-1",
        workspaceId: "ws-beta",
        text: "Launch checklist",
        vector: [0.5, 0.5],
        metadata: { category: "EXECUTION" },
      },
    ]);

    const upsertCall = fetchSpy.mock.calls[0];
    expect(upsertCall[0]).toBe("https://my-idx.svc.pinecone.io/vectors/upsert");
    expect(upsertCall[1].headers["Api-Key"]).toBe("pc-key");
    expect(JSON.parse(upsertCall[1].body)).toMatchObject({
      namespace: "ws-beta",
      vectors: [
        {
          id: "p-1",
          values: [0.5, 0.5],
          metadata: { workspaceId: "ws-beta", text: "Launch checklist", category: "EXECUTION" },
        },
      ],
    });

    const matches = await pinecone.search("ws-beta", [0.5, 0.5], {
      topK: 3,
      category: "EXECUTION",
    });
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toMatchObject({
      namespace: "ws-beta",
      topK: 3,
      filter: { category: { $eq: "EXECUTION" } },
    });
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      id: "p-1",
      workspaceId: "ws-beta",
      text: "Launch checklist",
      backend: "pinecone",
    });

    await pinecone.deleteByIds("ws-beta", ["p-1"]);
    expect(JSON.parse(fetchSpy.mock.calls[2][1].body)).toEqual({
      namespace: "ws-beta",
      ids: ["p-1"],
    });
  });

  it("falls back to local embedding provider when no API keys exist", async () => {
    const res = await createEmbedding("Customer onboarding interviews");
    expect(res.provider).toBe("local_fallback");
    expect(res.vector.length).toBeGreaterThan(0);
  });
});
