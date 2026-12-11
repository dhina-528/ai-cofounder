import type { Blocker } from "@/types/startup";
import type { Milestone } from "@/types/milestone";
import type { Task } from "@/types/task";

/**
 * Checks whether assigning `candidateDeps` to `taskId` would introduce
 * a direct self-dependency or transitive dependency cycle.
 */
export function hasCircularDependency(
  tasks: Array<Pick<Task, "id" | "dependsOnTaskIds">>,
  taskId: string,
  candidateDeps: string[]
): boolean {
  if (!taskId || candidateDeps.length === 0) {
    return false;
  }

  if (candidateDeps.includes(taskId)) {
    return true;
  }

  const depMap = new Map<string, string[]>();
  for (const task of tasks) {
    depMap.set(task.id, task.dependsOnTaskIds ?? []);
  }
  depMap.set(taskId, candidateDeps);

  const visited = new Set<string>();
  const stack = [...candidateDeps];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    const nextDeps = depMap.get(current) ?? [];
    for (const next of nextDeps) {
      if (next === taskId) {
        return true;
      }
      if (!visited.has(next)) {
        stack.push(next);
      }
    }
  }

  return false;
}

/**
 * Returns the incomplete dependency tasks blocking `task`.
 */
export function getBlockingDependencies<
  T extends Pick<Task, "id" | "status" | "title">
>(tasks: T[], task: Pick<Task, "dependsOnTaskIds">): T[] {
  const deps = task.dependsOnTaskIds ?? [];
  if (deps.length === 0) {
    return [];
  }

  const byId = new Map(tasks.map((t) => [t.id, t]));
  const blocking: T[] = [];
  const seen = new Set<string>();

  for (const depId of deps) {
    if (seen.has(depId)) continue;
    seen.add(depId);
    const depTask = byId.get(depId);
    if (depTask && depTask.status !== "completed") {
      blocking.push(depTask);
    }
  }

  return blocking;
}

function shiftTargetDate(targetDate: string, days: number): string {
  const trimmed = targetDate.trim();
  const isoMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      parsed.setUTCDate(parsed.getUTCDate() + days);
      return parsed.toISOString().split("T")[0];
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(trimmed)) {
    parsed.setUTCDate(parsed.getUTCDate() + days);
    return parsed.toISOString().split("T")[0];
  }

  const dayMatch = /^Day\s+(\d+)$/i.exec(trimmed);
  if (dayMatch) {
    const nextDay = Number.parseInt(dayMatch[1], 10) + days;
    return `Day ${nextDay}`;
  }

  const cleanBase = trimmed.replace(/\s*\(\+\d+d\)$/i, "");
  return cleanBase ? `${cleanBase} (+${days}d)` : `+${days}d`;
}

function isTargetDateOverdue(targetDate: string, nowMs: number): boolean {
  const trimmed = targetDate.trim();
  const isoMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const parsed = Date.parse(`${isoMatch[1]}T23:59:59.999Z`);
    return !Number.isNaN(parsed) && parsed < nowMs;
  }
  if (/\d{4}/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return !Number.isNaN(parsed) && parsed < nowMs;
  }
  return false;
}

export interface AdaptiveRescheduleResult {
  milestones: Milestone[];
  adjustmentsSummary: string;
  delayedCount: number;
}

/**
 * Evaluates milestone progress, blocked task dependencies, and active blockers
 * to mark stalled/high-blocker milestones as "delayed" and shift targetDate by +7 or +14 days.
 */
export function computeAdaptiveReschedule(
  milestones: Milestone[],
  tasks: Task[],
  blockers: Blocker[],
  now: Date = new Date()
): AdaptiveRescheduleResult {
  const nowMs = now.getTime();
  const activeBlockers = blockers.filter((b) => !b.resolved);
  const highBlockers = activeBlockers.filter((b) => b.severity === "high");

  const firstActiveMilestoneId =
    milestones.find((m) => m.status === "in_progress")?.id ??
    milestones.find((m) => m.status !== "completed")?.id;

  const adjustmentNotes: string[] = [];
  let delayedCount = 0;

  const updatedMilestones: Milestone[] = milestones.map((milestone) => {
    if (milestone.status === "completed") {
      return milestone;
    }

    const milestoneTasks = tasks.filter((t) => t.milestoneId === milestone.id);
    const incompleteTasks = milestoneTasks.filter((t) => t.status !== "completed");
    const blockedTasks = incompleteTasks.filter(
      (t) => getBlockingDependencies(tasks, t).length > 0
    );
    const urgentIncomplete = incompleteTasks.filter(
      (t) => t.priority === "urgent" || t.priority === "high"
    );

    const overdue =
      milestone.progressPercent < 100 &&
      isTargetDateOverdue(milestone.targetDate, nowMs);

    const isPrimaryActive = milestone.id === firstActiveMilestoneId;
    const hasHighBlockerImpact = isPrimaryActive && highBlockers.length > 0;
    const hasMultiBlockerStall =
      isPrimaryActive && activeBlockers.length >= 2 && milestone.progressPercent < 50;
    const hasDependencyBottleneck = blockedTasks.length > 0;
    const hasUrgentOverload =
      milestone.status === "in_progress" &&
      milestone.progressPercent < 40 &&
      urgentIncomplete.length >= 3;

    const shouldDelay =
      milestone.status === "delayed" ||
      hasHighBlockerImpact ||
      hasMultiBlockerStall ||
      hasDependencyBottleneck ||
      hasUrgentOverload ||
      overdue;

    if (!shouldDelay) {
      return milestone;
    }

    const shiftDays =
      highBlockers.length > 0 || blockedTasks.length >= 2 || (overdue && milestone.progressPercent < 50)
        ? 14
        : 7;

    const nextTargetDate = shiftTargetDate(milestone.targetDate, shiftDays);
    delayedCount += 1;

    const reasons: string[] = [];
    if (hasHighBlockerImpact) {
      reasons.push(`${highBlockers.length} high-severity blocker(s)`);
    } else if (hasMultiBlockerStall) {
      reasons.push(`${activeBlockers.length} unresolved blockers`);
    }
    if (hasDependencyBottleneck) {
      reasons.push(`${blockedTasks.length} dependency-blocked task(s)`);
    }
    if (overdue) {
      reasons.push("past target date");
    }
    if (hasUrgentOverload) {
      reasons.push(`${urgentIncomplete.length} urgent/high open tasks`);
    }
    if (reasons.length === 0) {
      reasons.push("stalled progress");
    }

    adjustmentNotes.push(
      `Month ${milestone.month} ("${milestone.title}") marked delayed and shifted +${shiftDays}d to ${nextTargetDate} (${reasons.join(", ")})`
    );

    return {
      ...milestone,
      status: "delayed",
      targetDate: nextTargetDate,
    };
  });

  const adjustmentsSummary =
    delayedCount > 0
      ? `Rescheduled ${delayedCount} milestone(s): ${adjustmentNotes.join("; ")}.`
      : "All active milestones are on track; no schedule adjustments required.";

  return {
    milestones: updatedMilestones,
    adjustmentsSummary,
    delayedCount,
  };
}
