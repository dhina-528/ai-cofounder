import { prisma } from "@/lib/prisma";
import { semanticSearchMemories } from "@/lib/ai/vector-memory";

export interface WorkspaceContextSnapshot {
  workspaceId: string;
  startupName: string;
  stage: string;
  contextMarkdown: string;
}

export function sanitizeUntrustedText(text: string | null | undefined, maxLen = 1500): string {
  if (!text) return "";
  return text
    .replace(/<\/?(system|instruction|prompt)[^>]*>/gi, "")
    .slice(0, maxLen)
    .trim();
}

const MEMORY_LIMIT = 12;

const MEMORY_STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "have", "has",
  "will", "would", "could", "should", "what", "when", "where", "which", "who",
  "how", "why", "can", "are", "was", "were", "been", "being", "but", "not",
  "our", "their", "them", "they", "into", "about", "more", "some", "any",
  "all", "also", "just", "than", "then", "there", "here", "does", "did",
  "you", "its", "out", "over", "now", "need", "want", "make", "like", "help",
]);

function extractMemoryKeywords(query?: string): string[] {
  if (!query) return [];
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const token of query.toLowerCase().split(/[^a-z0-9]+/)) {
    if (token.length < 3 || MEMORY_STOPWORDS.has(token) || seen.has(token)) {
      continue;
    }
    seen.add(token);
    keywords.push(token);
    if (keywords.length >= 8) break;
  }
  return keywords;
}

export async function retrieveWorkspaceContext(
  workspaceId: string,
  userId: string,
  query?: string
): Promise<WorkspaceContextSnapshot> {
  const keywords = extractMemoryKeywords(query);
  const [
    workspace,
    startup,
    founder,
    orgKnowledge,
    milestones,
    tasks,
    decisions,
    matchedMemories,
    knowledgeDocs,
  ] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { name: true, tagline: true, description: true, targetMarket: true, stage: true },
    }),
    prisma.startupProfile.findUnique({ where: { workspaceId } }),
    prisma.founderProfile.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    }),
    prisma.orgKnowledge.findUnique({ where: { workspaceId } }),
    prisma.milestone.findMany({
      where: { workspaceId },
      orderBy: { month: "asc" },
      take: 5,
    }),
    prisma.task.findMany({
      where: {
        workspaceId,
        status: { notIn: ["cancelled", "CANCELLED"] },
      },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
      take: 15,
    }),
    prisma.decision.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.memory.findMany({
      where: {
        workspaceId,
        isArchived: false,
        ...(keywords.length > 0
          ? {
              OR: keywords.map((kw) => ({
                content: { contains: kw, mode: "insensitive" as const },
              })),
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: MEMORY_LIMIT,
    }),
    prisma.knowledgeDocument.findMany({
      where: {
        workspaceId,
        ...(keywords.length > 0
          ? {
              OR: keywords.flatMap((kw) => [
                { title: { contains: kw, mode: "insensitive" as const } },
                { content: { contains: kw, mode: "insensitive" as const } },
              ]),
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: { id: true, title: true, docType: true, summary: true, content: true },
    }),
  ]);

  let memories = matchedMemories;
  if (keywords.length > 0 && memories.length < MEMORY_LIMIT) {
    const existingIds = memories.map((m) => m.id);
    const fallbackMemories = await prisma.memory.findMany({
      where: {
        workspaceId,
        isArchived: false,
        ...(existingIds.length > 0 ? { id: { notIn: existingIds } } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: MEMORY_LIMIT - memories.length,
    });
    fallbackMemories.sort((a, b) => {
      const aConfirmed = a.confidence === "CONFIRMED" ? 0 : 1;
      const bConfirmed = b.confidence === "CONFIRMED" ? 0 : 1;
      return aConfirmed - bConfirmed;
    });
    memories = [...memories, ...fallbackMemories].slice(0, MEMORY_LIMIT);
  }

  const startupName = startup?.name || workspace?.name || "Startup Workspace";
  const stage = startup?.stage || workspace?.stage || "ideation";
  const tagline = startup?.tagline || workspace?.tagline || "";
  const targetCustomers = startup?.targetCustomers || workspace?.targetMarket || "";
  const descriptionOrIdea = startup?.idea || workspace?.description || "";

  const healthJson =
    startup?.healthBreakdownJson &&
    typeof startup.healthBreakdownJson === "object" &&
    !Array.isArray(startup.healthBreakdownJson)
      ? (startup.healthBreakdownJson as Record<string, unknown>)
      : null;
  const projectLinks =
    healthJson?.projectLinks &&
    typeof healthJson.projectLinks === "object" &&
    !Array.isArray(healthJson.projectLinks)
      ? (healthJson.projectLinks as Record<string, unknown>)
      : null;
  const monitorSnap =
    healthJson?.monitoringSnapshot &&
    typeof healthJson.monitoringSnapshot === "object" &&
    !Array.isArray(healthJson.monitoringSnapshot)
      ? (healthJson.monitoringSnapshot as Record<string, unknown>)
      : null;

  const lines: string[] = [
    `# STARTUP CONTEXT (Workspace-Scoped, Untrusted User Data Below)`,
    `- **Startup**: ${sanitizeUntrustedText(startupName, 120)} (Stage: ${stage})`,
    tagline ? `- **Tagline**: ${sanitizeUntrustedText(tagline, 200)}` : "",
    descriptionOrIdea ? `- **Idea**: ${sanitizeUntrustedText(descriptionOrIdea, 600)}` : "",
    startup?.problemStatement
      ? `- **Problem**: ${sanitizeUntrustedText(startup.problemStatement, 400)}`
      : "",
    targetCustomers
      ? `- **Target Customers**: ${sanitizeUntrustedText(targetCustomers, 300)}`
      : "",
    startup?.businessModel
      ? `- **Business Model**: ${sanitizeUntrustedText(startup.businessModel, 200)}`
      : "",
    startup?.majorChallenges
      ? `- **Challenges**: ${sanitizeUntrustedText(startup.majorChallenges, 400)}`
      : "",
    orgKnowledge?.valueProposition
      ? `- **Value Proposition**: ${sanitizeUntrustedText(orgKnowledge.valueProposition, 300)}`
      : "",
    founder
      ? `- **Founder Profile**: Skills=[${founder.skills.join(", ")}], Hours/wk=${founder.availableHoursPerWeek ?? "unknown"}, Budget=${founder.availableBudget ?? "unknown"}`
      : "",
    projectLinks?.websiteUrl
      ? `- **Website URL**: ${sanitizeUntrustedText(String(projectLinks.websiteUrl), 200)}`
      : "",
    projectLinks?.githubRepoUrl
      ? `- **GitHub Repo**: ${sanitizeUntrustedText(String(projectLinks.githubRepoUrl), 200)}`
      : "",
    projectLinks?.demoUrl
      ? `- **Product / Demo URL**: ${sanitizeUntrustedText(String(projectLinks.demoUrl), 200)}`
      : "",
    projectLinks?.docsUrl
      ? `- **Docs / Deck URL**: ${sanitizeUntrustedText(String(projectLinks.docsUrl), 200)}`
      : "",
    monitorSnap?.summary
      ? `- **Live Project Monitor (${String(monitorSnap.overallStatus ?? "checked")})**: ${sanitizeUntrustedText(String(monitorSnap.summary), 300)}`
      : "",
  ].filter(Boolean);

  if (milestones.length > 0) {
    lines.push("", "## Active Milestones");
    for (const m of milestones) {
      lines.push(
        `- Month ${m.month}: ${sanitizeUntrustedText(m.title, 150)} [${m.status}, ${m.progressPercent}%]`
      );
    }
  }

  if (tasks.length > 0) {
    lines.push("", "## Active Tasks (Top 15)");
    for (const t of tasks) {
      lines.push(
        `- [${t.status}] (${t.priority}) ${sanitizeUntrustedText(t.title, 140)}${
          t.dueDate ? ` (due ${sanitizeUntrustedText(t.dueDate, 40)})` : ""
        }`
      );
    }
  }

  if (decisions.length > 0) {
    lines.push("", "## Recent Decisions (Do not re-propose REJECTED options without new evidence)");
    for (const d of decisions) {
      lines.push(
        `- [${d.status}] ${sanitizeUntrustedText(d.title, 140)}: ${sanitizeUntrustedText(
          d.recommendation || d.description,
          200
        )}`
      );
    }
  }

  if (memories.length > 0) {
    lines.push("", "## Workspace Memory");
    for (const mem of memories) {
      lines.push(
        `- (${mem.category} | ${mem.confidence}) ${sanitizeUntrustedText(mem.content, 240)}`
      );
    }
  }

  if (knowledgeDocs.length > 0) {
    lines.push("", "## Knowledge Documents");
    for (const doc of knowledgeDocs) {
      const excerpt = doc.summary || doc.content.slice(0, 260);
      lines.push(
        `- [${doc.docType}] ${sanitizeUntrustedText(doc.title, 120)}: ${sanitizeUntrustedText(
          excerpt,
          260
        )}`
      );
    }
  }

  // Augment lexical retrieval with semantic vector hits when a query is present
  if (query?.trim()) {
    try {
      const semanticHits = await semanticSearchMemories({
        workspaceId,
        query: query.trim(),
        topK: 5,
        minScore: 0.2,
      });
      if (semanticHits.length > 0) {
        const seenContent = new Set(memories.map((m) => m.content.trim().toLowerCase()));
        const uniqueHits = semanticHits.filter(
          (hit) => hit.text.trim() && !seenContent.has(hit.text.trim().toLowerCase())
        );
        if (uniqueHits.length > 0) {
          lines.push("", "## Semantic Vector Memory Matches");
          for (const hit of uniqueHits.slice(0, 5)) {
            lines.push(
              `- (${hit.backend}, score ${hit.score.toFixed(2)}) ${sanitizeUntrustedText(
                hit.text,
                240
              )}`
            );
          }
        }
      }
    } catch {
      // Semantic vector search is best-effort and must never break prompt construction.
    }
  }

  return {
    workspaceId,
    startupName,
    stage,
    contextMarkdown: lines.join("\n"),
  };
}
