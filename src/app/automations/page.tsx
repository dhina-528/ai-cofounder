"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Clock, Play, Pause } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface RoutineItem {
  id: string;
  name: string;
  agentKey: string;
  frequency: string;
  enabled: boolean;
  lastRunAt?: string | null;
}

interface RunItem {
  id: string;
  status: string;
  summary?: string | null;
  startedAt: string;
  routine: { name: string; agentKey: string };
}

export default function AutomationsPage() {
  const { activeWorkspaceId } = useAuth();
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [name, setName] = useState("");
  const [agentKey, setAgentKey] = useState("ALEX");
  const [frequency, setFrequency] = useState("daily");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setRoutines(data.routines || []);
      setRuns(data.runs || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !name.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, agentKey, frequency }),
    });
    setName("");
    await load();
  };

  const toggle = async (r: RoutineItem) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: r.id, enabled: !r.enabled }),
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Proactive Automations & Routines"
      subtitle="Configure scheduled daily briefings, overdue sweeps, and milestone checks secured via CRON_SECRET."
    >
      <form
        onSubmit={handleCreate}
        className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 flex flex-wrap gap-2 items-center"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Routine name (e.g., Daily Startup Briefing)"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        />
        <select
          value={agentKey}
          onChange={(e) => setAgentKey(e.target.value)}
          className="px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        >
          <option value="ALEX">ALEX</option>
          <option value="SCOUT">SCOUT</option>
          <option value="PULSE">PULSE</option>
          <option value="NEXUS">NEXUS</option>
          <option value="FINN">FINN</option>
        </select>
        <select
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
          className="px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
        <button
          type="submit"
          className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Routine
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-3">
          <div className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-cyan" />
            Configured Routines ({routines.length})
          </div>
          {routines.map((r) => (
            <div key={r.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-white">{r.name}</div>
                <div className="text-[11px] text-slate-400">
                  {r.agentKey} • {r.frequency}
                </div>
              </div>
              <button
                onClick={() => toggle(r)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 ${
                  r.enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-800 text-slate-400"
                }`}
              >
                {r.enabled ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
                {r.enabled ? "Enabled" : "Paused"}
              </button>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-3">
          <div className="text-sm font-semibold text-white">Recent Automation Runs ({runs.length})</div>
          {runs.length === 0 ? (
            <p className="text-xs text-slate-400">No cron runs recorded yet.</p>
          ) : (
            runs.map((run) => (
              <div key={run.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 text-xs">
                <div className="flex justify-between font-semibold text-white">
                  <span>{run.routine.name}</span>
                  <span className="text-brand-cyan">{run.status}</span>
                </div>
                {run.summary && <p className="text-slate-400 mt-1">{run.summary}</p>}
              </div>
            ))
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
