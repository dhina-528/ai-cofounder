"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, AlertTriangle, Link2, CheckCircle2 } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface TaskItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate?: string | null;
  milestone?: { id: string; title: string; monthNumber: number } | null;
}

interface MilestoneItem {
  id: string;
  monthNumber: number;
  title: string;
  description?: string | null;
  progressPercent: number;
  status: string;
  targetDate: string;
}

interface ImpactReport {
  sourceTask: { id: string; title: string };
  affectedTasks: Array<{ id: string; title: string }>;
  recommendations: string[];
}

export default function PlannerPage() {
  const { activeWorkspaceId } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [impactReports, setImpactReports] = useState<ImpactReport[]>([]);
  const [view, setView] = useState<"list" | "kanban" | "roadmap">("list");

  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("MEDIUM");
  const [newMilestoneId, setNewMilestoneId] = useState("");
  const [predId, setPredId] = useState("");
  const [succId, setSuccId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const [tRes, rRes, dRes] = await Promise.all([
      fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, { cache: "no-store" }),
      fetch(`/api/workspaces/${activeWorkspaceId}/roadmap`, { cache: "no-store" }),
      fetch(`/api/workspaces/${activeWorkspaceId}/tasks/dependencies`, { cache: "no-store" }),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      setTasks(td.tasks || []);
    }
    if (rRes.ok) {
      const rd = await rRes.json();
      const firstRoadmap = rd.roadmaps?.[0];
      setMilestones(firstRoadmap?.milestones || []);
    }
    if (dRes.ok) {
      const dd = await dRes.json();
      setImpactReports(dd.impactReports || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !newTitle.trim()) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        priority: newPriority,
        milestoneId: newMilestoneId || null,
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || "Failed to create task.");
      return;
    }
    setNewTitle("");
    await load();
  };

  const updateStatus = async (taskId: string, status: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const deleteTask = async (taskId: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: "DELETE",
    });
    await load();
  };

  const addDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !predId || !succId) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/dependencies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ predecessorId: predId, successorId: succId }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to link dependency.");
      return;
    }
    setPredId("");
    setSuccId("");
    await load();
  };

  return (
    <WorkspaceShell
      title="Execution Engine & 90-Day Roadmap"
      subtitle="Persistent tasks, dependencies, blocker impact detection, and adaptive planning."
      actions={
        <div className="flex rounded-xl bg-navy-900 border border-slate-800 p-1">
          {(["list", "kanban", "roadmap"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                view === v ? "bg-brand-cyan text-navy-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Adaptive Planning Blocker Alerts */}
      {impactReports.length > 0 && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase">
            <AlertTriangle className="w-4 h-4" />
            Adaptive Planning: {impactReports.length} Blocked / Overdue Impact Alert(s)
          </div>
          {impactReports.map((rep) => (
            <div key={rep.sourceTask.id} className="text-xs text-slate-200 pl-6 space-y-1">
              <div className="font-semibold">
                Blocker: &ldquo;{rep.sourceTask.title}&rdquo; → {rep.affectedTasks.length} downstream task(s) affected
              </div>
              {rep.recommendations.map((rec, i) => (
                <div key={i} className="text-slate-300">
                  • {rec}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Add Task & Link Dependency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <form
          onSubmit={handleCreateTask}
          className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 flex flex-wrap gap-2 items-center"
        >
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New task title..."
            className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value)}
            className="px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="URGENT">URGENT</option>
          </select>
          <select
            value={newMilestoneId}
            onChange={(e) => setNewMilestoneId(e.target.value)}
            className="px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="">No Milestone</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                Month {m.monthNumber}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </button>
        </form>

        <form
          onSubmit={addDependency}
          className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 flex flex-wrap gap-2 items-center"
        >
          <Link2 className="w-4 h-4 text-brand-violet shrink-0" />
          <select
            value={predId}
            onChange={(e) => setPredId(e.target.value)}
            className="flex-1 min-w-[130px] px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="">Blocker / Predecessor...</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title.slice(0, 32)}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-400">→</span>
          <select
            value={succId}
            onChange={(e) => setSuccId(e.target.value)}
            className="flex-1 min-w-[130px] px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="">Dependent / Successor...</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title.slice(0, 32)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-3 py-2 rounded-xl bg-brand-violet/20 border border-brand-violet/40 text-brand-violet text-xs font-semibold"
          >
            Link
          </button>
        </form>
      </div>

      {view === "roadmap" ? (
        <div className="space-y-4">
          {milestones.length === 0 ? (
            <div className="p-8 rounded-2xl bg-navy-900/60 border border-slate-800 text-center text-sm text-slate-400">
              No milestones yet. Complete onboarding to generate your 90-day roadmap.
            </div>
          ) : (
            milestones.map((m) => (
              <div key={m.id} className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-bold text-white">
                    Month {m.monthNumber}: {m.title}
                  </h3>
                  <span className="text-xs font-bold text-brand-cyan">{m.progressPercent}%</span>
                </div>
                <p className="text-xs text-slate-400 mb-3">{m.description}</p>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-brand-cyan to-brand-violet"
                    style={{ width: `${m.progressPercent}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      ) : view === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {["TODO", "IN_PROGRESS", "BLOCKED", "COMPLETED"].map((col) => (
            <div key={col} className="p-4 rounded-2xl bg-navy-900/70 border border-slate-800 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {col.replace("_", " ")} ({tasks.filter((t) => t.status === col).length})
              </div>
              {tasks
                .filter((t) => t.status === col)
                .map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-white">{t.title}</div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-brand-cyan">{t.priority}</span>
                      <select
                        value={t.status}
                        onChange={(e) => updateStatus(t.id, e.target.value)}
                        className="text-[10px] bg-navy-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
                      >
                        <option value="TODO">TODO</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="BLOCKED">BLOCKED</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-navy-900/80 border border-slate-800 divide-y divide-slate-800">
          {tasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No tasks yet. Add your first task above.
            </div>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() =>
                      updateStatus(t.id, t.status === "COMPLETED" ? "TODO" : "COMPLETED")
                    }
                    className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                      t.status === "COMPLETED"
                        ? "bg-emerald-500 border-emerald-500 text-navy-950"
                        : "border-slate-600"
                    }`}
                  >
                    {t.status === "COMPLETED" && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </button>
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        t.status === "COMPLETED" ? "line-through text-slate-500" : "text-white"
                      }`}
                    >
                      {t.title}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t.priority} {t.milestone ? `• Month ${t.milestone.monthNumber}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={t.status}
                    onChange={(e) => updateStatus(t.id, e.target.value)}
                    className="px-2 py-1 rounded-lg bg-navy-950 border border-slate-800 text-xs text-slate-200"
                  >
                    <option value="BACKLOG">BACKLOG</option>
                    <option value="TODO">TODO</option>
                    <option value="IN_PROGRESS">IN PROGRESS</option>
                    <option value="BLOCKED">BLOCKED</option>
                    <option value="IN_REVIEW">IN REVIEW</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                  <button
                    onClick={() => deleteTask(t.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
