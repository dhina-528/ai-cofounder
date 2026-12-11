// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { StartupProject } from "@/types/startup";
import type { Agent } from "@/types/agent";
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

import { AgentsHub } from "@/components/agents/AgentsHub";
import { AgentRoster } from "@/components/agents/AgentRoster";
import { ArtifactsHub } from "@/components/artifacts/ArtifactsHub";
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
    blockers: [],
  };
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
          name: "Daily Triage",
          description: "Prioritize top sprint tasks.",
          schedule: "Daily at 08:30 AM",
          status: "ready",
          actionType: "triage_briefing",
        },
      ],
    },
  ];
}

function makeArtifacts(): Artifact[] {
  return [
    {
      id: "art-strategy",
      title: "Q4 Strategy Memo",
      category: "strategy",
      authorAgentId: "vanguard-strategy",
      authorAgentName: "Alex Vanguard",
      authorAvatar: "⚡",
      format: "markdown",
      content: "# Strategy\nPlain summary",
      summary: "Quarterly strategic priorities.",
      tags: ["strategy"],
      createdAt: "2026-10-12",
    },
    {
      id: "art-legal",
      title: "SAFE Note & Privacy Checklist",
      category: "legal_ops",
      authorAgentId: "vanguard-strategy",
      authorAgentName: "Alex Vanguard",
      authorAvatar: "⚡",
      format: "markdown",
      content: [
        "# Legal Ops Review",
        "## Key Clauses",
        "### Action Items",
        "- Review **SAFE cap** and `pro-rata` rights",
        "1. File Delaware franchise tax",
        "```ts",
        "const safeCap = 8_000_000;",
        "```",
        "<script>alert('xss')</script>",
      ].join("\n"),
      summary: "Seed-stage legal and compliance checklist.",
      tags: ["legal", "compliance"],
      createdAt: "2026-10-14",
    },
  ];
}

function makeAiClone(): AICloneProfile {
  return {
    founderName: "Taylor Reed",
    founderRole: "Solo Founder",
    communicationTone: "concise",
    decisionPrinciples: ["Talk to users before building"],
    vetoRules: ["Never build unvalidated features"],
    pastMistakes: ["Overbuilt auth before first customer"],
  };
}

function makeOrgKnowledge(): OrgKnowledgeBase {
  return {
    companyIdentity: "Acme Copilot",
    brandVoice: "Direct and clear",
    valueProposition: "Cut onboarding time by 70%",
    targetICP: "B2B SaaS",
    competitors: [
      {
        name: "LegacyCo",
        weakness: "Slow manual setup",
        ourAdvantage: "Automated workflows",
      },
    ],
    pricingTiers: [{ name: "Pro", price: "$99/mo", features: "Unlimited seats" }],
    elevatorPitch: "Zero-touch B2B onboarding for SaaS teams.",
  };
}

function makeIntegrations(): ChannelIntegrations {
  return {
    telegramBotToken: "",
    telegramChatId: "",
    telegramEnabled: false,
    discordWebhookUrl: "",
    discordEnabled: false,
    preferredLlmProvider: "gemini",
  };
}

function makeContextValue(overrides: Record<string, unknown> = {}) {
  return {
    project: makeProject(),
    agents: makeAgents(),
    executionLogs: [],
    pendingActions: [],
    artifacts: makeArtifacts(),
    aiClone: makeAiClone(),
    orgKnowledge: makeOrgKnowledge(),
    integrations: makeIntegrations(),
    isHydrated: true,
    isAuthenticated: false,
    activeWorkspaceId: null,
    runStandingRoutine: vi.fn(),
    toggleAgentEnabled: vi.fn(),
    addCustomAgent: vi.fn(),
    deleteArtifact: vi.fn(),
    updateAiClone: vi.fn(),
    updateOrgKnowledge: vi.fn(),
    updateIntegrations: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockUseStartup.mockReset();
  mockUseStartup.mockReturnValue(makeContextValue());
});

afterEach(() => {
  cleanup();
});

describe("Phase 3 Accessibility & Feature Verification", () => {
  it("AgentsHub links tabs to role=tabpanel and supports ArrowRight navigation", () => {
    render(<AgentsHub />);

    const overviewTab = screen.getByRole("tab", {
      name: /Virtual Office & Telemetry/i,
    });
    const rosterTab = screen.getByRole("tab", {
      name: /Standing Routines & Rosters/i,
    });
    const tabpanel = screen.getByRole("tabpanel");

    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    expect(overviewTab).toHaveAttribute("aria-controls", "agents-panel-overview");
    expect(tabpanel).toHaveAttribute("id", "agents-panel-overview");
    expect(tabpanel).toHaveAttribute("aria-labelledby", "agents-tab-overview");

    overviewTab.focus();
    fireEvent.keyDown(overviewTab, { key: "ArrowRight" });

    expect(rosterTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(rosterTab);
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "agents-panel-roster"
    );
  });

  it("ArtifactsHub supports legal_ops filter and renders safe Markdown without HTML injection", () => {
    const { container } = render(<ArtifactsHub />);

    const legalFilter = screen.getByRole("button", { name: /Legal & Ops/i });
    expect(legalFilter).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(legalFilter);
    expect(legalFilter).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText("SAFE Note & Privacy Checklist")
    ).toBeInTheDocument();
    expect(screen.queryByText("Q4 Strategy Memo")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /^SAFE Note & Privacy Checklist$/i })
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Legal Ops Review" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Key Clauses" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Action Items" })
    ).toBeInTheDocument();
    expect(screen.getByText("SAFE cap").tagName).toBe("STRONG");
    expect(screen.getByText("pro-rata").tagName).toBe("CODE");
    expect(screen.getByText("File Delaware franchise tax")).toBeInTheDocument();
    expect(screen.getByText("const safeCap = 8_000_000;")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(
      screen.getByText("<script>alert('xss')</script>")
    ).toBeInTheDocument();
  });

  it("AgentRoster displays an empty state when a department filter matches 0 agents", () => {
    render(<AgentRoster />);

    expect(screen.getByText("Alex Vanguard")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Growth & Outbound/i }));
    expect(
      screen.getByText("No agents found in this department.")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Show All Departments/i })
    );
    expect(screen.getByText("Alex Vanguard")).toBeInTheDocument();
  });

  it("KnowledgeCenter exposes explicit aria-labels on all string list and competitor inputs", () => {
    render(<KnowledgeCenter />);

    expect(
      screen.getByLabelText("New decision principle")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("New veto rule")).toBeInTheDocument();
    expect(screen.getByLabelText("New past mistake")).toBeInTheDocument();

    const aiCloneTab = screen.getByRole("tab", { name: /Layer 4: AI-Clone/i });
    fireEvent.keyDown(aiCloneTab, { key: "ArrowRight" });

    expect(screen.getByLabelText("Competitor name")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Competitor vulnerability")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Our wedge advantage")).toBeInTheDocument();
  });
});
