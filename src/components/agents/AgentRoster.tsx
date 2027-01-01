"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import { AgentDepartment, RoutineExecutionResult } from "@/types/agent";
import {
  Sparkles,
  Play,
  RotateCw,
  Clock,
  CheckCircle2,
  ChevronRight,
  Zap,
  X,
  FileText,
  CheckSquare,
  AlertCircle,
} from "lucide-react";

import { ScaffoldAgentModal } from "./ScaffoldAgentModal";
import { AssistantAvatar3D } from "./AssistantAvatar3D";

export const AgentRoster: React.FC = () => {
  const {
    agents,
    executionLogs,
    runStandingRoutine,
    toggleAgentEnabled,
    project,
  } = useStartup();

  const [selectedDept, setSelectedDept] = useState<AgentDepartment | "all">("all");
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [activeModalLog, setActiveModalLog] = useState<RoutineExecutionResult | null>(null);
  const [isScaffoldOpen, setIsScaffoldOpen] = useState(false);
  const [routineError, setRoutineError] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!activeModalLog) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const dialog = modalRef.current;
    const focusSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(focusSelector))
      : [];
    (focusables[0] ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveModalLog(null);
        return;
      }
      if (e.key === "Tab" && dialog) {
        const currentFocusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(focusSelector)
        );
        if (currentFocusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = currentFocusables[0];
        const last = currentFocusables[currentFocusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !dialog.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const prev = previousFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [activeModalLog]);

  const filteredAgents = agents.filter((a) => {
    if (selectedDept === "all") return true;
    return a.department === selectedDept;
  });

  const handleTriggerRoutine = async (routineId: string) => {
    try {
      setRoutineError(null);
      setRunningRoutineId(routineId);
      const result = await runStandingRoutine(routineId);
      setActiveModalLog(result);
    } catch (err) {
      console.error("Error executing routine:", err);
      setRoutineError(
        err instanceof Error
          ? err.message
          : "Failed to execute routine. Please try again."
      );
    } finally {
      setRunningRoutineId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner / Philosophy */}
      <GlassCard
        hasReflection
        className="p-6 bg-gradient-to-r from-[#141410]/95 via-[#181712] to-[#141410]/90 border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase font-bold tracking-[0.12em] px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Autonomous Co-Founder Roster</span>
              </span>
              <span className="text-xs text-[#928a79]">Proactive Standing Jobs</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef] tracking-tight">
              Specialized Autonomous AI Co-Founders
            </h2>
            <p className="text-xs sm:text-sm text-[#d4cfc4] max-w-2xl leading-relaxed">
              Instead of waiting for prompts, your specialized AI agents execute standing routines on a schedule—synthesizing customer discovery guides, auditing MVP scope, and unblocking daily execution for{" "}
              <strong className="text-[#e8c97a]">{project.name}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="primary"
              onClick={() => setIsScaffoldOpen(true)}
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            >
              Scaffold Custom Agent
            </Button>
            <div className="p-3 rounded-[2px] bg-[#0d0d0b]/90 border border-[rgba(201,168,76,0.2)] text-right">
              <span className="text-[10px] font-mono uppercase font-semibold text-[#928a79] block">
                Total Agents Active
              </span>
              <span className="text-xl font-bold font-mono text-[#fbf7ef]">
                {agents.filter((a) => a.enabled).length}/{agents.length} Standing
              </span>
            </div>
          </div>
        </div>

        {/* Department Filter Pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2 pt-4 border-t border-[rgba(201,168,76,0.16)]">
          <span className="text-xs text-[#928a79] mr-2 font-medium">Department:</span>
          {(
            [
              { id: "all", label: "All Departments" },
              { id: "strategy", label: "Strategy & Triage" },
              { id: "validation", label: "Customer Discovery" },
              { id: "growth", label: "Growth & Outbound" },
              { id: "product", label: "Product & Architecture" },
            ] as const
          ).map((dept) => (
            <button
              type="button"
              key={dept.id}
              onClick={() => setSelectedDept(dept.id)}
              className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-all duration-200 smooth-spring border ${
                selectedDept === dept.id
                  ? "bg-[#c9a84c]/20 text-[#e8c97a] border-[rgba(201,168,76,0.45)]"
                  : "bg-[#0d0d0b] text-[#928a79] hover:text-[#fbf7ef] border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)]"
              }`}
            >
              {dept.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {routineError && (
        <div
          role="alert"
          className="p-3.5 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{routineError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRoutineError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-[2px] hover:bg-rose-500/20 text-rose-300 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Agents Roster Grid */}
      {filteredAgents.length === 0 ? (
        <GlassCard className="p-8 text-center bg-[#141410]/80 border-[rgba(201,168,76,0.16)] space-y-3">
          <p className="text-sm font-semibold text-[#f5f0e8]">
            No agents found in this department.
          </p>
          <p className="text-xs text-[#928a79]">
            Switch department filters or scaffold a new specialized agent for this role.
          </p>
          <div className="pt-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setSelectedDept("all")}
            >
              Show All Departments
            </Button>
          </div>
        </GlassCard>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredAgents.map((agent) => {
          const isRunning = agent.status === "running";

          return (
            <GlassCard
              key={agent.id}
              variant="elevated"
              className={`p-6 flex flex-col justify-between transition-colors duration-300 smooth-spring ${
                isRunning
                  ? "border-[rgba(232,201,122,0.5)] shadow-glass-glow bg-[#141410]"
                  : "bg-[#141410]/85 border-[rgba(201,168,76,0.18)] hover:border-[rgba(201,168,76,0.38)]"
              }`}
            >
              <div className="space-y-5">
                {/* Agent Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <AssistantAvatar3D
                      agentKeyOrId={agent.id}
                      size="md"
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
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-[#fbf7ef]">
                          {agent.displayName}
                        </h2>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] uppercase border ${
                            isRunning
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/30 animate-pulse motion-reduce:animate-none"
                              : agent.enabled
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                              : "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.16)]"
                          }`}
                        >
                          {isRunning ? "Running..." : agent.enabled ? "Active" : "Paused"}
                        </span>
                      </div>
                      <p className="text-xs text-[#d4cfc4] font-medium">{agent.role}</p>
                      <span className="text-[10px] text-[#928a79] font-mono mt-0.5 block">
                        Engine: {agent.model}
                      </span>
                    </div>
                  </div>

                  {/* Toggle Agent Enabled */}
                  <button
                    type="button"
                    onClick={() => toggleAgentEnabled(agent.id)}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-[2px] border transition-colors duration-200 smooth-spring ${
                      agent.enabled
                        ? "bg-[#1a1a15] hover:bg-[#24231b] text-[#d4cfc4] border-[rgba(201,168,76,0.24)]"
                        : "bg-[#0d0d0b] text-[#928a79] border-[rgba(201,168,76,0.16)] hover:text-[#f5f0e8]"
                    }`}
                  >
                    {agent.enabled ? "Pause" : "Enable"}
                  </button>
                </div>

                {/* System Prompt snippet */}
                <p className="text-xs text-[#928a79] italic bg-[#0d0d0b]/80 p-3 rounded-[2px] border border-[rgba(201,168,76,0.14)] leading-relaxed">
                  &ldquo;{agent.systemPrompt.replace(/\.+\)\.?$/, ").")}&rdquo;
                </p>

                {/* Skills tags */}
                <div className="flex flex-wrap gap-1.5">
                  {agent.skills.map((skill, sIdx) => (
                    <span
                      key={sIdx}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-[2px] bg-[#0d0d0b] text-[#d4cfc4] border border-[rgba(201,168,76,0.16)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>

                {/* Standing Routines Section */}
                <div className="space-y-3 pt-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#928a79] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#c9a84c]" />
                    <span>Standing Routines & Automated Jobs</span>
                  </span>

                  <div className="space-y-2.5">
                    {agent.routines.map((routine) => {
                      const isRoutineRunning =
                        runningRoutineId === routine.id || routine.status === "running";

                      return (
                        <div
                          key={routine.id}
                          className="p-3.5 rounded-[2px] bg-[#0d0d0b]/90 border border-[rgba(201,168,76,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring"
                        >
                          <div className="space-y-1">
                            <h3 className="text-xs font-bold text-[#fbf7ef] flex items-center gap-2">
                              <span>{routine.name}</span>
                              <span className="text-[10px] font-mono font-normal text-[#928a79] px-1.5 py-0.5 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.14)]">
                                {routine.schedule}
                              </span>
                            </h3>
                            <p className="text-[11px] text-[#928a79] leading-snug">
                              {routine.description}
                            </p>
                            {routine.lastRun && (
                              <span className="text-[10px] font-mono text-[#e8c97a]/85 block mt-0.5">
                                Last executed: {routine.lastRun}
                              </span>
                            )}
                          </div>

                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!agent.enabled || isRoutineRunning}
                            onClick={() => handleTriggerRoutine(routine.id)}
                            leftIcon={
                              isRoutineRunning ? (
                                <RotateCw className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )
                            }
                            className="shrink-0 font-semibold text-xs"
                          >
                            {isRoutineRunning ? "Running..." : "Run Routine"}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </GlassCard>
          );
        })}
      </div>
      )}

      {/* Routine Execution Results Modal */}
      {activeModalLog && typeof document !== "undefined" && createPortal(
        <div
          ref={modalRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="routine-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModalLog(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0d0d0b]/85 backdrop-blur-md animate-fade-in motion-reduce:animate-none"
        >
          <GlassCard
            variant="elevated"
            className="animate-modal-pop motion-reduce:animate-none max-w-2xl w-full p-6 bg-[#141410] border-[rgba(201,168,76,0.38)] shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-6"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[rgba(201,168,76,0.16)] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.3)] flex items-center justify-center text-xl">
                  {activeModalLog.agentAvatar}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#e8c97a] uppercase tracking-[0.1em]">
                      {activeModalLog.agentName}
                    </span>
                    <span className="text-[10px] font-mono text-[#928a79]">
                      • {activeModalLog.executedAt}
                    </span>
                  </div>
                  <h3 id="routine-modal-title" className="font-serif text-xl font-medium text-[#fbf7ef]">
                    {activeModalLog.headline}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalLog(null)}
                aria-label="Close execution results modal"
                className="p-1 rounded-[2px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Strategic Summary */}
            <div className="space-y-2">
              <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#d4cfc4]">
                Autonomous Executive Summary
              </h4>
              <p className="text-xs sm:text-sm text-[#f5f0e8] bg-[#0d0d0b]/90 p-4 rounded-[2px] border border-[rgba(201,168,76,0.16)] leading-relaxed">
                {activeModalLog.summary}
              </p>
            </div>

            {/* Deliverables Injected */}
            {activeModalLog.deliverablesCreated.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#e8c97a] flex items-center gap-1.5">
                  <FileText className="w-4 h-4" />
                  <span>Deliverables Synced to Roadmap</span>
                </h4>
                <div className="space-y-1.5">
                  {activeModalLog.deliverablesCreated.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-[2px] bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tactical Tasks Added */}
            {activeModalLog.tasksAdded.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#c9a84c] flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4" />
                  <span>Sprint Tasks Dispatched</span>
                </h4>
                <div className="space-y-1.5">
                  {activeModalLog.tasksAdded.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.22)] text-xs text-[#f5f0e8] flex items-center gap-2"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-[#e8c97a] shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Execution Trace Steps */}
            <div className="space-y-2">
              <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#928a79]">
                Agent Execution Telemetry
              </h4>
              <div className="space-y-2 font-mono text-xs">
                {activeModalLog.logSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-[2px] bg-[#0d0d0b]/90 border border-[rgba(201,168,76,0.16)] flex items-start justify-between gap-3"
                  >
                    <div>
                      <span className="text-[#e8c97a] font-semibold block">
                        {step.step}
                      </span>
                      <span className="text-[11px] text-[#928a79] font-sans">
                        {step.detail}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#928a79] shrink-0">
                      {step.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-[rgba(201,168,76,0.16)]">
              <Link href="/dashboard" className="w-full sm:w-auto">
                <Button size="sm" variant="secondary" className="w-full sm:w-auto">
                  View in Founder Dashboard
                </Button>
              </Link>
              <Link href="/chat" className="w-full sm:w-auto">
                <Button size="sm" variant="primary" className="w-full sm:w-auto">
                  Debate Output in Chat
                </Button>
              </Link>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActiveModalLog(null)}
                className="w-full sm:w-auto"
              >
                Close
              </Button>
            </div>
          </GlassCard>
        </div>,
        document.body
      )}

      {/* Recent Autonomous Execution History Stream */}
      <GlassCard className="p-6 bg-[#141410]/85 border-[rgba(201,168,76,0.18)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-lg font-medium text-[#fbf7ef] flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#c9a84c]" />
            <span>Autonomous Routine Execution Stream</span>
          </h2>
          <span className="text-xs font-mono text-[#928a79]">
            {executionLogs.length} recent executions logged
          </span>
        </div>

        <div className="space-y-3">
          {executionLogs.map((log) => (
            <button
              type="button"
              key={log.id}
              onClick={() => setActiveModalLog(log)}
              className="group w-full text-left p-3.5 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)] cursor-pointer transition-colors duration-200 smooth-spring flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span className="text-xl p-2 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)] shrink-0">
                  {log.agentAvatar}
                </span>
                <div>
                  <h3 className="text-xs font-bold text-[#fbf7ef] group-hover:text-[#e8c97a] transition-colors">
                    {log.headline}
                  </h3>
                  <p className="text-[11px] text-[#928a79] line-clamp-1 mt-0.5">
                    {log.summary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                <span className="text-[10px] font-mono text-[#928a79] bg-[#1a1a15] border border-[rgba(201,168,76,0.14)] px-2 py-0.5 rounded-[2px]">
                  {log.executedAt}
                </span>
                <ChevronRight className="w-4 h-4 text-[#928a79] group-hover:text-[#e8c97a] group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          ))}
        </div>
      </GlassCard>

      <ScaffoldAgentModal
        isOpen={isScaffoldOpen}
        onClose={() => setIsScaffoldOpen(false)}
      />
    </div>
  );
};
