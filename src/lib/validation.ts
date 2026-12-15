import { z } from "zod";

export const startupStageEnum = z.enum([
  "ideation",
  "validation",
  "mvp",
  "launch",
  "growth",
]);

export const taskStatusEnum = z.enum(["todo", "in_progress", "completed"]);
export const taskPriorityEnum = z.enum(["urgent", "high", "medium", "low"]);
export const taskCategoryEnum = z.enum([
  "product",
  "validation",
  "marketing",
  "tech",
  "fundraising",
]);

export const milestoneStatusEnum = z.enum([
  "planned",
  "in_progress",
  "completed",
  "delayed",
]);

export const artifactCategoryEnum = z.enum([
  "strategy",
  "discovery",
  "growth",
  "architecture",
  "legal_ops",
]);

export const artifactFormatEnum = z.enum(["markdown", "checklist", "json", "svg"]);

export const agentDepartmentEnum = z.enum([
  "strategy",
  "validation",
  "growth",
  "product",
]);

export const routineActionTypeEnum = z.enum([
  "triage_briefing",
  "interview_generator",
  "competitive_sweep",
  "outbound_sequence",
  "scope_reduction",
  "launch_playbook",
]);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
  role: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
  password: z.string().min(1, "Password is required").max(128),
});

export const onboardingSchema = z.object({
  name: z.string().trim().min(1, "Startup name is required").max(120),
  tagline: z.string().trim().min(1, "Tagline is required").max(240),
  description: z.string().trim().max(2000).default(""),
  targetAudience: z.string().trim().min(1, "Target audience is required").max(300),
  monetization: z.string().trim().max(300).default(""),
  currentStage: startupStageEnum,
  primaryGoal90Days: z
    .string()
    .trim()
    .min(1, "Primary 90-day goal is required")
    .max(500),
  biggestChallenge: z.string().trim().max(500).default(""),
});

export const startupFinancialsSchema = z.object({
  cashOnHand: z.number().min(0).max(1_000_000_000),
  monthlyBurn: z.number().min(0).max(100_000_000),
  monthlyRevenue: z.number().min(0).max(1_000_000_000),
  monthlyGrowthPercent: z.number().min(0).max(10000),
});

export const workspaceUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  tagline: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(2000).optional(),
  targetMarket: z.string().trim().min(1).max(300).optional(),
  stage: startupStageEnum.optional(),
  currentWeeklyGoal: z.string().trim().max(500).optional(),
  founderName: z.string().trim().max(100).optional(),
  founderRole: z.string().trim().max(100).optional(),
  interviewsCompleted: z.number().int().min(0).max(100000).optional(),
  waitlistCount: z.number().int().min(0).max(10000000).optional(),
  financials: startupFinancialsSchema.optional(),
});

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().trim().max(2000).optional(),
  milestoneId: z.string().trim().max(100).optional().nullable(),
  status: taskStatusEnum.default("todo"),
  priority: taskPriorityEnum.default("medium"),
  category: taskCategoryEnum.default("product"),
  dueDate: z.string().trim().min(1).max(60).default("This Week"),
  estimatedHours: z.number().min(0).max(1000).optional(),
  aiCoFounderTip: z.string().trim().max(1000).optional(),
  assignedTo: z.string().trim().max(100).optional(),
  dependsOnTaskIds: z.array(z.string().trim().max(100)).max(20).optional(),
});

export const taskUpdateSchema = taskCreateSchema.partial();

export const blockerCreateSchema = z.object({
  title: z.string().trim().min(1, "Blocker title is required").max(200),
  severity: z.enum(["low", "medium", "high"]).default("medium"),
  suggestedAction: z.string().trim().max(500).default(""),
});

export const blockerUpdateSchema = z.object({
  title: z.string().trim().min(1, "Blocker title is required").max(200).optional(),
  severity: z.enum(["low", "medium", "high"]).optional(),
  suggestedAction: z.string().trim().max(500).optional(),
  resolved: z.boolean().optional(),
});

export const deliverableSchema = z.object({
  milestoneId: z.string().trim().min(1).max(100).optional(),
  deliverable: z.string().trim().min(1, "Deliverable text is required").max(300),
});

export const artifactCreateSchema = z.object({
  title: z.string().trim().min(1, "Artifact title is required").max(200),
  subtitle: z.string().trim().max(300).optional(),
  category: artifactCategoryEnum,
  authorAgentId: z.string().trim().min(1).max(100),
  authorAgentName: z.string().trim().min(1).max(100),
  authorAvatar: z.string().trim().min(1).max(16).default("⚡"),
  format: artifactFormatEnum.default("markdown"),
  content: z.string().trim().min(1, "Artifact content is required").max(100000),
  summary: z.string().trim().min(1, "Artifact summary is required").max(1000),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  isPinned: z.boolean().optional(),
});

export const agentCreateSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(80),
  role: z.string().trim().min(1, "Role is required").max(160),
  department: agentDepartmentEnum,
  avatar: z.string().trim().min(1).max(16).default("🤖"),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code")
    .default("#06B6D4"),
  model: z.string().trim().min(1).max(100),
  enabled: z.boolean().default(true),
  schedule: z.string().trim().min(1).max(100),
  skills: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  systemPrompt: z.string().trim().min(1).max(4000),
  routines: z
    .array(
      z.object({
        id: z.string().trim().max(100).optional(),
        name: z.string().trim().min(1).max(160),
        description: z.string().trim().max(1000).default(""),
        schedule: z.string().trim().min(1).max(100),
        actionType: routineActionTypeEnum,
      })
    )
    .max(10)
    .default([]),
});

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "A non-empty message is required.").max(8000),
  threadId: z.string().trim().max(100).optional(),
  workspaceId: z.string().trim().max(100).optional(),
  agentId: z.string().trim().max(100).optional(),
  agentName: z.string().trim().max(100).optional(),
  agentRole: z.string().trim().max(160).optional(),
  projectName: z.string().trim().max(120).optional(),
  targetMarket: z.string().trim().max(300).optional(),
  stage: z.string().trim().max(40).optional(),
  systemPrompt: z.string().trim().max(4000).optional(),
  preferredProvider: z
    .enum(["google", "gemini", "openai", "anthropic", "local_heuristic", "auto"])
    .optional(),
  stream: z.boolean().optional(),
  history: z
    .array(
      z.object({
        sender: z.enum(["user", "ai"]),
        text: z.string().trim().min(1).max(8000),
      })
    )
    .max(30)
    .optional(),
});

export const localImportSchema = z.object({
  project: z.object({
    name: z.string().trim().min(1).max(120),
    tagline: z.string().trim().max(240).default(""),
    description: z.string().trim().max(2000).optional(),
    targetMarket: z.string().trim().max(300).default(""),
    stage: startupStageEnum.default("ideation"),
    currentWeeklyGoal: z.string().trim().max(500).default(""),
    founder: z
      .object({
        name: z.string().trim().max(100).default(""),
        role: z.string().trim().max(100).default("Founder"),
      })
      .optional(),
    metrics: z
      .object({
        interviewsCompleted: z.number().int().min(0).max(100000).default(0),
        waitlistCount: z.number().int().min(0).max(10000000).default(0),
        mvpProgress: z.number().int().min(0).max(100).default(0),
        tasksRemainingThisWeek: z.number().int().min(0).max(10000).default(0),
      })
      .optional(),
    blockers: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          severity: z.enum(["low", "medium", "high"]).default("medium"),
          suggestedAction: z.string().trim().max(500).default(""),
        })
      )
      .max(50)
      .optional(),
  }),
  milestones: z
    .array(
      z.object({
        id: z.string().trim().max(100).optional(),
        month: z.number().int().min(1).max(12),
        monthName: z.string().trim().min(1).max(100),
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(2000).default(""),
        targetDate: z.string().trim().max(60).default(""),
        status: milestoneStatusEnum.default("planned"),
        progressPercent: z.number().int().min(0).max(100).default(0),
        keyDeliverables: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
        metricTarget: z.string().trim().max(300).optional(),
      })
    )
    .max(24)
    .optional(),
  tasks: z.array(taskCreateSchema).max(500).optional(),
  artifacts: z.array(artifactCreateSchema).max(200).optional(),
  onboardingData: onboardingSchema.optional().nullable(),
});

export const discordWebhookUrlSchema = z
  .string()
  .trim()
  .url("Valid HTTPS Discord webhook URL is required")
  .refine((val) => {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== "https:") return false;
      if (parsed.username || parsed.password) return false;
      const host = parsed.hostname.toLowerCase();
      if (host !== "discord.com" && host !== "discordapp.com") return false;
      return /^\/api\/webhooks\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(parsed.pathname);
    } catch {
      return false;
    }
  }, "Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL");

export const routineRunSchema = z.object({
  agentId: z.string().trim().min(1, "Agent ID is required").max(100),
  routineId: z.string().trim().min(1, "Routine ID is required").max(100),
  preferredProvider: z
    .enum(["google", "gemini", "openai", "anthropic", "local_heuristic", "auto"])
    .optional(),
  autoApprove: z.boolean().optional(),
});

export const skillRunSchema = z.object({
  skillId: z.string().trim().min(1, "Skill ID is required").max(100),
  agentId: z.string().trim().max(100).optional(),
  instructionsOverride: z.string().trim().max(4000).optional(),
  preferredProvider: z
    .enum(["google", "gemini", "openai", "anthropic", "local_heuristic", "auto"])
    .optional(),
});

export const intelligenceGenerateSchema = z.object({
  preferredProvider: z
    .enum(["google", "gemini", "openai", "anthropic", "local_heuristic", "auto"])
    .optional(),
  focusArea: z.string().trim().max(500).optional(),
});

export const pendingActionResolveSchema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(1000).optional(),
});

export const channelTestSchema = z.object({
  channel: z.enum(["telegram", "discord"]),
  message: z.string().trim().min(1).max(2000).optional(),
  telegramBotToken: z.string().trim().max(300).optional(),
  telegramChatId: z.string().trim().max(100).optional(),
  discordWebhookUrl: discordWebhookUrlSchema.optional(),
});
