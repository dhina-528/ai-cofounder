// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import {
  StartupProvider,
  useStartup,
  recalculateMilestones,
  recalculateProjectMetrics,
  applyScopeReductionBonus,
} from "@/context/StartupContext";
import { initialStartupProject, initialMilestones, initialTasks } from "@/lib/mock-data";
import type { Milestone } from "@/types/milestone";
import type { StartupProject } from "@/types/startup";
import type { Task } from "@/types/task";

vi.mock("next-auth/react", () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
  useSession: () => ({ data: null, status: "unauthenticated" }),
}));

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  React.createElement(StartupProvider, null, children);

describe("recalculateMilestones", () => {
  it("computes milestone progress and transitions statuses accurately", () => {
    const milestones: Milestone[] = [
      { ...initialMilestones[0], id: "m-1", status: "planned", progressPercent: 0 },
      { ...initialMilestones[1], id: "m-2", status: "completed", progressPercent: 100 },
      { ...initialMilestones[2], id: "m-3", status: "planned", progressPercent: 0 },
    ];
    const tasks: Task[] = [
      { ...initialTasks[0], id: "t-1", milestoneId: "m-1", status: "completed" },
      { ...initialTasks[0], id: "t-2", milestoneId: "m-1", status: "todo" },
      { ...initialTasks[0], id: "t-3", milestoneId: "m-2", status: "todo" },
    ];

    const updated = recalculateMilestones(milestones, tasks);

    expect(updated[0].progressPercent).toBe(50);
    expect(updated[0].status).toBe("in_progress");

    // Reverts completed milestone back to in_progress if tasks are incomplete
    expect(updated[1].progressPercent).toBe(0);
    expect(updated[1].status).toBe("in_progress");

    // Leaves milestone with no assigned tasks untouched
    expect(updated[2]).toBe(milestones[2]);

    // Completes milestone when all assigned tasks are completed
    const allDoneTasks: Task[] = [
      { ...initialTasks[0], id: "t-1", milestoneId: "m-1", status: "completed" },
      { ...initialTasks[0], id: "t-2", milestoneId: "m-1", status: "completed" },
    ];
    const completedResult = recalculateMilestones(milestones, allDoneTasks);
    expect(completedResult[0].progressPercent).toBe(100);
    expect(completedResult[0].status).toBe("completed");
  });
});

describe("recalculateProjectMetrics & readinessScore clamping (35..99)", () => {
  it("clamps readinessScore to minimum 35 when tasks/interviews are zero or bonus is negative", () => {
    const base: StartupProject = {
      ...initialStartupProject,
      metrics: { ...initialStartupProject.metrics, interviewsCompleted: 0 },
    };

    const resultZero = recalculateProjectMetrics(base, [], 0);
    expect(resultZero.progressPercent).toBe(0);
    expect(resultZero.metrics.mvpProgress).toBe(0);
    expect(resultZero.metrics.tasksRemainingThisWeek).toBe(0);
    expect(resultZero.readinessScore).toBe(35);

    const resultNegativeBonus = recalculateProjectMetrics(base, [], -25);
    expect(resultNegativeBonus.readinessScore).toBe(35);
  });

  it("clamps readinessScore to maximum 99 and caps interviewBonus at 20", () => {
    const allCompleted: Task[] = [
      { ...initialTasks[0], id: "t-1", status: "completed" },
      { ...initialTasks[0], id: "t-2", status: "completed" },
    ];
    const base: StartupProject = {
      ...initialStartupProject,
      metrics: { ...initialStartupProject.metrics, interviewsCompleted: 25 },
    };

    // 35 + 45 (100% tasks) + 20 (capped interviews) + 10 (bonus) = 110 -> clamped to 99
    const maxed = recalculateProjectMetrics(base, allCompleted, 10);
    expect(maxed.progressPercent).toBe(100);
    expect(maxed.metrics.mvpProgress).toBe(100);
    expect(maxed.metrics.tasksRemainingThisWeek).toBe(0);
    expect(maxed.readinessScore).toBe(99);

    // Verify interviewBonus caps at 20 (10 interviews == 25 interviews when tasks=0, bonus=0)
    const tenInterviews = recalculateProjectMetrics(
      {
        ...initialStartupProject,
        metrics: { ...initialStartupProject.metrics, interviewsCompleted: 10 },
      },
      [],
      0
    );
    const twentyFiveInterviews = recalculateProjectMetrics(base, [], 0);
    expect(tenInterviews.readinessScore).toBe(55);
    expect(twentyFiveInterviews.readinessScore).toBe(55);
  });
});

describe("applyScopeReductionBonus", () => {
  it("grants +5 once per distinct routine ID and caps total bonus at +10", () => {
    const appliedIds = new Set<string>();
    let bonus = 0;

    // First routine -> +5
    const r1 = applyScopeReductionBonus(bonus, appliedIds, "routine-scope-1");
    expect(r1).toEqual({ nextBonus: 5, applied: true });
    bonus = r1.nextBonus;

    // Repeat of same routine -> no extra bonus
    const r1Repeat = applyScopeReductionBonus(bonus, appliedIds, "routine-scope-1");
    expect(r1Repeat).toEqual({ nextBonus: 5, applied: false });
    bonus = r1Repeat.nextBonus;

    // Second distinct routine -> +5 (total 10)
    const r2 = applyScopeReductionBonus(bonus, appliedIds, "routine-scope-2");
    expect(r2).toEqual({ nextBonus: 10, applied: true });
    bonus = r2.nextBonus;

    // Third distinct routine -> capped at +10
    const r3 = applyScopeReductionBonus(bonus, appliedIds, "routine-scope-3");
    expect(r3).toEqual({ nextBonus: 10, applied: false });
  });
});

describe("StartupContext blockers, updateProject, and scope_reduction bonus cap", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("supports adding, resolving/reopening, and deleting blockers optimistically", async () => {
    const { result } = renderHook(() => useStartup(), { wrapper });
    await waitFor(() => expect(result.current.isHydrated).toBe(true));

    const initialCount = result.current.project.blockers.length;

    // Blank/whitespace titles should be ignored
    act(() => {
      result.current.addBlocker("   ", "high", "Ignore me");
    });
    expect(result.current.project.blockers).toHaveLength(initialCount);

    // Add valid blocker
    act(() => {
      result.current.addBlocker(
        "  Low outbound reply rate  ",
        "high",
        "  Test zero-pitch hook  "
      );
    });
    expect(result.current.project.blockers).toHaveLength(initialCount + 1);
    const added =
      result.current.project.blockers[result.current.project.blockers.length - 1];
    expect(added.title).toBe("Low outbound reply rate");
    expect(added.severity).toBe("high");
    expect(added.suggestedAction).toBe("Test zero-pitch hook");
    expect(added.resolved).toBe(false);

    // Toggle resolved -> true -> false
    act(() => {
      result.current.toggleBlockerResolved(added.id);
    });
    expect(
      result.current.project.blockers.find((b) => b.id === added.id)?.resolved
    ).toBe(true);

    act(() => {
      result.current.toggleBlockerResolved(added.id);
    });
    expect(
      result.current.project.blockers.find((b) => b.id === added.id)?.resolved
    ).toBe(false);

    // Delete blocker
    act(() => {
      result.current.deleteBlocker(added.id);
    });
    expect(result.current.project.blockers).toHaveLength(initialCount);
    expect(
      result.current.project.blockers.find((b) => b.id === added.id)
    ).toBeUndefined();
  });

  it("recalculates readinessScore when updateProject changes interviewsCompleted", async () => {
    const { result } = renderHook(() => useStartup(), { wrapper });
    await waitFor(() => expect(result.current.isHydrated).toBe(true));

    // Initial mock data has 14 interviews (bonus already capped at 20).
    // Drop to 0 interviews -> readinessScore decreases by 20.
    act(() => {
      result.current.updateProject({
        metrics: {
          ...result.current.project.metrics,
          interviewsCompleted: 0,
        },
      });
    });

    const scoreAtZero = result.current.project.readinessScore;
    expect(result.current.project.metrics.interviewsCompleted).toBe(0);

    // Increase to 8 interviews -> interviewBonus = +16 -> readinessScore increases by 16.
    act(() => {
      result.current.updateProject({
        metrics: {
          ...result.current.project.metrics,
          interviewsCompleted: 8,
        },
      });
    });

    expect(result.current.project.metrics.interviewsCompleted).toBe(8);
    expect(result.current.project.readinessScore).toBe(scoreAtZero + 16);
  });

  it("grants scope_reduction +5 bonus only once per routine ID and caps at +10", async () => {
    const { result } = renderHook(() => useStartup(), { wrapper });
    await waitFor(() => expect(result.current.isHydrated).toBe(true));

    // Reset interviews to 0 so readinessScore stays well below 99
    act(() => {
      result.current.updateProject({
        metrics: {
          ...result.current.project.metrics,
          interviewsCompleted: 0,
        },
      });
    });

    const baselineWithoutBonus = recalculateProjectMetrics(
      result.current.project,
      result.current.tasks,
      0
    ).readinessScore;

    // 1st run of routine-scope-reduction -> +5 bonus
    await act(async () => {
      await result.current.runStandingRoutine("routine-scope-reduction");
    });

    const expectedAfterFirst = recalculateProjectMetrics(
      result.current.project,
      result.current.tasks,
      5
    ).readinessScore;
    expect(result.current.project.readinessScore).toBe(expectedAfterFirst);
    expect(result.current.project.readinessScore).toBeGreaterThanOrEqual(
      baselineWithoutBonus
    );

    // 2nd run of SAME routine-scope-reduction -> bonus stays at +5 (does NOT stack to +10)
    await act(async () => {
      await result.current.runStandingRoutine("routine-scope-reduction");
    });

    const expectedAfterRepeat = recalculateProjectMetrics(
      result.current.project,
      result.current.tasks,
      5
    ).readinessScore;
    expect(result.current.project.readinessScore).toBe(expectedAfterRepeat);

    // Add two custom agents with distinct scope_reduction routines
    act(() => {
      result.current.addCustomAgent({
        displayName: "Scope Guard 2",
        role: "Scope Reviewer",
        department: "product",
        avatar: "🛠️",
        color: "#10B981",
        model: "claude-3-5-sonnet",
        enabled: true,
        schedule: "Weekly",
        skills: ["Scope Triage"],
        systemPrompt: "Keep MVP focused.",
        routines: [
          {
            id: "routine-scope-custom-2",
            agentId: "custom-2",
            name: "Scope Cut 2",
            description: "Cut scope 2",
            schedule: "Weekly",
            status: "ready",
            actionType: "scope_reduction",
          },
        ],
      });
      result.current.addCustomAgent({
        displayName: "Scope Guard 3",
        role: "Scope Reviewer",
        department: "product",
        avatar: "🛠️",
        color: "#10B981",
        model: "claude-3-5-sonnet",
        enabled: true,
        schedule: "Weekly",
        skills: ["Scope Triage"],
        systemPrompt: "Keep MVP focused.",
        routines: [
          {
            id: "routine-scope-custom-3",
            agentId: "custom-3",
            name: "Scope Cut 3",
            description: "Cut scope 3",
            schedule: "Weekly",
            status: "ready",
            actionType: "scope_reduction",
          },
        ],
      });
    });

    // 2nd distinct scope_reduction routine -> +5 (total +10)
    await act(async () => {
      await result.current.runStandingRoutine("routine-scope-custom-2");
    });
    const expectedAtCap = recalculateProjectMetrics(
      result.current.project,
      result.current.tasks,
      10
    ).readinessScore;
    expect(result.current.project.readinessScore).toBe(expectedAtCap);

    // 3rd distinct scope_reduction routine -> capped at +10 (NOT +15)
    await act(async () => {
      await result.current.runStandingRoutine("routine-scope-custom-3");
    });
    const expectedStillAtCap = recalculateProjectMetrics(
      result.current.project,
      result.current.tasks,
      10
    ).readinessScore;
    expect(result.current.project.readinessScore).toBe(expectedStillAtCap);
  });
});
