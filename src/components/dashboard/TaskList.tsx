"use client";

import React, { useState, useRef, useEffect } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Task, TaskCategory } from "@/types/task";
import { getPriorityBadgeColor } from "@/lib/utils";
import { useStartup } from "@/context/StartupContext";
import { getBlockingDependencies } from "@/lib/ai/adaptive-planner";
import {
  CheckSquare,
  Square,
  Sparkles,
  Plus,
  Clock,
  Filter,
  Trash2,
  AlertTriangle,
  Link2,
  X,
  CheckCircle2,
} from "lucide-react";

interface TaskListProps {
  initialTasks?: Task[];
}

export const TaskList: React.FC<TaskListProps> = ({ initialTasks }) => {
  const { tasks: contextTasks, toggleTaskStatus, addTask, deleteTask } = useStartup();
  const tasks = contextTasks ?? initialTasks ?? [];
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "todo" | "completed">("all");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskCategory, setNewTaskCategory] = useState<TaskCategory>("product");
  const [prerequisiteTaskId, setPrerequisiteTaskId] = useState<string>("");
  const [isAdding, setIsAdding] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskNotice, setTaskNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (msg: string) => {
    setTaskNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setTaskNotice(null), 2500);
  };

  const toggleTask = async (taskId: string) => {
    setTaskError(null);
    const target = tasks.find((t) => t.id === taskId);
    const blocking =
      target && target.status !== "completed"
        ? getBlockingDependencies(tasks, target)
        : [];

    const res = await Promise.resolve(toggleTaskStatus(taskId));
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

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    const trimmedTitle = newTaskTitle.trim();
    addTask({
      title: trimmedTitle,
      status: "todo",
      priority: "high",
      category: newTaskCategory,
      dueDate: "This Week",
      estimatedHours: 1.0,
      aiCoFounderTip: "Deconstruct into a 25-minute testable sprint to preserve momentum.",
      ...(prerequisiteTaskId ? { dependsOnTaskIds: [prerequisiteTaskId] } : {}),
    });

    setNewTaskTitle("");
    setPrerequisiteTaskId("");
    setIsAdding(false);
    showNotice(`Added task "${trimmedTitle}".`);
  };

  const handleDeleteTask = (taskId: string, taskTitle: string) => {
    deleteTask(taskId);
    showNotice(`Deleted task "${taskTitle}".`);
  };

  const filteredTasks = tasks.filter((t) => {
    const matchesCategory = filterCategory === "all" || t.category === filterCategory;
    const matchesStatus =
      filterStatus === "all"
        ? true
        : filterStatus === "completed"
        ? t.status === "completed"
        : t.status !== "completed";
    return matchesCategory && matchesStatus;
  });

  const completedCount = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="space-y-4">
      {/* Header with Stats & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#fbf7ef] flex items-center gap-2">
            <span>Sprint Execution Tasks</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#1a1a15] text-[#d4cfc4]">
              {completedCount}/{tasks.length} Done
            </span>
          </h2>
          <p className="text-xs text-[#928a79]">
            Interactive daily founder tasks with direct AI co-founder execution guidance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter Pills */}
          <div className="flex items-center gap-1" role="group" aria-label="Filter tasks by status">
            {(
              [
                { id: "all", label: "All" },
                { id: "todo", label: "To Do" },
                { id: "completed", label: "Completed" },
              ] as const
            ).map((statusOption) => (
              <button
                key={statusOption.id}
                type="button"
                aria-pressed={filterStatus === statusOption.id}
                onClick={() => setFilterStatus(statusOption.id)}
                className={`px-2.5 py-1 rounded-[2px] text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60 ${
                  filterStatus === statusOption.id
                    ? "bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.4)]"
                    : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
                }`}
              >
                {statusOption.label}
              </button>
            ))}
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1 bg-[#141410] border border-[rgba(201,168,76,0.16)] rounded-[2px] p-1 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#928a79] ml-1.5" />
            <select
              aria-label="Filter tasks by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-transparent text-[#f5f0e8] text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60 rounded cursor-pointer pr-2"
            >
              <option value="all" className="bg-[#0d0d0b] text-[#f5f0e8]">All Categories</option>
              <option value="validation" className="bg-[#0d0d0b] text-[#f5f0e8]">Validation</option>
              <option value="product" className="bg-[#0d0d0b] text-[#f5f0e8]">Product</option>
              <option value="marketing" className="bg-[#0d0d0b] text-[#f5f0e8]">Marketing</option>
              <option value="tech" className="bg-[#0d0d0b] text-[#f5f0e8]">Tech</option>
              <option value="fundraising" className="bg-[#0d0d0b] text-[#f5f0e8]">Fundraising</option>
            </select>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => setIsAdding(!isAdding)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add Task
          </Button>
        </div>
      </div>

      {/* Quick Add Task Form */}
      {isAdding && (
        <form
          onSubmit={handleAddTask}
          className="p-4 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.3)] space-y-3 transition-all"
        >
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <input
              type="text"
              aria-label="New task title"
              placeholder="What needs to be shipped or validated next? (e.g. Schedule 3 customer calls)"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60 focus:border-[#e8c97a]"
              autoFocus
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                aria-label="New task category"
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value as TaskCategory)}
                className="px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#f5f0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60 focus:border-[#e8c97a]"
              >
                <option value="validation">Validation</option>
                <option value="product">Product</option>
                <option value="marketing">Marketing</option>
                <option value="tech">Tech</option>
                <option value="fundraising">Fundraising</option>
              </select>
              <Button type="submit" size="sm" variant="primary">
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsAdding(false);
                  setPrerequisiteTaskId("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>

          {tasks.length > 0 && (
            <div className="flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 text-[#928a79] shrink-0" />
              <select
                aria-label="Optional prerequisite task"
                value={prerequisiteTaskId}
                onChange={(e) => setPrerequisiteTaskId(e.target.value)}
                className="w-full sm:w-auto px-3 py-1.5 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#f5f0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60 focus:border-[#e8c97a]"
              >
                <option value="">No prerequisite (optional)</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    Prerequisite: {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form>
      )}

      {taskNotice && (
        <div
          role="status"
          className="p-3 rounded-[2px] bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{taskNotice}</span>
        </div>
      )}

      {/* Dependency Blocking Alert */}
      {taskError && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{taskError}</span>
          </div>
          <button
            type="button"
            onClick={() => setTaskError(null)}
            aria-label="Dismiss dependency error"
            className="p-1 text-rose-300 hover:text-[#fbf7ef] rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Task List Items */}
      <div className="space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#928a79]/85 rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)]">
            No tasks found in this category.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isDone = task.status === "completed";
            const blockingDeps = !isDone
              ? getBlockingDependencies(tasks, task)
              : [];

            return (
              <GlassCard
                key={task.id}
                className={`p-4 transition-all ${
                  isDone
                    ? "bg-[#0d0d0b]/50 border-[rgba(201,168,76,0.14)] opacity-60"
                    : blockingDeps.length > 0
                    ? "bg-[#141410]/70 border-amber-500/40 hover:border-amber-400/60"
                    : "bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.24)]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    {/* Interactive Checkbox */}
                    <button
                      type="button"
                      onClick={() => void toggleTask(task.id)}
                      className="mt-0.5 text-[#928a79] hover:text-[#e8c97a] transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60"
                      aria-label={isDone ? "Mark task as incomplete" : "Mark task as complete"}
                    >
                      {isDone ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4 text-[#928a79]/85 hover:text-[#e8c97a]" />
                      )}
                    </button>

                    {/* Task Title & Details */}
                    <div className="space-y-1">
                      <p
                        className={`text-xs sm:text-sm font-medium ${
                          isDone ? "line-through text-[#928a79]/85" : "text-[#fbf7ef]"
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="text-[11px] text-[#928a79]">
                          {task.description}
                        </p>
                      )}
                      {blockingDeps.length > 0 && (
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <Link2 className="w-3 h-3 shrink-0" />
                          <span>
                            Blocked by{" "}
                            {blockingDeps.map((b) => b.title).join(", ")}
                          </span>
                        </div>
                      )}

                      {/* AI Co-Founder Tip */}
                      {task.aiCoFounderTip && !isDone && (
                        <div className="mt-2 text-[11px] text-[#f5f0e8] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.2)] p-2 rounded-[2px] flex items-start gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#e8c97a] shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-[#e8c97a]">Co-Founder Tip: </span>
                            <span>{task.aiCoFounderTip}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Badges & Meta */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${getPriorityBadgeColor(
                        task.priority
                      )}`}
                    >
                      {task.priority}
                    </span>
                    <span className="text-[10px] uppercase font-medium px-2 py-0.5 rounded bg-[#1a1a15] text-[#928a79] border border-[rgba(201,168,76,0.22)]">
                      {task.category}
                    </span>
                    <span className="text-[11px] text-[#928a79] flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#928a79]/85" />
                      {task.dueDate}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id, task.title)}
                      aria-label={`Delete task: ${task.title}`}
                      className="p-1 rounded-[2px] text-[#928a79]/85 hover:text-rose-400 hover:bg-rose-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </GlassCard>
            );
          })
        )}
      </div>
    </div>
  );
};
