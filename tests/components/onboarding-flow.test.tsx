// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type {
  StartupProject,
  TailoredStartupAnalysis,
} from "@/types/startup";

const mockUseStartup = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("@/context/StartupContext", () => ({
  useStartup: () => mockUseStartup(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/onboarding",
  useSearchParams: () => mockSearchParams,
}));

vi.mock("next-auth/react", () => ({
  signOut: vi.fn(),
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

import OnboardingPage from "@/app/onboarding/page";
import { ProgressCard } from "@/components/dashboard/ProgressCard";

function makeTailoredAnalysis(
  overrides: Partial<TailoredStartupAnalysis> = {}
): TailoredStartupAnalysis {
  return {
    executiveDiagnosis:
      "PulseOps AI targets a real engineering pain point at the validation stage, but buyer urgency and budget ownership remain unverified until discovery interviews are completed.",
    calibratedReadinessScore: 54,
    recommendedStageAssessment:
      "validation — aligned with stated inputs, subject to direct buyer evidence",
    strengths: [
      "Specific ICP targeting Engineering Managers at Series A SaaS startups.",
      "Founder brings deep backend and incident-response domain expertise.",
    ],
    keyRisks: [
      "Incumbent observability tools may bundle basic postmortem summaries.",
      "Solo-founder bandwidth requires tight scope discipline.",
    ],
    unverifiedAssumptions: [
      "Engineering Managers will pay $199/mo out of discretionary tooling budget.",
    ],
    evidenceGaps: [
      "Zero signed pilot commitments or retention metrics logged yet.",
    ],
    weeklyGoal:
      "Complete 5 discovery interviews with Series A Engineering Managers and validate willingness-to-pay.",
    milestones: [
      {
        month: 1,
        monthName: "Month 1: Evidence & Problem Validation",
        title: "Validate Postmortem Pain & ICP for PulseOps AI",
        description: "Run structured discovery interviews and test positioning.",
        metricTarget: "10 buyer interviews and 3 design partner LOIs",
        keyDeliverables: [
          "Interview script for Series A Engineering Managers",
          "Value-proposition landing page test",
        ],
      },
      {
        month: 2,
        monthName: "Month 2: Focused MVP & Design Partner Loop",
        title: "Ship Core Slack-to-Postmortem Workflow",
        description: "Deliver narrow v1 workflow for 3 pilot teams.",
        metricTarget: "3 active design partner teams weekly",
        keyDeliverables: [
          "Automated Slack thread ingestion v1",
          "Weekly feedback loop with pilot leads",
        ],
      },
      {
        month: 3,
        monthName: "Month 3: Commercial Conversion",
        title: "Convert Design Partners to Paid Pilots",
        description: "Close initial paid contracts and measure retention.",
        metricTarget: "Onboard 5 paying pilot engineering teams",
        keyDeliverables: [
          "Self-serve pilot billing flow",
          "Repeatable founder outbound playbook",
        ],
      },
    ],
    tasks: [
      {
        tempId: "t1",
        title: "Draft 10-question incident postmortem discovery script",
        description: "Focus on time lost and current manual workflows.",
        priority: "urgent",
        category: "validation",
        milestoneMonth: 1,
        dueDate: "Day 2",
        estimatedHours: 2,
        dependsOnTempIds: [],
        aiCoFounderTip: "Ask about their last P0 outage before mentioning your product.",
      },
      {
        tempId: "t2",
        title: "Run 5 interviews with Series A Engineering Managers",
        description: "Record exact buyer quotes and switching triggers.",
        priority: "urgent",
        category: "validation",
        milestoneMonth: 1,
        dueDate: "This Week",
        estimatedHours: 5,
        dependsOnTempIds: ["t1"],
        aiCoFounderTip: "Look for teams spending >3 hours per postmortem.",
      },
    ],
    blockers: [
      {
        title: "Booking 15-minute discovery calls with VPs of Engineering",
        severity: "high",
        suggestedAction: "Use warm engineering leader referrals and short peer-benchmark asks.",
      },
    ],
    orgKnowledge: {
      companyIdentity: "PulseOps AI (DevTools) — Automated incident postmortems",
      brandVoice: "Direct, technical, evidence-driven",
      valueProposition: "Cut incident postmortem drafting time by 80%.",
      targetICP: "Engineering Managers at Series A SaaS startups",
      elevatorPitch: "PulseOps AI turns noisy Slack incident threads into structured postmortems.",
      pricingTiers: [
        {
          name: "Pilot Tier",
          price: "$199/mo",
          features: "Slack ingestion, timeline draft, Jira export",
        },
      ],
    },
    competitorHypotheses: [
      {
        name: "Manual Google Docs & Notion templates (Hypothesis)",
        weakness: "Engineers skip writing thorough postmortems under deadline pressure.",
        ourAdvantage: "Zero-effort draft synthesized immediately after resolution.",
      },
    ],
    mode: "live",
    provider: "gemini",
    ...overrides,
  };
}

function makeProject(): StartupProject {
  return {
    id: "sp-1",
    name: "PulseOps AI",
    tagline: "Automated incident postmortems for engineering teams",
    targetMarket: "Engineering managers at Series A SaaS startups",
    stage: "validation",
    progressPercent: 0,
    readinessScore: 54,
    currentWeeklyGoal: "Complete 5 discovery interviews",
    createdAt: "2026-12-16",
    updatedAt: "2026-12-16",
    founder: { name: "Founder", role: "Founder & Lead Builder" },
    metrics: {
      interviewsCompleted: 0,
      waitlistCount: 0,
      mvpProgress: 10,
      tasksRemainingThisWeek: 2,
    },
    blockers: [],
  };
}

describe("Enriched Onboarding Intake & AI Analysis Flow", () => {
  let analyzeMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    analyzeMock = vi.fn();
    mockUseStartup.mockReturnValue({
      analyzeAndCreateProjectFromOnboarding: analyzeMock,
      milestones: [],
      tailoredAnalysis: null,
      isAuthenticated: false,
      user: null,
      onboardingCompleted: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("shows welcome banner and skip link when ?welcome=1 is present", () => {
    mockSearchParams = new URLSearchParams("welcome=1");
    render(<OnboardingPage />);

    expect(
      screen.getByText(/Welcome to Your Founder Workspace/i)
    ).toBeInTheDocument();
    const skipLinks = screen.getAllByRole("link", { name: /Skip for now/i });
    expect(skipLinks.length).toBeGreaterThan(0);
    expect(skipLinks[0]).toHaveAttribute("href", "/dashboard");
  });

  it("collects all 4 steps, displays loading state during AI analysis, and renders live TailoredStartupAnalysis", async () => {
    let resolveAnalysis!: (value: {
      project: StartupProject;
      analysis: TailoredStartupAnalysis;
    }) => void;
    analyzeMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAnalysis = resolve;
        })
    );

    render(<OnboardingPage />);

    // Step 1: Core Idea & Venture
    fireEvent.change(screen.getByLabelText(/startup or project name/i), {
      target: { value: "PulseOps AI" },
    });
    fireEvent.change(screen.getByLabelText(/one-line value proposition/i), {
      target: { value: "Automated incident postmortems for engineering teams" },
    });
    fireEvent.change(
      screen.getByLabelText(/the painful problem you are solving/i),
      {
        target: {
          value: "Teams waste hours stitching Slack threads after outages.",
        },
      }
    );
    fireEvent.change(screen.getByLabelText(/proposed solution/i), {
      target: {
        value: "Auto-ingest Slack incident channels into blameless postmortems.",
      },
    });
    fireEvent.change(screen.getByLabelText(/industry \/ sector/i), {
      target: { value: "DevTools" },
    });
    fireEvent.change(screen.getByLabelText(/target geographic market/i), {
      target: { value: "North America & EU" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /continue to target market/i })
    );

    // Step 2: Market, Stage & Business Model
    fireEvent.change(screen.getByLabelText(/ideal customer profile/i), {
      target: { value: "Engineering managers at Series A SaaS startups" },
    });
    fireEvent.change(screen.getByLabelText(/current execution stage/i), {
      target: { value: "validation" },
    });
    fireEvent.change(screen.getByLabelText(/current traction/i), {
      target: { value: "4 discovery calls completed" },
    });
    fireEvent.change(screen.getByLabelText(/monetization \/ pricing model/i), {
      target: { value: "$199/mo team tier" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /continue to goals/i })
    );

    // Step 3: Founder Profile, Resources & 90-Day Goal
    fireEvent.change(screen.getByLabelText(/founder background/i), {
      target: { value: "10 yrs SRE & backend leadership" },
    });
    fireEvent.change(screen.getByLabelText(/core skills/i), {
      target: { value: "TypeScript, SRE, Outbound Sales" },
    });
    fireEvent.change(screen.getByLabelText(/weekly hours available/i), {
      target: { value: "30" },
    });
    fireEvent.change(screen.getByLabelText(/starting budget \(usd\)/i), {
      target: { value: "1500" },
    });
    fireEvent.change(screen.getByLabelText(/team size/i), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText(/90-day north star metric/i), {
      target: { value: "Onboard 5 paying pilot engineering teams" },
    });
    fireEvent.change(screen.getByLabelText(/biggest known bottleneck/i), {
      target: {
        value: "Booking 15-minute discovery calls with VPs of Engineering",
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /synthesize 90-day plan/i })
    );

    // Step 4 loading state
    expect(
      screen.getByText(/Analyzing your startup with AI Co-Founder.../i)
    ).toBeInTheDocument();

    expect(analyzeMock).toHaveBeenCalledTimes(1);
    expect(analyzeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "PulseOps AI",
        tagline: "Automated incident postmortems for engineering teams",
        proposedSolution:
          "Auto-ingest Slack incident channels into blameless postmortems.",
        industry: "DevTools",
        geographicMarket: "North America & EU",
        targetAudience: "Engineering managers at Series A SaaS startups",
        currentStage: "validation",
        currentTraction: "4 discovery calls completed",
        monetization: "$199/mo team tier",
        founderBackground: "10 yrs SRE & backend leadership",
        founderSkills: ["TypeScript", "SRE", "Outbound Sales"],
        availableHoursPerWeek: 30,
        availableBudget: 1500,
        teamSize: 2,
        primaryGoal90Days: "Onboard 5 paying pilot engineering teams",
        biggestChallenge:
          "Booking 15-minute discovery calls with VPs of Engineering",
      })
    );

    const analysis = makeTailoredAnalysis();
    resolveAnalysis({ project: makeProject(), analysis });

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          name: /90-Day Execution Matrix Synthesized/i,
        })
      ).toBeInTheDocument();
    });

    // AI provider badge + score + diagnosis + risks + assumptions + gaps + milestones + tasks + CTAs
    expect(screen.getByText(/live · Gemini \(gemini\)/i)).toBeInTheDocument();
    expect(screen.getByText("54/100")).toBeInTheDocument();
    expect(
      screen.getByText(/buyer urgency and budget ownership remain unverified/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Specific ICP targeting Engineering Managers/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Incumbent observability tools may bundle/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/pay \$199\/mo out of discretionary tooling budget/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Zero signed pilot commitments/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Validate Postmortem Pain & ICP for PulseOps AI")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Draft 10-question incident postmortem discovery script")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Go to Founder Dashboard/i })
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.getByRole("link", { name: /Open Intelligence/i })
    ).toHaveAttribute("href", "/intelligence");
    expect(
      screen.getByRole("link", { name: /Debate Strategy with AI Co-Founder/i })
    ).toHaveAttribute("href", "/chat");
  });

  it("renders fallback provider badge and allows retry when analysis fails", async () => {
    analyzeMock
      .mockRejectedValueOnce(new Error("AI analysis request timed out"))
      .mockResolvedValueOnce({
        project: makeProject(),
        analysis: makeTailoredAnalysis({
          mode: "fallback",
          provider: "local_heuristic",
          calibratedReadinessScore: 38,
        }),
      });

    render(<OnboardingPage />);

    // Step 1
    fireEvent.change(screen.getByLabelText(/startup or project name/i), {
      target: { value: "PulseOps AI" },
    });
    fireEvent.change(screen.getByLabelText(/one-line value proposition/i), {
      target: { value: "Automated incident postmortems" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /continue to target market/i })
    );

    // Step 2
    fireEvent.change(screen.getByLabelText(/ideal customer profile/i), {
      target: { value: "Series A Engineering Managers" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /continue to goals/i })
    );

    // Step 3
    fireEvent.click(
      screen.getByRole("button", { name: /synthesize 90-day plan/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/AI analysis request timed out/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Retry AI Analysis/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/fallback · local_heuristic/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText("38/100")).toBeInTheDocument();
  });

  it("ProgressCard displays AI Startup Analysis banner only when onboardingCompleted is false", () => {
    const project = makeProject();

    mockUseStartup.mockReturnValue({
      updateProject: vi.fn(),
      addBlocker: vi.fn(),
      toggleBlockerResolved: vi.fn(),
      deleteBlocker: vi.fn(),
      onboardingCompleted: false,
    });
    const { rerender } = render(<ProgressCard project={project} />);

    expect(
      screen.getByText(/Complete your AI Startup Analysis to tailor this workspace/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Complete AI Startup Analysis/i })
    ).toHaveAttribute("href", "/onboarding");

    mockUseStartup.mockReturnValue({
      updateProject: vi.fn(),
      addBlocker: vi.fn(),
      toggleBlockerResolved: vi.fn(),
      deleteBlocker: vi.fn(),
      onboardingCompleted: true,
    });
    rerender(<ProgressCard project={project} />);

    expect(
      screen.queryByText(/Complete your AI Startup Analysis to tailor this workspace/i)
    ).not.toBeInTheDocument();
  });
});
