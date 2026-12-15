// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  act,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { StartupProject } from "@/types/startup";
import type { Milestone } from "@/types/milestone";
import type {
  Agent,
  PendingActionItem,
  RoutineExecutionResult,
} from "@/types/agent";
import type { Artifact } from "@/types/artifact";
import type {
  AICloneProfile,
  ChannelIntegrations,
  OrgKnowledgeBase,
} from "@/types/knowledge";

const mockUseStartup = vi.fn();

vi.mock("@/context/StartupContext", () => ({
  useStartup: () => mockUseStartup(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { DecisionFeed } from "@/components/agents/DecisionFeed";
import { SkillLibrary } from "@/components/agents/SkillLibrary";
import { VirtualOffice } from "@/components/agents/VirtualOffice";
import { AgentsHub } from "@/components/agents/AgentsHub";
import { KnowledgeCenter } from "@/components/knowledge/KnowledgeCenter";

function makeProject(): StartupProject {
  return {
    id: "sp-1",
    name: "Acme Copilot",
    tagline: "Automate customer onboarding",
    targetMarket: "B2B SaaS teams",
    stage: "validation",
    progressPercent: 45,
    readinessScore: 70,
    currentWeeklyGoal: "Close 5 design partner interviews",
    createdAt: "2026-10-01",
    updatedAt: "2026-10-15",
    founder: { name: "Taylor Reed", role: "Founder" },
    metrics: {
      interviewsCompleted: 4,
      waitlistCount: 80,
      mvpProgress: 50,
      tasksRemainingThisWeek: 3,
    },
    blockers: [
      {
        id: "blk-1",
        title: "Low outbound reply rate",
        severity: "high",
        suggestedAction: "Switch to warm founder referrals.",
        resolved: false,
      },
    ],
  };
}

function makeMilestones(): Milestone[] {
  return [
    {
      id: "m-1",
      month: 1,
      monthName: "Month 1",
      title: "Customer Discovery Sprint",
      description: "Validate pain points with 15 B2B teams.",
      targetDate: "2026-11-01",
      status: "in_progress",
      progressPercent: 60,
      keyDeliverables: ["15 interview notes"],
    },
  ];
}

function makeAgents(): Agent[] {
  return [
    {
      id: "vanguard-strategy",
      displayName: "Alex Vanguard",
      role: "Chief of Staff",
      department: "strategy",
      avatar: "⚡",
      color: "#8b5cf6",
      model: "claude-3-7-sonnet",
      enabled: true,
      schedule: "Daily at 08:30 AM",
      status: "idle",
      skills: ["Sprint Triage"],
      systemPrompt: "Enforce 90-day focus.",
      routines: [
        {
          id: "routine-triage",
          agentId: "vanguard-strategy",
          name: "Morning Triage",
          description: "Prioritize tasks.",
          schedule: "Daily",
          lastRun: "08:30 AM",
          status: "ready",
          actionType: "triage_briefing",
        },
      ],
    },
    {
      id: "custom-legal-agent",
      displayName: "Lex Guard",
      role: "Compliance & Contracts",
      department: "product",
      avatar: "⚖️",
      color: "#06b6d4",
      model: "gpt-4o-mini",
      enabled: true,
      schedule: "Weekly",
      status: "idle",
      skills: ["SOC2 Readiness"],
      systemPrompt: "Review design partner MSAs.",
      routines: [],
    },
  ];
}

function makeExecutionLogs(): RoutineExecutionResult[] {
  return [
    {
      id: "log-real-1",
      routineId: "routine-triage",
      agentId: "vanguard-strategy",
      agentName: "Alex Vanguard",
      agentAvatar: "⚡",
      executedAt: "2026-12-11 09:00",
      headline: "Real Triage Complete: Focus on Design Partners",
      summary: "Prioritized 3 discovery calls over secondary UI polish.",
      deliverablesCreated: ["Daily Priority Brief"],
      tasksAdded: ["Follow up with FinTech lead"],
      logSteps: [],
    },
  ];
}

function makePendingActions(): PendingActionItem[] {
  return [
    {
      id: "pa-1",
      workspaceId: "ws-1",
      agentId: "vanguard-strategy",
      actionType: "telegram_dispatch",
      title: "Send Morning Brief to Telegram",
      description: "Dispatch prioritized task list to founder chat.",
      payload: { channel: "telegram" },
      status: "pending",
      requestedAt: "2026-12-11 09:05",
    },
    {
      id: "pa-2",
      workspaceId: "ws-1",
      agentId: "custom-legal-agent",
      actionType: "discord_dispatch",
      title: "Post MSA Checklist to Discord",
      description: "Share pilot agreement checklist.",
      payload: { channel: "discord" },
      status: "pending",
      requestedAt: "2026-12-11 09:10",
    },
  ];
}

const baseAiClone: AICloneProfile = {
  founderName: "Taylor Reed",
  founderRole: "Solo Founder",
  decisionPrinciples: ["Talk to users before building"],
  vetoRules: ["No unvalidated features"],
  communicationTone: "concise",
  pastMistakes: ["Overbuilt v1 onboarding"],
};

const baseOrgKnowledge: OrgKnowledgeBase = {
  companyIdentity: "Acme Copilot",
  brandVoice: "Direct and clear",
  valueProposition: "Cut onboarding time in half",
  targetICP: "B2B SaaS onboarding leads",
  competitors: [],
  pricingTiers: [],
  elevatorPitch: "Automated onboarding co-pilot.",
};

const baseIntegrations: ChannelIntegrations = {
  telegramBotToken: "",
  telegramChatId: "",
  telegramEnabled: false,
  discordWebhookUrl: "",
  discordEnabled: false,
  preferredLlmProvider: "gemini",
};

describe("Phase 2 Agents & Knowledge UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    cleanup();
  });

  describe("DecisionFeed", () => {
    it("renders real executionLogs, milestones, blockers, and pendingActions Approve/Reject buttons without fake thoughtPool items", async () => {
      vi.useFakeTimers();
      const resolvePendingAction = vi.fn().mockResolvedValue(undefined);

      mockUseStartup.mockReturnValue({
        project: makeProject(),
        milestones: makeMilestones(),
        agents: makeAgents(),
        executionLogs: makeExecutionLogs(),
        pendingActions: makePendingActions(),
        resolvePendingAction,
      });

      render(<DecisionFeed />);

      expect(
        screen.getByText("Real Triage Complete: Focus on Design Partners")
      ).toBeInTheDocument();
      expect(screen.getByText("Low outbound reply rate")).toBeInTheDocument();
      expect(
        screen.getByText("Customer Discovery Sprint (60%)")
      ).toBeInTheDocument();

      // Verify fake seedEvents / thoughtPool items are absent even after timer advance
      act(() => {
        vi.advanceTimersByTime(15000);
      });
      expect(
        screen.queryByText(/Tool: analytics-traffic auditing step 2/i)
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Evaluating feature complexity against 14-day/i)
      ).not.toBeInTheDocument();

      // Verify Approve / Reject HITL actions
      const approveButtons = screen.getAllByRole("button", { name: /approve/i });
      const rejectButtons = screen.getAllByRole("button", { name: /reject/i });
      expect(approveButtons).toHaveLength(2);
      expect(rejectButtons).toHaveLength(2);

      await act(async () => {
        fireEvent.click(approveButtons[0]);
      });
      expect(resolvePendingAction).toHaveBeenCalledWith("pa-1", "approve");

      await act(async () => {
        fireEvent.click(rejectButtons[1]);
      });
      expect(resolvePendingAction).toHaveBeenCalledWith("pa-2", "reject");
    });
  });

  describe("SkillLibrary", () => {
    it("calls runSkill(skill.id) and renders artifact summary, content, and mode/provider badge", async () => {
      const artifact: Artifact = {
        id: "art-1",
        title: "SEO & Content Audit for Acme Copilot",
        category: "discovery",
        authorAgentId: "scout-validation",
        authorAgentName: "Scout",
        authorAvatar: "🔍",
        format: "markdown",
        summary: "Headline clarity strong; add social proof above the fold.",
        content: "# Audit Details\n- H1 passes clarity check.",
        tags: ["seo"],
        createdAt: "2026-12-11",
      };

      const runSkill = vi.fn().mockResolvedValue({
        mode: "live",
        provider: "gemini",
        artifact,
        executionLog: makeExecutionLogs()[0],
      });

      mockUseStartup.mockReturnValue({
        project: makeProject(),
        runSkill,
      });

      render(<SkillLibrary />);

      fireEvent.click(
        screen.getByRole("button", {
          name: /SEO & Content Architecture Auditor/i,
        })
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Test Skill on Acme Copilot/i })
      );

      await waitFor(() => {
        expect(runSkill).toHaveBeenCalledWith("seo-audit");
      });

      expect(
        await screen.findByText(/live · gemini/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Headline clarity strong; add social proof above the fold."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText(/H1 passes clarity check/i)
      ).toBeInTheDocument();
    });

    it("shows an inline alert when runSkill fails", async () => {
      const runSkill = vi
        .fn()
        .mockRejectedValue(new Error("Skill execution timed out"));

      mockUseStartup.mockReturnValue({
        project: makeProject(),
        runSkill,
      });

      render(<SkillLibrary />);

      fireEvent.click(
        screen.getByRole("button", {
          name: /SEO & Content Architecture Auditor/i,
        })
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Test Skill on Acme Copilot/i })
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Skill execution timed out"
      );
    });
  });

  describe("VirtualOffice & AgentsHub", () => {
    it("dynamically renders custom scaffolded agents and pending HITL count badges", () => {
      mockUseStartup.mockReturnValue({
        project: makeProject(),
        milestones: makeMilestones(),
        agents: makeAgents(),
        executionLogs: makeExecutionLogs(),
        pendingActions: makePendingActions(),
        runStandingRoutine: vi.fn(),
        resolvePendingAction: vi.fn(),
      });

      render(<VirtualOffice />);
      expect(screen.getByText("Lex Guard")).toBeInTheDocument();
      expect(
        screen.getByText(/HITL review needed: Post MSA Checklist to Discord/i)
      ).toBeInTheDocument();
      expect(screen.getByText("2026-12-11 09:00")).toBeInTheDocument();

      cleanup();

      render(<AgentsHub />);
      expect(screen.getByTestId("header-pending-hitl-count")).toHaveTextContent(
        "2"
      );
      expect(
        screen.getByTestId("telemetry-pending-hitl-badge")
      ).toHaveTextContent("2");
    });
  });

  describe("KnowledgeCenter", () => {
    it("rejects invalid Discord webhook URLs and displays honest Demo Mode messaging for channel tests", async () => {
      const updateIntegrations = vi.fn();
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);

      mockUseStartup.mockReturnValue({
        aiClone: baseAiClone,
        orgKnowledge: baseOrgKnowledge,
        integrations: baseIntegrations,
        isHydrated: true,
        isAuthenticated: false,
        activeWorkspaceId: null,
        updateAiClone: vi.fn(),
        updateOrgKnowledge: vi.fn(),
        updateIntegrations,
        project: makeProject(),
      });

      render(<KnowledgeCenter />);

      fireEvent.click(screen.getByRole("tab", { name: /Channels & Webhooks/i }));

      // Demo Mode channel tests should NOT fake setTimeout success
      fireEvent.click(screen.getByRole("button", { name: /^Test Telegram$/i }));
      expect(
        screen.getByText("Sign in to dispatch real Telegram/Discord test alerts")
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Test Discord$/i }));
      expect(
        screen.getAllByText(
          "Sign in to dispatch real Telegram/Discord test alerts"
        )
      ).toHaveLength(2);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Invalid Discord webhook URL must be rejected inline
      fireEvent.change(screen.getByLabelText(/Discord Webhook URL/i), {
        target: { value: "https://evil.example.com/webhooks/123" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: /Save Channel Settings/i })
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        /Invalid Discord webhook URL/i
      );
      expect(updateIntegrations).not.toHaveBeenCalled();

      // Valid Discord webhook URL saves cleanly
      fireEvent.change(screen.getByLabelText(/Discord Webhook URL/i), {
        target: { value: "https://discord.com/api/webhooks/123456/abcdef" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: /Save Channel Settings/i })
      );

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(updateIntegrations).toHaveBeenCalledWith(
        expect.objectContaining({
          discordWebhookUrl: "https://discord.com/api/webhooks/123456/abcdef",
        })
      );
    });

    it("calls the workspace integrations test endpoint when authenticated", async () => {
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true }),
      });
      vi.stubGlobal("fetch", fetchSpy);

      mockUseStartup.mockReturnValue({
        aiClone: baseAiClone,
        orgKnowledge: baseOrgKnowledge,
        integrations: baseIntegrations,
        isHydrated: true,
        isAuthenticated: true,
        activeWorkspaceId: "ws-1",
        updateAiClone: vi.fn(),
        updateOrgKnowledge: vi.fn(),
        updateIntegrations: vi.fn(),
        project: makeProject(),
      });

      render(<KnowledgeCenter />);

      fireEvent.click(screen.getByRole("tab", { name: /Channels & Webhooks/i }));
      fireEvent.click(screen.getByRole("button", { name: /^Test Discord$/i }));

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          "/api/workspaces/ws-1/integrations/test",
          expect.objectContaining({
            method: "POST",
            body: JSON.stringify({ channel: "discord" }),
          })
        );
      });

      expect(
        await screen.findByText(/Live Discord test alert dispatched successfully/i)
      ).toBeInTheDocument();
    });
  });
});
