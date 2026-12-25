"use client";

import React, { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { getStatusBadgeColor } from "@/lib/utils";
import { useStartup } from "@/context/StartupContext";
import { getBlockingDependencies } from "@/lib/ai/adaptive-planner";
import type { Task } from "@/types/task";
import {
  CheckCircle2,
  Download,
  Plus,
  TrendingUp,
  CheckSquare,
  Square,
  CalendarClock,
  AlertTriangle,
  Link2,
  X,
} from "lucide-react";

export const RoadmapView: React.FC = () => {
  const {
    milestones: activeRoadmap,
    addMilestoneDeliverable,
    runAdaptiveReschedule,
    exportBlueprintJSON,
    exportInvestorUpdateMarkdown,
    exportGitHubIssuesCSV,
    tasks,
    toggleTaskStatus,
    updateTaskDependencies,
  } = useStartup();

  const [selectedMonth, setSelectedMonth] = useState<number | "all">("all");
  const [addedItemText, setAddedItemText] = useState("");
  const [targetMilestoneId, setTargetMilestoneId] = useState<string>(
    activeRoadmap[0]?.id || ""
  );
  const [isAddingDeliverable, setIsAddingDeliverable] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleResult, setRescheduleResult] = useState<{
    adjustmentsSummary: string[];
    delayedCount: number;
  } | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);

  const displayedMilestones =
    selectedMonth === "all"
      ? activeRoadmap
      : activeRoadmap.filter((m) => m.month === selectedMonth);

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addedItemText.trim() || !targetMilestoneId) return;

    addMilestoneDeliverable(targetMilestoneId, addedItemText.trim());
    setAddedItemText("");
    setIsAddingDeliverable(false);
  };

  const handleAdaptiveReschedule = async () => {
    if (!runAdaptiveReschedule) return;
    setIsRescheduling(true);
    setTaskError(null);
    try {
      const result = await runAdaptiveReschedule();
      setRescheduleResult(result);
    } catch (err) {
      setTaskError(
        err instanceof Error
          ? err.message
          : "Failed to run adaptive roadmap reschedule."
      );
    } finally {
      setIsRescheduling(false);
    }
  };

  const handleToggleTask = async (task: Task) => {
    setTaskError(null);
    const blocking =
      task.status !== "completed" ? getBlockingDependencies(tasks, task) : [];
    const res = await Promise.resolve(toggleTaskStatus(task.id));
    if (res && !res.ok) {
      setTaskError(
        res.error || "Cannot complete task while prerequisites are incomplete."
      );
      return;
    }
    if (blocking.length > 0) {
      setTaskError(
        `Blocked by incomplete prerequisite(s): ${blocking
          .map((b) => `"${b.title}"`)
          .join(", ")}`
      );
    }
  };

  const handleUpdateDependencies = async (
    taskId: string,
    nextDeps: string[]
  ) => {
    if (!updateTaskDependencies) return;
    setTaskError(null);
    const res = await updateTaskDependencies(taskId, nextDeps);
    if (res && !res.ok) {
      setTaskError(res.error || "Unable to update task dependencies.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <GlassCard
        hasReflection
        className="p-6 bg-gradient-to-r from-[#141410] via-[#1a1a15] to-[#0d0d0b] border-[rgba(201,168,76,0.22)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.3)]">
                Execution Framework
              </span>
              <span className="text-xs text-[#928a79]">90-Day Deterministic Sprint</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#fbf7ef]">
              Startup Execution Roadmap
            </h1>
            <p className="text-xs sm:text-sm text-[#d4cfc4] max-w-2xl leading-relaxed">
              Every month represents a validation barrier. Complete each phase sequentially to avoid building unneeded features before confirming buyer intent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={isRescheduling}
              onClick={handleAdaptiveReschedule}
              leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
            >
              {isRescheduling ? "Rescheduling..." : "Adaptive Reschedule"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!targetMilestoneId && activeRoadmap[0]) {
                  setTargetMilestoneId(activeRoadmap[0].id);
                }
                setIsAddingDeliverable(!isAddingDeliverable);
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Deliverable
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={exportInvestorUpdateMarkdown}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              title="Download Investor Update (.md)"
            >
              Investor Update (.md)
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={exportGitHubIssuesCSV}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              title="Download Sprint Tasks as CSV"
            >
              GitHub Issues (.csv)
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={exportBlueprintJSON}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              title="Export complete startup blueprint"
            >
              JSON Blueprint
            </Button>
          </div>
        </div>

        {/* Month Selector Filter Pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2 pt-4 border-t border-[rgba(201,168,76,0.16)]">
          <span className="text-xs text-[#928a79] mr-2 font-medium">Timeline View:</span>
          <button
            type="button"
            aria-pressed={selectedMonth === "all"}
            onClick={() => setSelectedMonth("all")}
            className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-all ${
              selectedMonth === "all"
                ? "bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.4)]"
                : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
            }`}
          >
            All 90 Days
          </button>
          {[1, 2, 3].map((num) => (
            <button
              type="button"
              key={num}
              aria-pressed={selectedMonth === num}
              onClick={() => setSelectedMonth(num)}
              className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-all ${
                selectedMonth === num
                  ? "bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.4)]"
                  : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
              }`}
            >
              Month {num}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Add Deliverable Modal / Form */}
      {isAddingDeliverable && (
        <form
          onSubmit={handleAddDeliverable}
          className="p-4 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.3)] space-y-3"
        >
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <input
              type="text"
              aria-label="New deliverable description"
              placeholder="New deliverable (e.g. Conduct pricing experiment with 10 leads)"
              value={addedItemText}
              onChange={(e) => setAddedItemText(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#e8c97a]"
              autoFocus
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                aria-label="Target milestone for deliverable"
                value={targetMilestoneId}
                onChange={(e) => setTargetMilestoneId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a]"
              >
                {activeRoadmap.map((m) => (
                  <option key={m.id} value={m.id}>
                    Month {m.month}: {m.title}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm" variant="primary">
                Add
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setIsAddingDeliverable(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Adaptive Reschedule Banner */}
      {rescheduleResult && (
        <div
          role="status"
          className="p-4 rounded-[2px] bg-[#141410]/95 border border-[rgba(201,168,76,0.3)] flex items-start justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#e8c97a]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#e8c97a]">
                Adaptive Reschedule Summary
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                {rescheduleResult.delayedCount} Delayed
              </span>
            </div>
            <ul className="space-y-1 text-xs text-[#f5f0e8]">
              {rescheduleResult.adjustmentsSummary.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setRescheduleResult(null)}
            aria-label="Dismiss reschedule summary"
            className="p-1 text-[#928a79] hover:text-[#fbf7ef] rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Dependency / Task Error Alert */}
      {taskError && (
        <div
          role="alert"
          className="p-3.5 rounded-[2px] bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{taskError}</span>
          </div>
          <button
            type="button"
            onClick={() => setTaskError(null)}
            aria-label="Dismiss task error"
            className="p-1 text-rose-300 hover:text-[#fbf7ef] rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Detailed Timeline Cards */}
      <div className="space-y-6">
        {displayedMilestones.map((m) => (
          <GlassCard
            key={m.id}
            variant="elevated"
            className={`p-6 bg-[#141410]/70 relative overflow-hidden ${
              m.status === "delayed" ? "border-rose-500/40" : "border-[rgba(201,168,76,0.16)]"
            }`}
          >
            {/* Visual background gradient sheen */}
            <div className="absolute top-0 right-0 w-80 h-40 bg-gradient-to-bl from-[#c9a84c]/10 via-transparent to-transparent pointer-events-none" />

            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
              <div className="space-y-3 flex-1">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#1a1a15] text-[#e8c97a] border border-[rgba(201,168,76,0.24)]">
                    MONTH {m.month}
                  </span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full border uppercase ${getStatusBadgeColor(
                      m.status
                    )}`}
                  >
                    {m.status === "delayed" ? "Delayed" : m.status.replace("_", " ")}
                  </span>
                  <span className="text-xs text-[#928a79]">Target: {m.targetDate}</span>
                </div>

                <h2 className="text-xl font-bold text-[#fbf7ef] tracking-tight">{m.title}</h2>
                <p className="text-xs sm:text-sm text-[#d4cfc4] leading-relaxed">
                  {m.description}
                </p>

                {/* Progress bar */}
                <div className="space-y-1 pt-2 max-w-md">
                  <div className="flex justify-between text-xs text-[#928a79]">
                    <span>Phase Completion Status</span>
                    <span className="font-semibold text-[#fbf7ef]">{m.progressPercent}%</span>
                  </div>
                  <div className="w-full bg-[#1a1a15] rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] h-2 rounded-full transition-all duration-500"
                      style={{ width: `${m.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* KPI badge */}
              {m.metricTarget && (
                <div className="p-4 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] lg:w-72 shrink-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#e8c97a] text-xs font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Success Metric Target</span>
                  </div>
                  <p className="text-xs text-[#f5f0e8] font-medium">{m.metricTarget}</p>
                </div>
              )}
            </div>

            {/* Deliverables Checklist */}
            <div className="mt-6 pt-6 border-t border-[rgba(201,168,76,0.14)]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#928a79] mb-3">
                Key Milestone Deliverables
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {m.keyDeliverables.map((item, dIdx) => (
                  <div
                    key={dIdx}
                    className="p-3 rounded-[2px] bg-[#0d0d0b]/70 border border-[rgba(201,168,76,0.16)] flex items-start gap-2.5"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        m.status === "completed"
                          ? "text-emerald-400"
                          : "text-[#928a79]/85"
                      }`}
                    />
                    <span className="text-xs text-[#d4cfc4] font-medium leading-snug">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Associated Milestone Tactical Tasks with Live Toggle */}
            {(() => {
              const milestoneTasks = tasks.filter((t) => t.milestoneId === m.id);
              if (milestoneTasks.length === 0) return null;
              const completedTasksCount = milestoneTasks.filter((t) => t.status === "completed").length;

              return (
                <div className="mt-6 pt-6 border-t border-[rgba(201,168,76,0.14)]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#e8c97a] flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Month {m.month} Execution Tasks</span>
                    </h3>
                    <span className="text-[11px] font-semibold text-[#928a79] bg-[#1a1a15]/70 px-2 py-0.5 rounded">
                      {completedTasksCount}/{milestoneTasks.length} Completed
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {milestoneTasks.map((task) => {
                      const isDone = task.status === "completed";
                      const depIds = task.dependsOnTaskIds ?? [];
                      const blockingDeps = !isDone
                        ? getBlockingDependencies(tasks, task)
                        : [];
                      const availablePrereqs = tasks.filter(
                        (other) =>
                          other.id !== task.id && !depIds.includes(other.id)
                      );

                      return (
                        <div
                          key={task.id}
                          className={`w-full text-left p-3 rounded-[2px] border transition-all space-y-2 ${
                            isDone
                              ? "bg-[#0d0d0b]/50 border-[rgba(201,168,76,0.14)] opacity-75"
                              : blockingDeps.length > 0
                              ? "bg-[#0d0d0b]/85 border-amber-500/40 shadow-sm"
                              : "bg-[#0d0d0b]/85 border-[rgba(201,168,76,0.24)] hover:border-[rgba(232,201,122,0.5)] shadow-sm"
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={isDone}
                            onClick={() => void handleToggleTask(task)}
                            className="w-full text-left flex items-start gap-2.5 cursor-pointer select-none focus:outline-none"
                          >
                            {isDone ? (
                              <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-[#928a79] shrink-0 mt-0.5" />
                            )}
                            <div className="flex-1 min-w-0">
                              <span
                                className={`text-xs font-medium block truncate ${
                                  isDone
                                    ? "line-through text-[#928a79]"
                                    : "text-[#fbf7ef]"
                                }`}
                              >
                                {task.title}
                              </span>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span className="text-[10px] text-[#928a79]">
                                  {task.dueDate}
                                </span>
                                <span className="text-[10px] uppercase font-bold text-[#c9a84c] bg-[#c9a84c]/10 px-1.5 py-0.5 rounded border border-[rgba(201,168,76,0.2)]">
                                  {task.priority}
                                </span>
                                <span className="text-[10px] text-[#928a79] uppercase">
                                  {task.category}
                                </span>
                                {blockingDeps.length > 0 && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    Blocked
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {/* Dependency tags & prerequisite picker */}
                          <div className="pt-2 border-t border-[rgba(201,168,76,0.14)] flex flex-wrap items-center gap-1.5">
                            {depIds.map((depId) => {
                              const depTask = tasks.find((t) => t.id === depId);
                              const depLabel = depTask?.title ?? depId;
                              const depDone = depTask?.status === "completed";
                              return (
                                <span
                                  key={depId}
                                  className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border ${
                                    depDone
                                      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                                      : "bg-amber-500/10 text-amber-200 border-amber-500/30"
                                  }`}
                                >
                                  <Link2 className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate max-w-[160px]">
                                    Depends on: {depLabel}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Remove prerequisite ${depLabel} from ${task.title}`}
                                    onClick={() =>
                                      void handleUpdateDependencies(
                                        task.id,
                                        depIds.filter((id) => id !== depId)
                                      )
                                    }
                                    className="hover:text-[#fbf7ef] ml-0.5"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </span>
                              );
                            })}

                            {availablePrereqs.length > 0 && (
                              <select
                                aria-label={`Add prerequisite for ${task.title}`}
                                value=""
                                onChange={(e) => {
                                  const selectedId = e.target.value;
                                  if (!selectedId) return;
                                  void handleUpdateDependencies(task.id, [
                                    ...depIds,
                                    selectedId,
                                  ]);
                                }}
                                className="px-2 py-0.5 text-[10px] rounded-md bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#d4cfc4] focus:outline-none focus:border-[#e8c97a]"
                              >
                                <option value="">+ Add prerequisite</option>
                                {availablePrereqs.map((other) => (
                                  <option key={other.id} value={other.id}>
                                    {other.title}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
