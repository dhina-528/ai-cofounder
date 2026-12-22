"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Sparkles, Play, Workflow, Pause, AlertCircle, CheckCircle2 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { AssistantAvatar3D } from "./AssistantAvatar3D";
import { useStartup } from "@/context/StartupContext";

interface PlatformAgentConfig {
  id: string;
  agentKey: string;
  displayName: string;
  role: string;
  department: string;
  modelPreference: string | null;
  enabled: boolean;
}

interface PlatformExecution {
  id: string;
  agentKey: string;
  status: string;
  provider?: string | null;
  model?: string | null;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  outputJson?: {
    headline?: string;
    executiveSummary?: string;
    artifactId?: string;
  } | null;
  errorMessage?: string | null;
  startedAt: string;
}

export const SpecialistTeamPanel: React.FC = () => {
  const { activeWorkspaceId, isAuthenticated } = useStartup();
  const [agents, setAgents] = useState<PlatformAgentConfig[]>([]);
  const [executions, setExecutions] = useState<PlatformExecution[]>([]);
  const [loading, setLoading] = useState(false);
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [orchestrateObjective, setOrchestrateObjective] = useState("");
  const [orchestrating, setOrchestrating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated || !activeWorkspaceId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setAgents(data.agents || []);
        setExecutions(data.executions || []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, isAuthenticated]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleAgent = async (agent: PlatformAgentConfig) => {
    if (!activeWorkspaceId) return;
    setErrorMessage(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentKey: agent.agentKey, enabled: !agent.enabled }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErrorMessage(d.error || "Unable to update agent state.");
      return;
    }
    await load();
  };

  const handleRunAgent = async (agentKey: string) => {
    if (!activeWorkspaceId) return;
    const prompt = (prompts[agentKey] || "").trim();
    if (prompt.length < 3) {
      setErrorMessage(`Enter a specific instruction for ${agentKey} (at least 3 characters).`);
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setRunningKey(agentKey);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents/${agentKey}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error || `Execution failed for ${agentKey}.`);
      } else {
        setStatusMessage(
          `${agentKey} generated deliverable "${data.artifact?.title || "Report"}" cleanly.`
        );
        setPrompts((prev) => ({ ...prev, [agentKey]: "" }));
        await load();
      }
    } catch {
      setErrorMessage("Network error while executing specialist agent.");
    } finally {
      setRunningKey(null);
    }
  };

  const handleOrchestrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || orchestrateObjective.trim().length < 5) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setOrchestrating(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents/orchestrate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objective: orchestrateObjective.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error || "Multi-agent workflow failed.");
      } else {
        setStatusMessage(
          `Multi-agent workflow completed (${data.steps?.length || 0} agents synced) & logged to Decision Center.`
        );
        setOrchestrateObjective("");
        await load();
      }
    } catch {
      setErrorMessage("Network error starting multi-agent workflow.");
    } finally {
      setOrchestrating(false);
    }
  };

  if (!isAuthenticated || !activeWorkspaceId) {
    return (
      <GlassCard className="p-8 text-center space-y-3">
        <Bot className="w-8 h-8 mx-auto text-[#c9a84c]" />
        <h3 className="font-serif text-lg text-[#fbf7ef]">
          Sign in to invoke the 6-Agent Co-Founder Studio
        </h3>
        <p className="text-xs text-[#928a79] max-w-md mx-auto">
          ALEX (Strategy), SCOUT (Research), PULSE (Growth), NEXUS (Product), FINN (Finance), and LEGALIS (Compliance) persist metered runs, deliverables, and approval requests in your workspace database.
        </p>
      </GlassCard>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 rounded-[2px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Multi-Agent Sequential Orchestrator */}
      <GlassCard className="p-5 space-y-3 border-[rgba(201,168,76,0.3)]">
        <div className="flex items-center gap-2">
          <Workflow className="w-4 h-4 text-[#e8c97a]" />
          <h3 className="font-serif text-lg text-[#fbf7ef]">
            Multi-Agent Executive Orchestrator
          </h3>
        </div>
        <p className="text-xs text-[#928a79]">
          Run the default 5-agent executive sequence (ALEX → SCOUT → NEXUS → FINN → PULSE) on a strategic objective to synthesize deliverables and a Proposed Decision, or invoke all 6 specialists (including LEGALIS) individually below.
        </p>
        <form onSubmit={handleOrchestrate} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={orchestrateObjective}
            onChange={(e) => setOrchestrateObjective(e.target.value)}
            placeholder="Objective (e.g., Launch B2B beta in 30 days with $5k budget)..."
            className="flex-1 px-3.5 py-2.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-sm text-[#fbf7ef] placeholder-[#928a79] focus:outline-none focus:border-[#e8c97a]"
          />
          <Button type="submit" disabled={orchestrating || orchestrateObjective.trim().length < 5}>
            <Sparkles className="w-4 h-4 mr-1.5" />
            {orchestrating ? "Orchestrating..." : "Orchestrate Team"}
          </Button>
        </form>
      </GlassCard>

      {/* 6 Specialists Grid */}
      {loading && agents.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#928a79] animate-pulse">
          Loading specialist configurations...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {agents.map((agent) => (
            <GlassCard key={agent.id} variant="hoverable" className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <AssistantAvatar3D
                    agentKeyOrId={agent.agentKey}
                    size="sm"
                    state={
                      !agent.enabled
                        ? "paused"
                        : runningKey === agent.agentKey
                        ? "running"
                        : "assigned"
                    }
                  />
                  <div>
                    <div className="text-sm font-bold text-[#fbf7ef]">
                      {agent.displayName}{" "}
                      <span className="text-[10px] font-mono uppercase text-[#c9a84c] ml-1">
                        [{agent.department}]
                      </span>
                    </div>
                    <div className="text-xs text-[#928a79]">{agent.role}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleAgent(agent)}
                  className={`px-2 py-1 rounded-[2px] text-[10px] font-mono uppercase flex items-center gap-1 border ${
                    agent.enabled
                      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                      : "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.18)]"
                  }`}
                >
                  {agent.enabled ? (
                    <Play className="w-2.5 h-2.5" />
                  ) : (
                    <Pause className="w-2.5 h-2.5" />
                  )}
                  {agent.enabled ? "Active" : "Paused"}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={prompts[agent.agentKey] || ""}
                  onChange={(e) =>
                    setPrompts((prev) => ({ ...prev, [agent.agentKey]: e.target.value }))
                  }
                  placeholder={`Assign a task to ${agent.displayName}...`}
                  className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.2)] text-xs text-[#fbf7ef] placeholder-[#928a79] focus:outline-none focus:border-[#e8c97a]"
                />
                <Button
                  size="sm"
                  disabled={!agent.enabled || runningKey === agent.agentKey}
                  onClick={() => handleRunAgent(agent.agentKey)}
                >
                  {runningKey === agent.agentKey ? "Running..." : "Execute"}
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {/* Metered Execution Ledger */}
      <GlassCard className="p-5 space-y-3">
        <h4 className="font-serif text-base text-[#fbf7ef]">
          Recent Specialist Runs & Cost Telemetry ({executions.length})
        </h4>
        {executions.length === 0 ? (
          <p className="text-xs text-[#928a79]">No specialist executions recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {executions.slice(0, 8).map((ex) => (
              <div
                key={ex.id}
                className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.14)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-[#e8c97a] font-semibold mr-2">
                    [{ex.agentKey}]
                  </span>
                  <span className="text-[#fbf7ef] font-medium">
                    {ex.outputJson?.headline || ex.errorMessage || "Execution logged"}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono text-[#928a79] shrink-0">
                  <span>{ex.status}</span>
                  <span>
                    {ex.promptTokens + ex.completionTokens} tok · ${ex.estimatedCostUsd}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
