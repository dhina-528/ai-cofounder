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

  it("transitions mid-session into Demo fallback without rolling back edits when a workspace mutation returns 503", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/workspaces") {
        return new Response(
          JSON.stringify({
            workspaces: [
              {
                id: "ws-live-1",
                name: "CloudOps AI",
                tagline: "Live DB workspace",
                stage: "mvp",
                role: "OWNER",
                progressPercent: 0,
                readinessScore: 50,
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
                id: "ws-live-1",
                name: "CloudOps AI",
                tagline: "Live DB workspace",
                targetMarket: "DevOps teams",
                stage: "mvp",
                currentWeeklyGoal: "Ship v1",
                progressPercent: 0,
                readinessScore: 50,
                createdAt: "2026-12-30",
                updatedAt: "2026-12-30",
                founder: { name: "Ada Founder", role: "Founder" },
                metrics: {
                  interviewsCompleted: 2,
                  waitlistCount: 10,
                  mvpProgress: 10,
                  tasksRemainingThisWeek: 1,
                },
                blockers: [],
              },
              milestones: [
                {
                  id: "m-1",
                  month: 1,
                  monthName: "Month 1",
                  title: "Discovery",
                  description: "Validate problem",
                  targetDate: "2027-01-30",
                  status: "in_progress",
                  progressPercent: 0,
                  keyDeliverables: [],
                },
              ],
              tasks: [
                {
                  id: "task-1",
                  milestoneId: "m-1",
                  title: "Run 5 interviews",
                  status: "todo",
                  priority: "high",
                  category: "validation",
                  dueDate: "This Week",
                },
              ],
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
      // Simulate mid-session PostgreSQL outage on subsequent mutations
      return new Response(
        JSON.stringify({
          error: "PostgreSQL database is currently unavailable.",
          code: "DATABASE_UNAVAILABLE",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const { result } = renderHook(() => useStartup(), { wrapper });

    await waitFor(() => expect(result.current.isHydrated).toBe(true));
    expect(result.current.dbOfflineFallback).toBe(false);
    expect(result.current.activeWorkspaceId).toBe("ws-live-1");

    // Toggle task while DB goes offline mid-session -> preserves completion & enters fallback
    let toggleRes: { ok: boolean; error?: string } | undefined;
    await act(async () => {
      toggleRes = await result.current.toggleTaskStatus("task-1");
    });

    expect(toggleRes?.ok).toBe(true);
    await waitFor(() => {
      expect(result.current.dbOfflineFallback).toBe(true);
      expect(result.current.activeWorkspaceId).toBeNull();
      expect(result.current.tasks.find((t) => t.id === "task-1")?.status).toBe(
        "completed"
      );
    });

    await waitFor(() => {
      const saved = window.localStorage.getItem("ai_cofounder_data_v2");
      expect(saved).toContain('"status":"completed"');
    });

    // Running a skill while offline also succeeds via local fallback
    let skillRes: Awaited<ReturnType<typeof result.current.runSkill>> | undefined;
    await act(async () => {
      skillRes = await result.current.runSkill("seo-audit");
    });

    expect(skillRes?.mode).toBe("fallback");
    expect(skillRes?.artifact.title).toBeTruthy();
    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
