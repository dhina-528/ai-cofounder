// @vitest-environment node
import { describe, it, expect } from "vitest";
import { escapeCsvCell, buildTasksCsv, type CsvTaskRow } from "@/lib/csv";
import {
  registerSchema,
  onboardingSchema,
  chatRequestSchema,
  agentCreateSchema,
  localImportSchema,
} from "@/lib/validation";

describe("CSV escaping & formula injection protection", () => {
  it("wraps normal values in double quotes and handles null/undefined", () => {
    expect(escapeCsvCell("Launch MVP")).toBe('"Launch MVP"');
    expect(escapeCsvCell(42)).toBe('"42"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
  });

  it("neutralizes leading formula prefixes (=, +, -, @, \\t, \\r)", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe('"\'=CMD(\'calc\')"');
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe('"\'+SUM(A1:A2)"');
    expect(escapeCsvCell("-1+1")).toBe('"\'-1+1"');
    expect(escapeCsvCell("@SUM(1,2)")).toBe('"\'@SUM(1,2)"');
    expect(escapeCsvCell("\t=1+1")).toBe('"\'\t=1+1"');
    expect(escapeCsvCell("\r=1+1")).toBe('"\'\r=1+1"');
  });

  it("neutralizes leading-space padded formulas", () => {
    expect(escapeCsvCell("   =HYPERLINK(\"http://evil.example\")")).toBe(
      '"\'   =HYPERLINK(""http://evil.example"")"'
    );
    expect(escapeCsvCell("  +2+2")).toBe('"\'  +2+2"');
    expect(escapeCsvCell(" \t-cmd")).toBe('"\' \t-cmd"');
    expect(escapeCsvCell("  @evil")).toBe('"\'  @evil"');
  });

  it("escapes double quotes and preserves embedded newlines", () => {
    expect(escapeCsvCell('She said "ship it"')).toBe('"She said ""ship it"""');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell('=IMPORTXML("http://x")')).toBe(
      '"\'=IMPORTXML(""http://x"")"'
    );
  });

  it("builds a properly formatted and neutralized task CSV", () => {
    const rows: CsvTaskRow[] = [
      {
        title: '=WEBSERVICE("https://evil.test")',
        description: 'Validate "core" workflow\nwith users',
        priority: "urgent",
        category: "validation",
        status: "todo",
        milestoneId: "m-1",
      },
      {
        title: "  +1+cmd",
        description: undefined,
        priority: "medium",
        category: "product",
        status: "completed",
        milestoneId: undefined,
      },
    ];

    const csv = buildTasksCsv(rows);
    const lines = csv.split("\n");

    expect(lines[0]).toBe(
      '"Title","Description","Priority","Category","Status","Milestone"'
    );
    expect(csv).toContain('"\'=WEBSERVICE(""https://evil.test"")"');
    expect(csv).toContain('"Validate ""core"" workflow\nwith users"');
    expect(csv).toContain('"\'  +1+cmd","","medium","product","completed",""');
  });
});

describe("Zod validation schemas", () => {
  describe("registerSchema", () => {
    it("accepts valid registration data and normalizes email/name", () => {
      const result = registerSchema.safeParse({
        name: "  Ada Lovelace  ",
        email: "  ADA@Example.COM ",
        password: "securePassword123",
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe("Ada Lovelace");
        expect(result.data.email).toBe("ada@example.com");
      }
    });

    it("rejects short passwords, empty names, and invalid emails", () => {
      expect(
        registerSchema.safeParse({
          name: "",
          email: "ada@example.com",
          password: "password123",
        }).success
      ).toBe(false);

      expect(
        registerSchema.safeParse({
          name: "Ada",
          email: "not-an-email",
          password: "password123",
        }).success
      ).toBe(false);

      expect(
        registerSchema.safeParse({
          name: "Ada",
          email: "ada@example.com",
          password: "short",
        }).success
      ).toBe(false);

      expect(
        registerSchema.safeParse({
          name: "Ada",
          email: "ada@example.com",
          password: "x".repeat(129),
        }).success
      ).toBe(false);
    });
  });

  describe("onboardingSchema", () => {
    it("accepts valid onboarding payload and applies defaults", () => {
      const result = onboardingSchema.safeParse({
        name: "Acme AI",
        tagline: "Automated compliance for SaaS",
        targetAudience: "Seed-stage CTOs",
        currentStage: "validation",
        primaryGoal90Days: "Sign 5 paid design partners",
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.description).toBe("");
        expect(result.data.monetization).toBe("");
        expect(result.data.biggestChallenge).toBe("");
      }
    });

    it("rejects invalid stage or missing required fields", () => {
      expect(
        onboardingSchema.safeParse({
          name: "Acme AI",
          tagline: "Automated compliance",
          targetAudience: "CTOs",
          currentStage: "ipo",
          primaryGoal90Days: "Launch",
        }).success
      ).toBe(false);

      expect(
        onboardingSchema.safeParse({
          name: "   ",
          tagline: "Automated compliance",
          targetAudience: "CTOs",
          currentStage: "mvp",
          primaryGoal90Days: "Launch",
        }).success
      ).toBe(false);
    });
  });

  describe("chatRequestSchema", () => {
    it("accepts valid chat request with workspaceId and history", () => {
      const result = chatRequestSchema.safeParse({
        message: "How should we price our beta?",
        workspaceId: "ws_123",
        agentId: "vanguard-strategy",
        preferredProvider: "gemini",
        history: [
          { sender: "user", text: "Hi" },
          { sender: "ai", text: "Hello!" },
        ],
      });

      expect(result.success).toBe(true);
    });

    it("rejects empty messages, oversized messages, and invalid providers", () => {
      expect(chatRequestSchema.safeParse({ message: "   " }).success).toBe(false);
      expect(
        chatRequestSchema.safeParse({ message: "a".repeat(8001) }).success
      ).toBe(false);
      expect(
        chatRequestSchema.safeParse({
          message: "Hello",
          preferredProvider: "unknown-llm",
        }).success
      ).toBe(false);
      expect(
        chatRequestSchema.safeParse({
          message: "Hello",
          history: Array.from({ length: 31 }, () => ({
            sender: "user" as const,
            text: "msg",
          })),
        }).success
      ).toBe(false);
    });
  });

  describe("agentCreateSchema", () => {
    it("accepts a valid custom agent definition and applies defaults", () => {
      const result = agentCreateSchema.safeParse({
        displayName: "FinOps Advisor",
        role: "Unit Economics & Runway Lead",
        department: "strategy",
        model: "claude-3-5-sonnet",
        schedule: "Weekly on Monday",
        systemPrompt: "Audit burn rate and CAC payback weekly.",
        routines: [
          {
            name: "Runway Check",
            schedule: "Weekly",
            actionType: "triage_briefing",
          },
        ],
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.avatar).toBe("🤖");
        expect(result.data.color).toBe("#06B6D4");
        expect(result.data.enabled).toBe(true);
      }
    });

    it("rejects invalid hex color, department, or routine actionType", () => {
      expect(
        agentCreateSchema.safeParse({
          displayName: "FinOps",
          role: "Finance",
          department: "strategy",
          color: "cyan",
          model: "gpt-4o-mini",
          schedule: "Daily",
          systemPrompt: "Analyze burn.",
        }).success
      ).toBe(false);

      expect(
        agentCreateSchema.safeParse({
          displayName: "FinOps",
          role: "Finance",
          department: "legal",
          model: "gpt-4o-mini",
          schedule: "Daily",
          systemPrompt: "Analyze burn.",
        }).success
      ).toBe(false);

      expect(
        agentCreateSchema.safeParse({
          displayName: "FinOps",
          role: "Finance",
          department: "product",
          model: "gpt-4o-mini",
          schedule: "Daily",
          systemPrompt: "Analyze burn.",
          routines: [
            {
              name: "Bad",
              schedule: "Daily",
              actionType: "delete_database",
            },
          ],
        }).success
      ).toBe(false);
    });
  });

  describe("localImportSchema", () => {
    it("accepts valid browser export state for workspace import", () => {
      const result = localImportSchema.safeParse({
        project: {
          name: "Synthetix AI",
          tagline: "Autonomous B2B discovery",
          targetMarket: "Seed founders",
          stage: "validation",
          currentWeeklyGoal: "Complete 5 calls",
          founder: { name: "Alex", role: "Founder" },
          metrics: {
            interviewsCompleted: 3,
            waitlistCount: 42,
            mvpProgress: 30,
            tasksRemainingThisWeek: 2,
          },
          blockers: [
            {
              title: "Low reply rate",
              severity: "high",
              suggestedAction: "Switch to zero-pitch hook",
            },
          ],
        },
        milestones: [
          {
            id: "m-1",
            month: 1,
            monthName: "Month 1",
            title: "Problem Validation",
            description: "Run customer discovery",
            targetDate: "Day 30",
            status: "in_progress",
            progressPercent: 40,
            keyDeliverables: ["5 interviews"],
          },
        ],
        tasks: [
          {
            title: "Call 5 prospects",
            milestoneId: "m-1",
            status: "todo",
            priority: "urgent",
            category: "validation",
            dueDate: "Today",
          },
        ],
        artifacts: [
          {
            title: "Discovery Script",
            category: "discovery",
            authorAgentId: "scout-validation",
            authorAgentName: "Scout",
            authorAvatar: "🔍",
            format: "markdown",
            content: "# Questions",
            summary: "5 discovery questions",
            tags: ["discovery"],
          },
        ],
      });

      expect(result.success).toBe(true);
    });

    it("rejects missing project name and negative metrics", () => {
      expect(
        localImportSchema.safeParse({
          project: {
            name: "",
          },
        }).success
      ).toBe(false);

      expect(
        localImportSchema.safeParse({
          project: {
            name: "Valid Name",
            metrics: {
              interviewsCompleted: -1,
            },
          },
        }).success
      ).toBe(false);
    });
  });
});
