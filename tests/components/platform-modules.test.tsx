// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const mockPush = vi.fn();
const mockUseStartup = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/context/StartupContext", () => ({
  useStartup: () => mockUseStartup(),
}));

import { CommandPalette } from "@/components/layout/CommandPalette";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { SpecialistTeamPanel } from "@/components/agents/SpecialistTeamPanel";

describe("Unified Platform UI Modules", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseStartup.mockReturnValue({
      isAuthenticated: true,
      activeWorkspaceId: "ws-1",
      isHydrated: true,
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
  });

  it("CommandPalette filters modules and navigates on selection", () => {
    const onClose = vi.fn();
    render(<CommandPalette open={true} onClose={onClose} />);

    const input = screen.getByLabelText("Filter modules");
    fireEvent.change(input, { target: { value: "Finance" } });

    const financeBtn = screen.getByRole("button", { name: /Finance & Runway Intelligence/i });
    fireEvent.click(financeBtn);

    expect(mockPush).toHaveBeenCalledWith("/finance");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("WorkspacePlatformShell enforces sign-in gate when unauthenticated and renders children when authenticated", () => {
    mockUseStartup.mockReturnValue({
      isAuthenticated: false,
      activeWorkspaceId: null,
      isHydrated: true,
    });

    const { rerender } = render(
      <WorkspacePlatformShell title="Finance">
        <div>Secret Metrics</div>
      </WorkspacePlatformShell>
    );
    expect(screen.getByText(/Sign in to access Finance/i)).toBeInTheDocument();
    expect(screen.queryByText("Secret Metrics")).not.toBeInTheDocument();

    mockUseStartup.mockReturnValue({
      isAuthenticated: true,
      activeWorkspaceId: "ws-1",
      isHydrated: true,
    });

    rerender(
      <WorkspacePlatformShell title="Finance">
        <div>Secret Metrics</div>
      </WorkspacePlatformShell>
    );
    expect(screen.getByText("Secret Metrics")).toBeInTheDocument();
  });

  it("WorkspacePlatformShell renders Demo Mode offline banner and retry action when DB is offline", () => {
    const mockRetry = vi.fn().mockResolvedValue(undefined);
    mockUseStartup.mockReturnValue({
      isAuthenticated: true,
      activeWorkspaceId: null,
      isHydrated: true,
      dbOfflineFallback: true,
      retryDatabaseConnection: mockRetry,
    });

    render(
      <WorkspacePlatformShell title="Finance">
        <div>Secret Metrics</div>
      </WorkspacePlatformShell>
    );

    expect(
      screen.getByText(/Database Offline — Demo Mode Active/i)
    ).toBeInTheDocument();
    expect(screen.queryByText("Secret Metrics")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Retry Connection/i }));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it("SpecialistTeamPanel fetches and displays all 6 specialist agents including FINN and LEGALIS", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          agents: [
            { id: "1", agentKey: "ALEX", displayName: "ALEX", role: "Strategy", department: "strategy", modelPreference: "strategic", enabled: true },
            { id: "2", agentKey: "SCOUT", displayName: "SCOUT", role: "Research", department: "research", modelPreference: "research", enabled: true },
            { id: "3", agentKey: "PULSE", displayName: "PULSE", role: "Growth", department: "growth", modelPreference: "creative", enabled: true },
            { id: "4", agentKey: "NEXUS", displayName: "NEXUS", role: "Product", department: "product", modelPreference: "strategic", enabled: true },
            { id: "5", agentKey: "FINN", displayName: "FINN", role: "Finance", department: "finance", modelPreference: "analytical", enabled: true },
            { id: "6", agentKey: "LEGALIS", displayName: "LEGALIS", role: "Legal", department: "legal", modelPreference: "analytical", enabled: true },
          ],
          executions: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;

    render(<SpecialistTeamPanel />);

    await waitFor(() => {
      expect(screen.getByText("FINN")).toBeInTheDocument();
      expect(screen.getByText("LEGALIS")).toBeInTheDocument();
    });
    expect(screen.getByText("ALEX")).toBeInTheDocument();
    expect(screen.getByText("SCOUT")).toBeInTheDocument();
    expect(screen.getByText("PULSE")).toBeInTheDocument();
    expect(screen.getByText("NEXUS")).toBeInTheDocument();
  });
});
