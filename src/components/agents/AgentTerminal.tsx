"use client";

import React, { useState, useRef, useEffect } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useStartup } from "@/context/StartupContext";
import { skillCatalog } from "@/lib/skills";
import { Terminal, Send, RotateCw } from "lucide-react";

interface TerminalLine {
  id: string;
  type: "input" | "output" | "error" | "system";
  text: string;
}

export const AgentTerminal: React.FC = () => {
  const { project, agents, runStandingRoutine, isHydrated } = useStartup();
  const [cmd, setCmd] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [history, setHistory] = useState<TerminalLine[]>([
    {
      id: "sys-1",
      type: "system",
      text: `AI Co-Founder Engine v1.0.0 (agent bridge online)`,
    },
    {
      id: "sys-2",
      type: "system",
      text: `Active Venture: ${project.name} (${project.stage}) · Type "help" or "status" to interact.`,
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isHydrated) return;
    setHistory((prev) =>
      prev.map((line) =>
        line.id === "sys-2"
          ? {
              ...line,
              text: `Active Venture: ${project.name} (${project.stage}) · ${agents.length} agents loaded · Type "help" or "status" to interact.`,
            }
          : line
      )
    );
  }, [isHydrated, project.name, project.stage, agents.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  const handleCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmd.trim();
    if (!trimmed || isExecuting) return;

    const userLine: TerminalLine = {
      id: `in-${Date.now()}`,
      type: "input",
      text: `$ ${trimmed}`,
    };

    setHistory((prev) => [...prev, userLine]);
    setCmd("");

    const lower = trimmed.toLowerCase();

    if (lower === "help") {
      setHistory((prev) => [
        ...prev,
        {
          id: `out-${Date.now()}`,
          type: "output",
          text: `Available Commands:
  • status    - Display all active agents & scheduled standing routines
  • triage    - Execute morning sprint triage with Alex Vanguard
  • scout     - Generate Mom Test customer discovery interview questions
  • skills    - List all modular skills in the engine library
  • metrics   - View current venture traction & readiness score
  • clear     - Clear terminal buffer`,
        },
      ]);
    } else if (lower === "status") {
      const summary = agents
        .map(
          (a) =>
            `[${a.enabled ? a.status.toUpperCase() : "PAUSED"}] ${a.displayName} (${a.department}) -> Model: ${a.model} | Schedule: ${a.schedule} | Routines: ${a.routines.length}`
        )
        .join("\n");

      setHistory((prev) => [
        ...prev,
        {
          id: `out-${Date.now()}`,
          type: "output",
          text: `Autonomous Co-Founder Team Status (${agents.length} agents):\n${summary}`,
        },
      ]);
    } else if (lower === "triage" || lower === "scout") {
      const routineId =
        lower === "triage" ? "routine-triage" : "routine-interview-guide";
      const foundAgent = agents.find((a) =>
        a.routines.some((r) => r.id === routineId)
      );

      if (foundAgent?.enabled === false) {
        setHistory((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            type: "error",
            text: `Agent paused: ${foundAgent.displayName} is currently paused. Re-enable ${foundAgent.displayName} in the Autonomous Agents roster before running "${lower}".`,
          },
        ]);
        return;
      }

      const dispatchMsg =
        lower === "triage"
          ? "Dispatching routine-triage to Alex Vanguard..."
          : "Dispatching interview generator to Scout...";

      setHistory((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          type: "system",
          text: dispatchMsg,
        },
      ]);

      setIsExecuting(true);
      try {
        const res = await runStandingRoutine(routineId);
        const detail =
          lower === "triage"
            ? `Deliverables created: ${res.deliverablesCreated.join(", ") || "None"}`
            : `Dispatched task: ${res.tasksAdded.join(", ") || "None"}`;

        setHistory((prev) => [
          ...prev,
          {
            id: `out-${Date.now()}`,
            type: "output",
            text: `✓ ${res.headline}\n${res.summary}\n${detail}`,
          },
        ]);
      } catch (err) {
        setHistory((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            type: "error",
            text: `Execution error: ${err instanceof Error ? err.message : "Failed to run routine."}`,
          },
        ]);
      } finally {
        setIsExecuting(false);
      }
    } else if (lower === "skills") {
      const skillLines = skillCatalog
        .map(
          (s, idx) =>
            `  ${idx + 1}. ${s.id} (${s.category}) - ${s.displayName} [${s.assignedAgent}]`
        )
        .join("\n");

      setHistory((prev) => [
        ...prev,
        {
          id: `out-${Date.now()}`,
          type: "output",
          text: `Loaded Engine Skills (${skillCatalog.length}):\n${skillLines}`,
        },
      ]);
    } else if (lower === "metrics") {
      setHistory((prev) => [
        ...prev,
        {
          id: `out-${Date.now()}`,
          type: "output",
          text: `Venture Metrics for ${project.name}:
  • Stage: ${project.stage.toUpperCase()}
  • Progress: ${project.progressPercent}%
  • Readiness Score: ${project.readinessScore}/100
  • Tasks Remaining: ${project.metrics.tasksRemainingThisWeek}
  • Target: "${project.currentWeeklyGoal}"`,
        },
      ]);
    } else if (lower === "clear") {
      setHistory([]);
    } else {
      setHistory((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          type: "error",
          text: `command not found: "${trimmed}". Type "help" for available commands.`,
        },
      ]);
    }
  };

  return (
    <GlassCard className="p-5 bg-[#090907] border-[rgba(201,168,76,0.2)] space-y-3 font-mono text-xs">
      {/* Terminal Titlebar */}
      <div className="flex items-center justify-between border-b border-[rgba(201,168,76,0.16)] pb-2 text-[#928a79]">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <span className="text-[11px] text-[#d4cfc4] ml-2 flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-[#c9a84c]" />
            <span>ai-cofounder-cli ~ agent-bridge</span>
          </span>
        </div>

        <span className="text-[10px] text-[#928a79]">
          {isExecuting ? "Executing routine..." : "Next.js / TS Bridge"}
        </span>
      </div>

      {/* Terminal Output */}
      <div className="space-y-1.5 min-h-[160px] max-h-[240px] overflow-y-auto pr-1">
        {history.map((line) => (
          <div
            key={line.id}
            className={`whitespace-pre-wrap leading-relaxed ${
              line.type === "input"
                ? "text-[#e8c97a] font-bold"
                : line.type === "system"
                ? "text-[#928a79] italic"
                : line.type === "error"
                ? "text-rose-400"
                : "text-emerald-300"
            }`}
          >
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Command Input Prompt */}
      <form
        onSubmit={handleCommand}
        aria-label="Agent terminal command prompt"
        className="flex items-center gap-2 pt-2 border-t border-[rgba(201,168,76,0.16)]"
      >
        <span className="text-[#c9a84c] select-none font-bold" aria-hidden="true">❯</span>
        <input
          type="text"
          value={cmd}
          disabled={isExecuting}
          onChange={(e) => setCmd(e.target.value)}
          aria-label="Terminal command"
          placeholder={
            isExecuting
              ? "Running routine..."
              : "Type command (e.g. status, triage, scout, skills, help)..."
          }
          className="flex-1 bg-transparent text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none text-xs disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isExecuting || !cmd.trim()}
          aria-label="Run terminal command"
          className="text-[#928a79] hover:text-[#e8c97a] disabled:opacity-40 transition-colors duration-200 smooth-spring"
        >
          {isExecuting ? (
            <RotateCw className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
        </button>
      </form>
    </GlassCard>
  );
};
