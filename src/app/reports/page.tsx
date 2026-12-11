"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface ReportsPayload {
  execution: {
    totalTasks: number;
    completedTasks: number;
    completionRate: number;
    overdueTasks: number;
    totalMilestones: number;
    completedMilestones: number;
    artifactsGenerated: number;
  };
  agents: {
    totalExecutions: number;
    completedExecutions: number;
    failedExecutions: number;
    successRate: number;
  };
  aiUsage: {
    totalTokens: number;
    totalEstimatedCostUsd: number;
    recentRecords: Array<{
      id: string;
      provider: string;
      model: string;
      operation: string;
      promptTokens: number;
      completionTokens: number;
      estimatedCostUsd: number;
      createdAt: string;
    }>;
  };
  crm: {
    totalLeads: number;
    wonLeads: number;
    conversionRate: number;
  };
}

export default function ReportsPage() {
  const { activeWorkspaceId } = useAuth();
  const [data, setData] = useState<ReportsPayload | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/reports`, {
      cache: "no-store",
    });
    if (res.ok) {
      setData(await res.json());
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <WorkspaceShell
      title="Startup Reports & AI Cost Observability"
      subtitle="Live execution velocity, agent reliability, CRM conversion, and token usage metrics."
    >
      {!data ? (
        <div className="p-8 text-center text-sm text-slate-400">
          <BarChart3 className="w-8 h-8 mx-auto mb-2 text-slate-600" />
          Loading analytics...
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="text-xs text-slate-400">Task Completion Rate</div>
              <div className="text-2xl font-bold text-white mt-1">
                {data.execution.completionRate}%
              </div>
              <div className="text-[11px] text-slate-400">
                {data.execution.completedTasks}/{data.execution.totalTasks} tasks •{" "}
                {data.execution.overdueTasks} overdue
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="text-xs text-slate-400">Agent Success Rate</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {data.agents.successRate}%
              </div>
              <div className="text-[11px] text-slate-400">
                {data.agents.completedExecutions} ok / {data.agents.failedExecutions} failed
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="text-xs text-slate-400">AI Tokens & Cost</div>
              <div className="text-2xl font-bold text-brand-cyan mt-1">
                \${data.aiUsage.totalEstimatedCostUsd}
              </div>
              <div className="text-[11px] text-slate-400">
                {data.aiUsage.totalTokens.toLocaleString()} total tokens
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="text-xs text-slate-400">CRM Conversion</div>
              <div className="text-2xl font-bold text-white mt-1">
                {data.crm.conversionRate}%
              </div>
              <div className="text-[11px] text-slate-400">
                {data.crm.wonLeads}/{data.crm.totalLeads} leads won
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-white">Recent AI Usage & Cost Ledger</h2>
            {data.aiUsage.recentRecords.length === 0 ? (
              <p className="text-xs text-slate-400">No AI model calls recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {data.aiUsage.recentRecords.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl bg-navy-950 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">{u.operation}</span>
                      <span className="text-slate-400 ml-2">
                        ({u.provider}/{u.model})
                      </span>
                    </div>
                    <div className="text-slate-300">
                      {u.promptTokens + u.completionTokens} tok • \${u.estimatedCostUsd}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
