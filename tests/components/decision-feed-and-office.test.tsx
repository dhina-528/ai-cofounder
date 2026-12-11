// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const mockUseStartup = vi.fn();

vi.mock("@/context/StartupContext", () => ({
  useStartup: () => mockUseStartup(),
}));

import { DecisionFeed } from "@/components/agents/DecisionFeed";
import { VirtualOffice } from "@/components/agents/VirtualOffice";

describe("DecisionFeed & VirtualOffice real-data-only rendering", () => {
  it("renders honest empty states instead of fake seed events or fake desk thoughts when executionLogs is empty", () => {
    mockUseStartup.mockReturnValue({
      isHydrated: true,
      isAuthenticated: false,
      activeWorkspaceId: null,
      executionLogs: [],
      tasks: [],
      agents: [
        {
          id: "vanguard-strategy",
          displayName: "Alex Vanguard",
          role: "Chief of Staff",
          department: "strategy",
          avatar: "⚡",
          color: "#c9a84c",
          model: "gpt-4o-mini",
          enabled: true,
          schedule: "Daily 08:30",
          status: "idle",
          skills: [],
          systemPrompt: "",
          routines: [],
        },
      ],
      runStandingRoutine: vi.fn(),
      switchWorkspace: vi.fn(),
    });

    const { container } = render(
      <div>
        <DecisionFeed />
        <VirtualOffice />
      </div>
    );

    expect(
      screen.getByText(/No persisted agent executions yet/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No persisted executions yet\./i)
    ).toBeInTheDocument();
    expect(container.textContent).not.toContain("Standing routine initialized");
    expect(container.textContent).not.toContain("Balancing sprint tasks for Month 1");
  });
});
