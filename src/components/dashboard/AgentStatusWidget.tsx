"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { AssistantAvatar3D } from "@/components/agents/AssistantAvatar3D";
import { useStartup } from "@/context/StartupContext";
import {
  Bot,
  Play,
  RotateCw,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

export const AgentStatusWidget: React.FC = () => {
  const { agents, runStandingRoutine, project } = useStartup();
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [lastNotification, setLastNotification] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleRun = async (routineId: string, routineName: string, agentName: string) => {
    try {
      setRunError(null);
      setRunningRoutineId(routineId);
      await runStandingRoutine(routineId);
      setLastNotification(
        `${agentName} completed "${routineName}" — new deliverables & sprint tasks added!`
      );
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setLastNotification(null), 6000);
    } catch (err) {
      console.error(err);
      setRunError(err instanceof Error ? err.message : "Failed to run routine.");
    } finally {
      setRunningRoutineId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-serif font-medium text-[#fbf7ef] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#c9a84c]" />
            <span>Autonomous Co-Founder Team</span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)] uppercase">
              Proactive Engine
            </span>
          </h2>
          <p className="text-xs text-[#928a79]">
            Specialized autonomous agents executing standing routines to accelerate {project.name}.
          </p>
        </div>

        <Link
          href="/agents"
          className="text-xs font-semibold text-[#c9a84c] hover:text-[#e8c97a] flex items-center gap-1 self-start sm:self-center transition-colors duration-200 smooth-spring"
        >
          <span>Open Full Agent Command Center</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Toast Notification */}
      {lastNotification && (
        <div className="p-3 rounded-[2px] bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between gap-3 animate-fade-in motion-reduce:animate-none shadow-md">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{lastNotification}</span>
          </div>
          <Link
            href="/planner"
            className="text-[11px] underline font-semibold text-[#fbf7ef] shrink-0 hover:text-emerald-200"
          >
            View in Planner
          </Link>
        </div>
      )}

      {runError && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{runError}</span>
        </div>
      )}

      {/* Agents Quick Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {agents.map((agent) => {
          const primaryRoutine = agent.routines[0];
          const isRunning = runningRoutineId === primaryRoutine?.id;

          return (
            <GlassCard
              key={agent.id}
              variant="hoverable"
              className={`p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.18)] hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring flex flex-col justify-between ${
                !agent.enabled ? "opacity-70" : ""
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <AssistantAvatar3D
                      agentKeyOrId={agent.id}
                      size="sm"
                      state={
                        !agent.enabled
                          ? "paused"
                          : isRunning
                          ? "running"
                          : "assigned"
                      }
                      colorOverride={agent.color}
                    />
                    <div>
                      <h3 className="text-xs font-bold text-[#fbf7ef] line-clamp-1">
                        {agent.displayName}
                      </h3>
                      <span className="text-[10px] text-[#928a79] line-clamp-1">
                        {agent.role.split("&")[0]}
                      </span>
                    </div>
                  </div>
                  <span
                    title={agent.enabled ? "Active" : "Paused"}
                    className={`w-2 h-2 rounded-full ${
                      !agent.enabled
                        ? "bg-[#928a79]"
                        : isRunning
                        ? "bg-amber-400 animate-pulse motion-reduce:animate-none"
                        : "bg-emerald-400 animate-pulse motion-reduce:animate-none"
                    }`}
                  />
                </div>

                {primaryRoutine && (
                  <div className="p-2.5 rounded-[2px] bg-[#0d0d0b]/80 border border-[rgba(201,168,76,0.14)] space-y-1">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#e8c97a] block truncate">
                      {primaryRoutine.name}
                    </span>
                    <p className="text-[11px] text-[#928a79] line-clamp-2 leading-snug">
                      {primaryRoutine.description}
                    </p>
                  </div>
                )}
              </div>

              {primaryRoutine && (
                <div className="mt-3 pt-2.5 border-t border-[rgba(201,168,76,0.14)] flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-[#928a79] truncate">
                    {primaryRoutine.schedule}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!agent.enabled || isRunning}
                    onClick={() =>
                      handleRun(primaryRoutine.id, primaryRoutine.name, agent.displayName)
                    }
                    leftIcon={
                      isRunning ? (
                        <RotateCw className="w-3 h-3 animate-spin motion-reduce:animate-none text-[#c9a84c]" />
                      ) : (
                        <Play className="w-3 h-3 text-[#c9a84c]" />
                      )
                    }
                    className="text-[11px] py-1 px-2.5 h-7"
                  >
                    {!agent.enabled ? "Paused" : isRunning ? "Running..." : "Run"}
                  </Button>
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};
