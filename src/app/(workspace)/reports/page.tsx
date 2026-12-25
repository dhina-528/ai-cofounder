"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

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

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return "$0.00";
  if (Math.abs(amount) < 0.01) return `$${amount.toFixed(4)}`;
  return `$${amount.toFixed(2)}`;
}

export default function ReportsPage() {
  const { activeWorkspaceId } = useStartup();
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/reports`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Unable to load observability metrics.");
        return;
      }
      setData(await res.json());
    } catch {
      setError("Network error loading observability metrics.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <WorkspacePlatformShell
      title="Startup Reports & AI Cost Observability"
      subtitle="Live execution velocity, agent reliability, CRM conversion, and token usage metrics."
    >
      {error ? (
        <div
          role="alert"
          className="p-4 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Retry
          </Button>
        </div>
      ) : loading || !data ? (
        <SkeletonGrid count={4} label="Loading workspace observability metrics..." />
      ) : (
        <div className="space-y-6 animate-card-enter motion-reduce:animate-none">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <GlassCard className="p-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                Task Completion Rate
              </div>
              <div className="text-2xl font-bold text-[#fbf7ef] mt-1 font-mono">
                {data.execution.completionRate}%
              </div>
              <div className="text-[11px] text-[#928a79] mt-1">
                {data.execution.completedTasks}/{data.execution.totalTasks} tasks ·{" "}
                {data.execution.overdueTasks} overdue
              </div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                Agent Success Rate
              </div>
              <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
                {data.agents.successRate}%
              </div>
              <div className="text-[11px] text-[#928a79] mt-1">
                {data.agents.completedExecutions} ok / {data.agents.failedExecutions} failed
              </div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                AI Tokens & Cost
              </div>
              <div className="text-2xl font-bold text-[#e8c97a] mt-1 font-mono">
                {formatUsd(data.aiUsage.totalEstimatedCostUsd)}
              </div>
              <div className="text-[11px] text-[#928a79] mt-1">
                {data.aiUsage.totalTokens.toLocaleString()} total tokens
              </div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                CRM Conversion
              </div>
              <div className="text-2xl font-bold text-[#fbf7ef] mt-1 font-mono">
                {data.crm.conversionRate}%
              </div>
              <div className="text-[11px] text-[#928a79] mt-1">
                {data.crm.wonLeads}/{data.crm.totalLeads} leads won
              </div>
            </GlassCard>
          </div>

          <GlassCard className="p-5 space-y-3">
            <h2 className="font-serif text-base text-[#fbf7ef]">Recent AI Usage & Cost Ledger</h2>
            {data.aiUsage.recentRecords.length === 0 ? (
              <p className="text-xs text-[#928a79]">No AI model calls recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {data.aiUsage.recentRecords.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#fbf7ef]">{u.operation}</span>
                      <span className="text-[#928a79] ml-2 font-mono">
                        ({u.provider}/{u.model})
                      </span>
                    </div>
                    <div className="text-[#d4cfc4] font-mono">
                      {u.promptTokens + u.completionTokens} tok · {formatUsd(u.estimatedCostUsd)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
