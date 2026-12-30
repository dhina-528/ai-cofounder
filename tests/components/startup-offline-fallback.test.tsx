// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

const mockUseSession = vi.fn();

vi.mock("next-auth/react", () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
  useSession: () => mockUseSession(),
}));

import { StartupProvider, useStartup } from "@/context/StartupContext";

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  React.createElement(StartupProvider, null, children);

describe("StartupProvider offline PostgreSQL fallback", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockUseSession.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "user-1", name: "Ada Founder", email: "ada@example.com" } },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    cleanup();
  });

  it("switches into Demo fallback mode on 503 DATABASE_UNAVAILABLE without console.error and recovers on retryDatabaseConnection", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    let failDb = true;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/workspaces") {
        if (failDb) {
          return new Response(
            JSON.stringify({
              error: "PostgreSQL database is currently unavailable.",
              code: "DATABASE_UNAVAILABLE",
            }),
            { status: 503, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            workspaces: [
              {
                id: "ws-live-1",
                name: "CloudOps AI",
                tagline: "Live DB workspace",
                stage: "mvp",
                role: "OWNER",
                progressPercent: 40,
                readinessScore: 72,
                onboardingCompleted: true,
                updatedAt: new Date().toISOString(),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "/api/workspaces/ws-live-1") {
        return new Response(
          JSON.stringify({
            state: {
              project: {
                name: "CloudOps AI",
                tagline: "Live DB workspace",
                targetMarket: "DevOps teams",
                stage: "mvp",
                currentWeeklyGoal: "Ship v1",
                progressPercent: 40,
                readinessScore: 72,
                founder: { name: "Ada Founder", role: "Founder" },
                metrics: {
                  interviewsCompleted: 6,
                  waitlistCount: 25,
                  mvpProgress: 40,
                  tasksRemainingThisWeek: 3,
                },
                blockers: [],
              },
              milestones: [],
              tasks: [],
              onboardingCompleted: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "/api/workspaces/ws-live-1/pending-actions") {
        return new Response(JSON.stringify({ pendingActions: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const { result } = renderHook(() => useStartup(), { wrapper });

    await waitFor(() => expect(result.current.isHydrated).toBe(true));

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.dbOfflineFallback).toBe(true);
    expect(result.current.activeWorkspaceId).toBeNull();
    expect(result.current.project.name).toBeTruthy();
    expect(errorSpy).not.toHaveBeenCalled();

    // Edits made while DB is offline persist to localStorage
    act(() => {
      result.current.addTask({
        title: "Offline resilience task",
        status: "todo",
        priority: "high",
        category: "product",
        dueDate: "This Week",
      });
    });

    await waitFor(() => {
      const saved = window.localStorage.getItem("ai_cofounder_data_v2");
      expect(saved).toContain("Offline resilience task");
    });

    // Bring DB back online and retry connection
    failDb = false;
    await act(async () => {
      await result.current.retryDatabaseConnection();
    });

    await waitFor(() => {
      expect(result.current.dbOfflineFallback).toBe(false);
      expect(result.current.activeWorkspaceId).toBe("ws-live-1");
      expect(result.current.project.name).toBe("CloudOps AI");
    });

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
