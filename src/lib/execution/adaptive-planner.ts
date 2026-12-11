export interface TaskNode {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: Date | null;
  milestoneId: string | null;
}

export interface DependencyEdge {
  id: string;
  predecessorId: string;
  successorId: string;
  type: string;
}

export interface MilestoneNode {
  id: string;
  title: string;
  monthNumber: number;
  targetDate: Date;
  isFounderApproved: boolean;
}

export interface BlockerImpactReport {
  sourceTask: TaskNode;
  affectedTasks: TaskNode[];
  affectedMilestones: Array<{
    milestone: MilestoneNode;
    requiresApprovalToShift: boolean;
  }>;
  recommendations: string[];
}

/**
 * Checks whether adding edge (predecessorId -> successorId) creates a cycle.
 */
export function wouldCreateCycle(
  edges: Array<{ predecessorId: string; successorId: string }>,
  predecessorId: string,
  successorId: string
): boolean {
  if (predecessorId === successorId) return true;

  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.predecessorId) ?? [];
    list.push(e.successorId);
    adj.set(e.predecessorId, list);
  }

  // If predecessorId is reachable from successorId, adding predecessorId -> successorId closes a cycle
  const visited = new Set<string>();
  const queue = [successorId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === predecessorId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of adj.get(current) ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }
  return false;
}

/**
 * Computes downstream tasks and milestones impacted when a task is blocked or delayed.
 */
export function analyzeBlockerImpact(
  tasks: TaskNode[],
  edges: DependencyEdge[],
  milestones: MilestoneNode[],
  sourceTaskId: string
): BlockerImpactReport | null {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const sourceTask = taskMap.get(sourceTaskId);
  if (!sourceTask) return null;

  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.predecessorId) ?? [];
    list.push(e.successorId);
    adj.set(e.predecessorId, list);
  }

  const visited = new Set<string>();
  const queue = [...(adj.get(sourceTaskId) ?? [])];
  const affectedTasks: TaskNode[] = [];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const t = taskMap.get(id);
    if (t) affectedTasks.push(t);
    for (const next of adj.get(id) ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }

  const affectedMilestoneIds = new Set<string>();
  if (sourceTask.milestoneId) affectedMilestoneIds.add(sourceTask.milestoneId);
  for (const t of affectedTasks) {
    if (t.milestoneId) affectedMilestoneIds.add(t.milestoneId);
  }

  const affectedMilestones = milestones
    .filter((m) => affectedMilestoneIds.has(m.id))
    .map((milestone) => ({
      milestone,
      requiresApprovalToShift: milestone.isFounderApproved,
    }));

  const recommendations: string[] = [];
  if (affectedTasks.length > 0) {
    recommendations.push(
      `Unblock "${sourceTask.title}" as top priority; ${affectedTasks.length} downstream task(s) depend on it.`
    );
    recommendations.push(
      `Parallelize non-dependent tasks or split "${sourceTask.title}" into a smaller deliverable to prevent cascade delay.`
    );
  } else {
    recommendations.push(
      `No downstream task dependencies detected for "${sourceTask.title}". Resolve or re-scope within current sprint.`
    );
  }

  for (const am of affectedMilestones) {
    if (am.requiresApprovalToShift) {
      recommendations.push(
        `Milestone "Month ${am.milestone.monthNumber}: ${am.milestone.title}" is founder-approved. Queue a schedule change request for founder approval before shifting its target date.`
      );
    }
  }

  return {
    sourceTask,
    affectedTasks,
    affectedMilestones,
    recommendations,
  };
}
