// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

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

import { AssistantAvatar3D } from "@/components/agents/AssistantAvatar3D";
import { SquadAssignmentStage } from "@/components/agents/SquadAssignmentStage";
import { HeroSection } from "@/components/landing/HeroSection";
import {
  ASSISTANT_COFOUNDERS,
  loadProjectAiAssignment,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";

describe("3D Assistant Co-Founder Animations & Project AI Assignment", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders a unique 3D animation archetype for each of the 6 assistant co-founder AIs", () => {
    render(
      <div>
        {ASSISTANT_COFOUNDERS.map((spec) => (
          <AssistantAvatar3D
            key={spec.key}
            agentKeyOrId={spec.key}
            state="assigned"
          />
        ))}
      </div>
    );

    const expectedArchetypes: Record<string, string> = {
      alex: "gyroscope",
      scout: "radar",
      pulse: "thruster",
      nexus: "cube",
      finn: "ledger",
      legalis: "shield",
    };

    for (const [key, archetype] of Object.entries(expectedArchetypes)) {
      const el = screen.getByTestId(`assistant-3d-${key}`);
      expect(el).toHaveAttribute("data-archetype", archetype);
      expect(el).toHaveAttribute("data-state", "assigned");
    }
  });

  it("animates each assigned assistant co-founder AI sequentially after choosing project AI assignment", async () => {
    const onConfirm = vi.fn();
    let selectedCofounder = "jordan";
    let assigned: AssistantAgentKey[] = ["ALEX", "SCOUT", "NEXUS"];

    const { rerender } = render(
      <SquadAssignmentStage
        projectName="PulseOps AI"
        selectedCofounderId={selectedCofounder}
        onSelectCofounder={(id) => {
          selectedCofounder = id;
        }}
        assignedAgentKeys={assigned}
        onChangeAssignedAgents={(keys) => {
          assigned = keys;
        }}
        onConfirmAssignment={onConfirm}
      />
    );

    // Choose a different Lead Co-Founder (Layla Qur)
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Layla Qur/i }));
    });
    rerender(
      <SquadAssignmentStage
        projectName="PulseOps AI"
        selectedCofounderId={selectedCofounder}
        onSelectCofounder={(id) => {
          selectedCofounder = id;
        }}
        assignedAgentKeys={assigned}
        onChangeAssignedAgents={(keys) => {
          assigned = keys;
        }}
        onConfirmAssignment={onConfirm}
      />
    );

    // Clicking Layla Qur immediately activates ALEX takeover (running) & deploys remaining specialists
    expect(screen.getByTestId("assistant-3d-alex")).toHaveAttribute(
      "data-state",
      "running"
    );
    expect(screen.getByTestId("assistant-3d-scout")).toHaveAttribute(
      "data-state",
      "deploying"
    );

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    expect(screen.getByTestId("assistant-3d-scout")).toHaveAttribute(
      "data-state",
      "assigned"
    );

    // Confirm / replay the post-assignment per-assistant 3D animation explicitly
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Replay Squad Animation/i })
      );
    });

    expect(onConfirm).toHaveBeenCalledWith("layla", ["ALEX", "SCOUT", "NEXUS"]);

    // Persisted assignment matches chosen cofounder & squad
    const saved = loadProjectAiAssignment();
    expect(saved?.cofounderId).toBe("layla");
    expect(saved?.assignedAgentKeys).toEqual(["ALEX", "SCOUT", "NEXUS"]);

    // Staggered activation transitions remaining specialists from deploying -> assigned
    expect(screen.getByTestId("assistant-3d-scout")).toHaveAttribute(
      "data-state",
      "deploying"
    );

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    expect(screen.getByTestId("assistant-3d-alex")).toHaveAttribute(
      "data-state",
      "running"
    );
    expect(screen.getByTestId("assistant-3d-scout")).toHaveAttribute(
      "data-state",
      "assigned"
    );
    expect(screen.getByTestId("assistant-3d-nexus")).toHaveAttribute(
      "data-state",
      "assigned"
    );

    // Selecting an assistant card triggers the live Assistant Takeover Stage
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Select Kavin assistant/i })
      );
      vi.advanceTimersByTime(1200);
    });
    const takeoverStage = screen.getByTestId("assistant-takeover-stage");
    expect(takeoverStage).toHaveAttribute("data-active-assistant", "SCOUT");
    expect(
      screen.getByTestId("assistant-takeover-avatar-scout")
    ).toHaveAttribute("data-state", "running");
  });

  it("links HeroSection cofounder CTA to onboarding with the chosen cofounder query param and plays voice", async () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        mode: "browser_tts",
        fallbackText: "Hi, I'm Layla Qur.",
      }),
    }) as unknown as typeof fetch;

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        resume: vi.fn(),
        getVoices: () => [],
      },
    });
    (global as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string;
      rate = 1;
      pitch = 1;
      lang = "en-US";
      constructor(t: string) {
        this.text = t;
      }
    };

    try {
      render(<HeroSection />);
      fireEvent.click(screen.getByRole("button", { name: /Next cofounder/i }));

      const chooseLink = screen.getByRole("link", { name: /Choose Layla/i });
      expect(chooseLink).toHaveAttribute("href", "/onboarding?cofounder=layla");
      expect(screen.getByTestId("assistant-3d-alex")).toBeInTheDocument();
      expect(screen.getByTestId("assistant-3d-legalis")).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /Hear Layla/i }));
        await Promise.resolve();
      });

      expect(speakMock).toHaveBeenCalledTimes(1);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
