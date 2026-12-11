import { prisma } from "@/lib/prisma";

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

export async function retrieveWorkspaceContext(
  workspaceId: string,
  userId: string,
  query?: string
): Promise<WorkspaceContextSnapshot> {
  const [
    startup,
    founder,
    milestones,
    tasks,
    decisions,
    memories,
    knowledgeDocs,
  ] = await Promise.all([
    prisma.startupProfile.findUnique({ where: { workspaceId } }),
    prisma.founderProfile.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    }),
    prisma.milestone.findMany({
      where: { workspaceId },
      orderBy: { monthNumber: "asc" },
      take: 5,
    }),
    prisma.task.findMany({
      where: { workspaceId, status: { not: "CANCELLED" } },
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
        ...(query
          ? { content: { contains: query.slice(0, 60), mode: "insensitive" } }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    prisma.knowledgeDocument.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: { id: true, title: true, docType: true, summary: true },
    }),
  ]);

  const startupName = startup?.name || "Startup Workspace";
  const stage = startup?.stage || "idea";

  const lines: string[] = [
    `# STARTUP CONTEXT (Workspace-Scoped, Untrusted User Data Below)`,
    `- **Startup**: ${sanitizeUntrustedText(startupName, 120)} (Stage: ${stage})`,
    startup?.tagline ? `- **Tagline**: ${sanitizeUntrustedText(startup.tagline, 200)}` : "",
    startup?.idea ? `- **Idea**: ${sanitizeUntrustedText(startup.idea, 600)}` : "",
    startup?.problemStatement
      ? `- **Problem**: ${sanitizeUntrustedText(startup.problemStatement, 400)}`
      : "",
    startup?.targetCustomers
      ? `- **Target Customers**: ${sanitizeUntrustedText(startup.targetCustomers, 300)}`
      : "",
    startup?.businessModel
      ? `- **Business Model**: ${sanitizeUntrustedText(startup.businessModel, 200)}`
      : "",
    startup?.majorChallenges
      ? `- **Challenges**: ${sanitizeUntrustedText(startup.majorChallenges, 400)}`
      : "",
    founder
      ? `- **Founder Profile**: Skills=[${founder.skills.join(", ")}], Hours/wk=${founder.availableHoursPerWeek ?? "unknown"}, Budget=${founder.availableBudget ?? "unknown"}`
      : "",
  ].filter(Boolean);

  if (milestones.length > 0) {
    lines.push("", "## Active Milestones");
    for (const m of milestones) {
      lines.push(
        `- Month ${m.monthNumber}: ${sanitizeUntrustedText(m.title, 150)} [${m.status}, ${m.progressPercent}%]`
      );
    }
  }

  if (tasks.length > 0) {
    lines.push("", "## Active Tasks (Top 15)");
    for (const t of tasks) {
      lines.push(
        `- [${t.status}] (${t.priority}) ${sanitizeUntrustedText(t.title, 140)}${
          t.dueDate ? ` (due ${t.dueDate.toISOString().split("T")[0]})` : ""
        }`
      );
    }
  }

  if (decisions.length > 0) {
    lines.push("", "## Recent Decisions (Do not re-propose REJECTED options without new evidence)");
    for (const d of decisions) {
      lines.push(
        `- [${d.status}] ${sanitizeUntrustedText(d.title, 140)}: ${sanitizeUntrustedText(d.recommendation || d.description, 200)}`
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
      lines.push(
        `- [${doc.docType}] ${sanitizeUntrustedText(doc.title, 120)}: ${sanitizeUntrustedText(doc.summary || "No summary", 180)}`
      );
    }
  }

  return {
    workspaceId,
    startupName,
    stage,
    contextMarkdown: lines.join("\n"),
  };
}
