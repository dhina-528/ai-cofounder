"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Play, Pause, Layers, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface AgentItem {
  id: string;
  agentKey: string;
  displayName: string;
  role: string;
  department: string;
  systemPrompt: string;
  enabled: boolean;
}

interface ExecutionItem {
  id: string;
  agentKey: string;
  triggerType: string;
  status: string;
  provider?: string | null;
  model?: string | null;
  estimatedCostUsd: number;
  errorMessage?: string | null;
  startedAt: string;
  logs: Array<{ id: string; stepName: string; status: string; detail: string }>;
}

export default function AgentsPage() {
  const { activeWorkspaceId } = useAuth();
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [executions, setExecutions] = useState<ExecutionItem[]>([]);
  const [selectedAgent, setSelectedAgent] = useState("ALEX");
  const [prompt, setPrompt] = useState("");
  const [orchestrateObj, setOrchestrateObj] = useState("");
  const [running, setRunning] = useState(false);
  const [orchestrating, setOrchestrating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAgents(data.agents || []);
      setExecutions(data.executions || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !prompt.trim()) return;
    setError(null);
    setSuccess(null);
    setRunning(true);
    try {
      const res = await fetch(
        `/api/workspaces/${activeWorkspaceId}/agents/${selectedAgent}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Agent execution failed.");
      } else {
        setSuccess(
          `${selectedAgent} completed: "${data.output?.headline || "Deliverable created"}" (saved to Deliverables Hub).`
        );
        setPrompt("");
        await load();
      }
    } catch {
      setError("Network error running agent.");
    } finally {
      setRunning(false);
    }
  };

  const handleOrchestrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !orchestrateObj.trim()) return;
    setError(null);
    setSuccess(null);
    setOrchestrating(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/agents/orchestrate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objective: orchestrateObj }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Multi-agent orchestration failed.");
      } else {
        setSuccess(
          `Multi-agent workflow completed (${data.steps?.length || 0} agents). Proposal added to Decision Feed.`
        );
        setOrchestrateObj("");
        await load();
      }
    } catch {
      setError("Network error running orchestration.");
    } finally {
      setOrchestrating(false);
    }
  };

  const toggleEnabled = async (agent: AgentItem) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/agents`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentKey: agent.agentKey, enabled: !agent.enabled }),
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="AI Agent Command Center"
      subtitle="6 specialized startup agents with real server-side LLM execution, persistent artifacts, and audit logs."
    >
      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {agents.map((a) => (
          <div
            key={a.id}
            className={`p-5 rounded-2xl border transition ${
              selectedAgent === a.agentKey
                ? "bg-navy-900 border-brand-cyan/60"
                : "bg-navy-900/70 border-slate-800"
            }`}
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand-cyan/15 border border-brand-cyan/30 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-brand-cyan" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{a.displayName}</h3>
                  <p className="text-[11px] text-slate-400">{a.role}</p>
                </div>
              </div>
              <button
                onClick={() => toggleEnabled(a)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 ${
                  a.enabled
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {a.enabled ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
                {a.enabled ? "Active" : "Paused"}
              </button>
            </div>
            <p className="text-xs text-slate-400 line-clamp-2 mb-3">{a.systemPrompt}</p>
            <button
              onClick={() => setSelectedAgent(a.agentKey)}
              className="text-xs font-semibold text-brand-cyan hover:underline"
            >
              Select {a.displayName} →
            </button>
          </div>
        ))}
      </div>

      {/* Run Single Agent & Multi-Agent Orchestration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <form
          onSubmit={handleRunAgent}
          className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4"
        >
          <h2 className="text-base font-semibold text-white">
            Run Specialist Agent ({selectedAgent})
          </h2>
          <textarea
            rows={3}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Assign a concrete task to ${selectedAgent}...`}
            className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
          />
          <button
            type="submit"
            disabled={running}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? "Executing on Server..." : `Execute ${selectedAgent}`}
          </button>
        </form>

        <form
          onSubmit={handleOrchestrate}
          className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-violet" />
            <h2 className="text-base font-semibold text-white">
              Multi-Agent Collaboration Pipeline
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Coordinates ALEX → SCOUT → NEXUS → FINN → PULSE sequentially on a shared objective and proposes a unified decision.
          </p>
          <textarea
            rows={2}
            required
            value={orchestrateObj}
            onChange={(e) => setOrchestrateObj(e.target.value)}
            placeholder="e.g., Prepare a complete SaaS launch plan for Q2..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
          />
          <button
            type="submit"
            disabled={orchestrating}
            className="px-4 py-2.5 rounded-xl bg-brand-violet/20 border border-brand-violet/40 text-brand-violet hover:bg-brand-violet/30 text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5" />
            {orchestrating ? "Orchestrating Team..." : "Launch Multi-Agent Workflow"}
          </button>
        </form>
      </div>

      {/* Execution History */}
      <div className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
        <h2 className="text-base font-semibold text-white">Execution History & Logs</h2>
        {executions.length === 0 ? (
          <p className="text-xs text-slate-400">No agent executions recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {executions.map((ex) => (
              <div key={ex.id} className="p-4 rounded-xl bg-navy-950/80 border border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{ex.agentKey}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                        ex.status === "COMPLETED"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : ex.status === "FAILED"
                          ? "bg-red-500/15 text-red-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {ex.status}
                    </span>
                    {ex.provider && (
                      <span className="text-[10px] text-slate-400">
                        {ex.provider}/{ex.model} • \${ex.estimatedCostUsd}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(ex.startedAt).toLocaleString()}
                  </span>
                </div>
                {ex.errorMessage && (
                  <p className="text-xs text-red-300 mb-2">{ex.errorMessage}</p>
                )}
                {ex.logs?.length > 0 && (
                  <div className="space-y-1 pl-3 border-l border-slate-800">
                    {ex.logs.map((l) => (
                      <div key={l.id} className="text-[11px] text-slate-400">
                        <span className="text-slate-300 font-medium">{l.stepName}:</span> {l.detail}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
