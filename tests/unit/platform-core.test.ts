import { describe, it, expect, beforeEach } from "vitest";
import { computeFinancialMetrics } from "@/lib/finance/analytics";
import {
  wouldCreateCycle,
  analyzeBlockerImpact,
} from "@/lib/execution/adaptive-planner";
import { computeStartupHealth } from "@/lib/workspace-data/health";
import {
  encryptSecret,
  decryptSecret,
  hashToken,
  generateSecureToken,
} from "@/lib/crypto";
import {
  checkInMemoryRateLimit,
  resetInMemoryRateLimits,
} from "@/lib/rate-limit";
import { DEFAULT_AGENT_SEEDS } from "@/lib/agents/defaults";
import { SKILL_REGISTRY } from "@/lib/skills/registry";

describe("Unified Platform Core Engines", () => {
  const TEST_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  beforeEach(() => {
    resetInMemoryRateLimits();
  });

  describe("6-Agent Roster & Skill Registry", () => {
    it("defines all six co-founder specialists (ALEX, SCOUT, PULSE, NEXUS, FINN, LEGALIS)", () => {
      const keys = DEFAULT_AGENT_SEEDS.map((a) => a.agentKey);
      expect(keys).toEqual(["ALEX", "SCOUT", "PULSE", "NEXUS", "FINN", "LEGALIS"]);
      const legalis = DEFAULT_AGENT_SEEDS.find((a) => a.agentKey === "LEGALIS");
      expect(legalis?.systemPrompt).toContain("NOT professional legal advice");
    });

    it("provides structured startup skills backed by specific specialist agents", () => {
      expect(SKILL_REGISTRY.length).toBeGreaterThanOrEqual(10);
      expect(SKILL_REGISTRY.some((s) => s.agentKey === "FINN")).toBe(true);
    });
  });

  describe("Financial Analytics", () => {
    it("excludes estimates from actual cash, burn rate, and runway", () => {
      const summary = computeFinancialMetrics(
        [
          {
            type: "EXPENSE",
            category: "Cloud",
            amount: 1000,
            occurredAt: new Date("2026-01-10"),
            isRecurring: true,
            isEstimate: false,
          },
          {
            type: "INCOME",
            category: "SaaS MRR",
            amount: 250,
            occurredAt: new Date("2026-01-15"),
            isRecurring: true,
            isEstimate: false,
          },
          {
            type: "INCOME",
            category: "Projected Deal",
            amount: 50000,
            occurredAt: new Date("2026-01-20"),
            isRecurring: false,
            isEstimate: true,
          },
        ],
        10000
      );

      expect(summary.totalActualIncome).toBe(250);
      expect(summary.totalActualExpenses).toBe(1000);
      expect(summary.netActualCashBalance).toBe(9250);
      expect(summary.monthlyBurnRate).toBe(750);
      expect(summary.estimatedRunwayMonths).toBe(12.3);
      expect(summary.mrr).toBe(250);
      expect(summary.arr).toBe(3000);
      expect(summary.hasEstimateData).toBe(true);
    });

    it("returns null burn and runway when no expense data exists", () => {
      const summary = computeFinancialMetrics([], 5000);
      expect(summary.hasActualData).toBe(false);
      expect(summary.monthlyBurnRate).toBeNull();
      expect(summary.estimatedRunwayMonths).toBeNull();
    });
  });

  describe("Adaptive Planner & Dependency Engine", () => {
    it("detects self-dependency and transitive cycles", () => {
      const edges = [
        { predecessorId: "A", successorId: "B" },
        { predecessorId: "B", successorId: "C" },
      ];
      expect(wouldCreateCycle(edges, "A", "A")).toBe(true);
      expect(wouldCreateCycle(edges, "C", "A")).toBe(true);
      expect(wouldCreateCycle(edges, "A", "C")).toBe(false);
      expect(wouldCreateCycle(edges, "C", "D")).toBe(false);
    });

    it("identifies downstream tasks and founder-approved milestones on blocker", () => {
      const tasks = [
        { id: "t1", title: "API Schema", status: "BLOCKED", priority: "HIGH", dueDate: null, milestoneId: "m1" },
        { id: "t2", title: "Auth Routes", status: "TODO", priority: "HIGH", dueDate: null, milestoneId: "m1" },
        { id: "t3", title: "Dashboard UI", status: "BACKLOG", priority: "MEDIUM", dueDate: null, milestoneId: "m2" },
      ];
      const edges = [
        { id: "e1", predecessorId: "t1", successorId: "t2", type: "FINISH_TO_START" },
        { id: "e2", predecessorId: "t2", successorId: "t3", type: "FINISH_TO_START" },
      ];
      const milestones = [
        { id: "m1", title: "Foundation", month: 1, targetDate: new Date(), isFounderApproved: true },
        { id: "m2", title: "MVP Launch", month: 2, targetDate: new Date(), isFounderApproved: false },
      ];

      const report = analyzeBlockerImpact(tasks, edges, milestones, "t1");
      expect(report).not.toBeNull();
      expect(report!.affectedTasks.map((t) => t.id)).toEqual(["t2", "t3"]);
      expect(report!.affectedMilestones).toHaveLength(2);
      expect(report!.affectedMilestones[0].requiresApprovalToShift).toBe(true);
      expect(report!.recommendations.some((r) => r.includes("founder approval"))).toBe(true);
    });
  });

  describe("Startup Health Score", () => {
    it("flags missing data instead of fabricating confirmed scores", () => {
      const health = computeStartupHealth({
        onboardingCompleted: false,
        hasProblemStatement: false,
        hasTargetCustomers: false,
        hasBusinessModel: false,
        totalTasks: 0,
        completedTasks: 0,
        blockedTasks: 0,
        overdueTasks: 0,
        milestonesCount: 0,
        completedMilestones: 0,
        intelligenceReportsCount: 0,
        competitorsCount: 0,
        financialRecordsCount: 0,
        leadsCount: 0,
        feedbackCount: 0,
        campaignsCount: 0,
        teamMembersCount: 1,
      });

      const marketDim = health.dimensions.find((d) => d.key === "market_understanding");
      expect(marketDim?.score).toBeNull();
      expect(marketDim?.confidence).toBe("missing");
      expect(health.dataCompletenessPercent).toBeLessThan(30);
    });
  });

  describe("Security Utilities", () => {
    it("encrypts and decrypts secrets symmetrically with AES-256-GCM", () => {
      const original = "sk-test-secret-api-key-12345";
      const encrypted = encryptSecret(original, TEST_KEY);
      expect(encrypted).not.toBe(original);
      expect(encrypted.startsWith("enc:v1:")).toBe(true);
      expect(decryptSecret(encrypted, TEST_KEY)).toBe(original);
    });

    it("hashes tokens deterministically with SHA-256", () => {
      const token = generateSecureToken(16);
      expect(token).toHaveLength(32);
      expect(hashToken(token)).toBe(hashToken(token));
      expect(hashToken(token)).not.toBe(token);
    });

    it("enforces in-memory rate limits cleanly", () => {
      for (let i = 0; i < 3; i++) {
        expect(checkInMemoryRateLimit("test-key", 3, 60_000).allowed).toBe(true);
      }
      const blocked = checkInMemoryRateLimit("test-key", 3, 60_000);
      expect(blocked.allowed).toBe(false);
      expect(blocked.remaining).toBe(0);
    });
  });
});
