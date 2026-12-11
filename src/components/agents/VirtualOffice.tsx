"use client";

import React, { useMemo, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import {
  Building2,
  Clock,
  Play,
  RotateCw,
  MessageSquare,
  AlertCircle,
  Inbox,
} from "lucide-react";
import Link from "next/link";

export const VirtualOffice: React.FC = () => {
  const {
    agents,
    executionLogs,
    tasks,
    runStandingRoutine,
    isAuthenticated,
    activeWorkspaceId,
    isHydrated,
    switchWorkspace,
  } = useStartup();

  const [selectedAgentId, setSelectedAgentId] = useState<string>("vanguard-strategy");
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [officeError, setOfficeError] = useState<string | null>(null);
  const [lastServerMessage, setLastServerMessage] = useState<string | null>(null);

  const enabledCount = agents.filter((a) => a.enabled).length;
  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  // Real persisted execution logs for the selected agent
  const latestAgentLog = useMemo(() => {
    if (!activeAgent) return null;
    return (
      executionLogs.find(
        (log) => log.agentId === activeAgent.id || log.agentName === activeAgent.displayName
      ) ?? null
    );
  }, [executionLogs, activeAgent]);

  // Real persisted tasks assigned to this agent
  const assignedTasks = useMemo(() => {
    if (!activeAgent) return [];
    return tasks.filter(
      (t) =>
        t.status !== "completed" &&
        (t.assignedTo === activeAgent.displayName || t.assignedTo === activeAgent.id)
    );
  }, [tasks, activeAgent]);

  const handleRunRoutine = async (routineId: string) => {
    try {
      setOfficeError(null);
      setLastServerMessage(null);
      setRunningRoutineId(routineId);

      if (isAuthenticated && activeWorkspaceId && activeAgent) {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/agents/execute`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              agentId: activeAgent.id,
              routineId,
            }),
          }
        );

        const data = (await res.json().catch(() => null)) as {
          error?: string;
          artifact?: { title?: string };
          tasks?: unknown[];
        } | null;

        if (!res.ok) {
          throw new Error(
            data?.error || `Agent execution failed with status ${res.status}.`
          );
        }

        await switchWorkspace(activeWorkspaceId);
        setLastServerMessage(
          `Persisted "${data?.artifact?.title || "Deliverable"}" and ${data?.tasks?.length ?? 0} task(s).`
        );
        return;
      }

      await runStandingRoutine(routineId);
    } catch (e) {
      setOfficeError(e instanceof Error ? e.message : "Failed to run routine.");
    } finally {
      setRunningRoutineId(null);
    }
  };

  if (!isHydrated) {
    return (
      <GlassCard className="p-6 space-y-4">
        <div className="h-5 w-64 bg-[#1a1a15] animate-pulse rounded-[2px]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-[#1a1a15] animate-pulse rounded-[2px]" />
          ))}
        </div>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(201,168,76,0.16)] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-[2px] bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.28)]">
              <Building2 className="w-4 h-4" />
            </span>
            <h3 className="font-serif text-xl font-medium text-[#fbf7ef]">
              Virtual Co-Founder Office
            </h3>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)]">
              {enabledCount} Active
            </span>
          </div>
          <p className="text-xs text-[#928a79] mt-1">
            Live agent workspace backed by persisted execution logs and sprint assignments.
          </p>
        </div>

        <Link href="/chat">
          <Button variant="outline" size="sm" leftIcon={<MessageSquare className="w-3.5 h-3.5" />}>
            Open Advisory Room
          </Button>
        </Link>
      </div>

      {/* Agent Desks Grid */}
      {agents.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[rgba(201,168,76,0.24)] rounded-[2px] text-xs text-[#928a79]">
          No agents configured in this workspace yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {agents.map((agent) => {
            const isSelected = selectedAgentId === agent.id;
            const agentLog = executionLogs.find(
              (log) => log.agentId === agent.id || log.agentName === agent.displayName
            );
            const isRunning = agent.routines.some((r) => r.id === runningRoutineId);

            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => setSelectedAgentId(agent.id)}
                className={`text-left p-4 rounded-[2px] border transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "bg-[#1a1a15] border-[#c9a84c] shadow-[0_0_24px_rgba(201,168,76,0.12)]"
                    : "bg-[#0d0d0b]/80 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.35)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.35)] bg-[#141410] flex items-center justify-center text-base">
                      {agent.avatar}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#fbf7ef]">
                        {agent.displayName}
                      </p>
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#c9a84c]">
                        {agent.department}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-[2px] border ${
                      isRunning
                        ? "border-[#e8c97a] text-[#e8c97a] bg-[#c9a84c]/20"
                        : agent.enabled
                        ? "border-emerald-500/40 text-emerald-300 bg-emerald-950/30"
                        : "border-slate-700 text-slate-400"
                    }`}
                  >
                    {isRunning ? "running" : agent.enabled ? "ready" : "paused"}
                  </span>
                </div>

                {agentLog ? (
                  <p className="text-[11px] text-[#d4cfc4] line-clamp-2 leading-relaxed">
                    {agentLog.headline}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#928a79] italic leading-relaxed">
                    No persisted executions yet.
                  </p>
                )}

                <div className="pt-2 border-t border-[rgba(201,168,76,0.12)] flex items-center justify-between text-[10px] font-mono text-[#928a79]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#c9a84c]" />
                    {agent.schedule}
                  </span>
                  <span>{agent.routines.length} routines</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Agent Detail & Routine Runner */}
      {activeAgent && (
        <div className="p-5 bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] rounded-[2px] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                {activeAgent.role}
              </p>
              <h4 className="font-serif text-xl text-[#fbf7ef]">
                {activeAgent.displayName} — Persisted Activity
              </h4>
            </div>
            <span className="text-[11px] font-mono text-[#928a79]">
              {assignedTasks.length} open task(s) assigned
            </span>
          </div>

          {latestAgentLog ? (
            <div className="p-3.5 bg-[#141410] border border-[rgba(201,168,76,0.16)] rounded-[2px] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#e8c97a]">
                <span>Latest Run: {latestAgentLog.headline}</span>
                <span className="text-[#928a79]">
                  {new Date(latestAgentLog.executedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-[#d4cfc4]">{latestAgentLog.summary}</p>
            </div>
          ) : (
            <div className="p-4 bg-[#141410] border border-dashed border-[rgba(201,168,76,0.2)] rounded-[2px] flex items-center gap-2.5 text-xs text-[#928a79]">
              <Inbox className="w-4 h-4 text-[#c9a84c]" />
              <span>
                No execution logs recorded for {activeAgent.displayName} yet. Trigger a standing
                routine below to generate persisted deliverables and tasks.
              </span>
            </div>
          )}

          {officeError && (
            <div
              role="alert"
              className="p-3 bg-rose-950/30 border border-rose-500/40 rounded-[2px] flex items-center justify-between gap-3 text-xs text-rose-200"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                {officeError}
              </span>
              {activeAgent.routines[0] && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleRunRoutine(activeAgent.routines[0].id)}
                >
                  Retry
                </Button>
              )}
            </div>
          )}

          {lastServerMessage && (
            <div className="p-3 bg-emerald-950/30 border border-emerald-500/35 rounded-[2px] text-xs text-emerald-200">
              {lastServerMessage}
            </div>
          )}

          {/* Routines */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeAgent.routines.map((routine) => {
              const isRunning = runningRoutineId === routine.id;
              return (
                <div
                  key={routine.id}
                  className="p-3.5 bg-[#141410] border border-[rgba(201,168,76,0.16)] rounded-[2px] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#fbf7ef] truncate">
                      {routine.name}
                    </p>
                    <p className="text-[11px] text-[#928a79] line-clamp-1 mt-0.5">
                      {routine.description}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={Boolean(runningRoutineId)}
                    onClick={() => void handleRunRoutine(routine.id)}
                    leftIcon={
                      isRunning ? (
                        <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {isRunning ? "Running" : "Run"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </GlassCard>
  );
};
