"use client";

import React, { useMemo } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useStartup } from "@/context/StartupContext";
import { Activity, Inbox } from "lucide-react";

interface PersistedEvent {
  id: string;
  agentName: string;
  agentAvatar: string;
  headline: string;
  summary: string;
  timestamp: string;
  deliverablesCount: number;
  tasksCount: number;
}

export const DecisionFeed: React.FC = () => {
  const { executionLogs, isHydrated } = useStartup();

  const events: PersistedEvent[] = useMemo(
    () =>
      executionLogs.map((log) => ({
        id: log.id,
        agentName: log.agentName,
        agentAvatar: log.agentAvatar,
        headline: log.headline,
        summary: log.summary,
        timestamp: log.executedAt,
        deliverablesCount: log.deliverablesCreated?.length ?? 0,
        tasksCount: log.tasksAdded?.length ?? 0,
      })),
    [executionLogs]
  );

  return (
    <GlassCard className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-[rgba(201,168,76,0.16)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-[2px] bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.28)]">
            <Activity className="w-4 h-4" />
          </span>
          <div>
            <h3 className="font-serif text-lg font-medium text-[#fbf7ef]">
              Persisted Decision & Execution Stream
            </h3>
            <p className="text-[11px] text-[#928a79]">
              Verified PostgreSQL execution logs only — no simulated background telemetry.
            </p>
          </div>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-[0.12em] px-2 py-1 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.2)] text-[#e8c97a]">
          {events.length} {events.length === 1 ? "Run" : "Runs"}
        </span>
      </div>

      {!isHydrated ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-[#1a1a15] animate-pulse rounded-[2px]" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[rgba(201,168,76,0.22)] rounded-[2px] space-y-2">
          <Inbox className="w-6 h-6 text-[#c9a84c] mx-auto" />
          <p className="text-xs font-medium text-[#fbf7ef]">
            No persisted agent executions yet
          </p>
          <p className="text-[11px] text-[#928a79] max-w-md mx-auto">
            Run a standing routine, skill, or Startup Intelligence scan to persist real
            execution logs, deliverables, and tasks here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="p-3.5 bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] rounded-[2px] flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-8 h-8 rounded-full border border-[rgba(201,168,76,0.3)] bg-[#141410] flex items-center justify-center text-sm shrink-0">
                  {ev.agentAvatar}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#fbf7ef]">
                      {ev.agentName}
                    </span>
                    <span className="text-[10px] font-mono text-[#c9a84c]">
                      {ev.headline}
                    </span>
                  </div>
                  <p className="text-xs text-[#d4cfc4] mt-1 leading-relaxed">
                    {ev.summary}
                  </p>
                  <div className="mt-1.5 flex items-center gap-3 text-[10px] font-mono text-[#928a79]">
                    <span>{ev.deliverablesCount} deliverable(s)</span>
                    <span>·</span>
                    <span>{ev.tasksCount} task(s)</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-[#928a79] shrink-0">
                {new Date(ev.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
};
