import { describe, it, expect } from "vitest";
import {
  wouldCreateCycle,
  analyzeBlockerImpact,
} from "@/lib/execution/adaptive-planner";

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
      { id: "m1", title: "Foundation", monthNumber: 1, targetDate: new Date(), isFounderApproved: true },
      { id: "m2", title: "MVP Launch", monthNumber: 2, targetDate: new Date(), isFounderApproved: false },
    ];

    const report = analyzeBlockerImpact(tasks, edges, milestones, "t1");
    expect(report).not.toBeNull();
    expect(report!.affectedTasks.map((t) => t.id)).toEqual(["t2", "t3"]);
    expect(report!.affectedMilestones).toHaveLength(2);
    expect(report!.affectedMilestones[0].requiresApprovalToShift).toBe(true);
    expect(report!.recommendations.some((r) => r.includes("founder approval"))).toBe(true);
  });
});
