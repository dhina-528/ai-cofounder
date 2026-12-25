"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Clock, Play, Pause, AlertCircle, RotateCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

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
  const { activeWorkspaceId } = useStartup();
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [name, setName] = useState("");
  const [agentKey, setAgentKey] = useState("ALEX");
  const [frequency, setFrequency] = useState("daily");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load automations.");
        return;
      }
      const data = await res.json();
      setRoutines(data.routines || []);
      setRuns(data.runs || []);
      setError(null);
    } catch {
      setError("Network error loading automations.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !name.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, agentKey, frequency }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to create routine.");
        return;
      }
      setName("");
      await load();
    } catch {
      setError("Network error creating routine. Please try again.");
    }
  };

  const toggle = async (r: RoutineItem) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/automations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: r.id, enabled: !r.enabled }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to update routine status.");
        return;
      }
      await load();
    } catch {
      setError("Network error updating routine status. Please try again.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="Proactive Automations & Routines"
      subtitle="Configure scheduled daily briefings, overdue task sweeps, and automated milestone monitoring."
    >
      {error && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void load()}
            className="shrink-0"
          >
            <RotateCw className="w-3 h-3 mr-1" />
            Retry
          </Button>
        </div>
      )}
      <GlassCard className="p-4">
        <form onSubmit={handleCreate} className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Routine name (e.g., Daily Startup Briefing)"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          />
          <select
            value={agentKey}
            onChange={(e) => setAgentKey(e.target.value)}
            className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          >
            <option value="ALEX">ALEX (Strategy)</option>
            <option value="SCOUT">SCOUT (Research)</option>
            <option value="PULSE">PULSE (Growth)</option>
            <option value="NEXUS">NEXUS (Product)</option>
            <option value="FINN">FINN (Finance)</option>
            <option value="LEGALIS">LEGALIS (Legal)</option>
          </select>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
            className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
          <Button type="submit" size="sm">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Routine
          </Button>
        </form>
      </GlassCard>

      {loading ? (
        <SkeletonGrid count={2} label="Loading automations and run history..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-card-enter motion-reduce:animate-none">
          <GlassCard className="p-5 space-y-3 hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring">
            <div className="text-sm font-semibold text-[#fbf7ef] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#e8c97a]" />
              Configured Routines ({routines.length})
            </div>
            {routines.length === 0 ? (
              <p className="text-xs text-[#928a79]">No recurring platform routines configured yet.</p>
            ) : (
              routines.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#fbf7ef]">{r.name}</div>
                    <div className="text-[11px] text-[#928a79]">
                      {r.agentKey} · {r.frequency}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggle(r)}
                    className={`px-2.5 py-1 rounded-[2px] text-[10px] font-mono uppercase flex items-center gap-1 border transition-colors ${
                      r.enabled
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                        : "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)]"
                    }`}
                  >
                    {r.enabled ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
                    {r.enabled ? "Enabled" : "Paused"}
                  </button>
                </div>
              ))
            )}
          </GlassCard>

          <GlassCard className="p-5 space-y-3 hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring">
            <div className="text-sm font-semibold text-[#fbf7ef]">
              Recent Automation Runs ({runs.length})
            </div>
            {runs.length === 0 ? (
              <p className="text-xs text-[#928a79]">No cron runs recorded yet.</p>
            ) : (
              runs.map((run) => (
                <div
                  key={run.id}
                  className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-xs"
                >
                  <div className="flex justify-between font-semibold text-[#fbf7ef]">
                    <span>{run.routine.name}</span>
                    <span className="font-mono text-[#e8c97a]">{run.status}</span>
                  </div>
                  {run.summary && <p className="text-[#928a79] mt-1">{run.summary}</p>}
                </div>
              ))
            )}
          </GlassCard>
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
