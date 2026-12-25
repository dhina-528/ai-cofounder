"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, DollarSign, AlertCircle, RotateCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

interface FinRecord {
  id: string;
  type: "INCOME" | "EXPENSE";
  category: string;
  vendor?: string | null;
  amount: number;
  occurredAt: string;
  isRecurring: boolean;
  isEstimate: boolean;
}

interface FinMetrics {
  totalActualIncome: number;
  totalActualExpenses: number;
  netActualCashBalance: number;
  monthlyBurnRate: number | null;
  estimatedRunwayMonths: number | null;
  mrr: number | null;
  projections: {
    conservativeMonthlyNet: number | null;
    baseMonthlyNet: number | null;
    optimisticMonthlyNet: number | null;
  };
}

export default function FinancePage() {
  const { activeWorkspaceId } = useStartup();
  const [records, setRecords] = useState<FinRecord[]>([]);
  const [metrics, setMetrics] = useState<FinMetrics | null>(null);
  const [type, setType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [category, setCategory] = useState("Infrastructure");
  const [amount, setAmount] = useState("");
  const [isRecurring, setIsRecurring] = useState(true);
  const [isEstimate, setIsEstimate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/finance`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load financial records.");
        return;
      }
      const data = await res.json();
      setRecords(data.records || []);
      setMetrics(data.metrics || null);
    } catch {
      setError("Network error loading financial records.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !amount) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/finance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          category,
          amount: Number(amount),
          isRecurring,
          isEstimate,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to save financial record.");
        return;
      }
      setAmount("");
      await load();
    } catch {
      setError("Network error saving financial record.");
    }
  };

  const remove = async (id: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/finance?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to delete financial record.");
        return;
      }
      await load();
    } catch {
      setError("Network error deleting financial record.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="Finance & Runway Intelligence"
      subtitle="Track actual income and expenses separately from estimated projections without fabricated figures."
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
            onClick={() => {
              setLoading(true);
              void load();
            }}
            leftIcon={<RotateCw className="w-3 h-3" />}
          >
            Retry
          </Button>
        </div>
      )}
      {loading ? (
        <SkeletonGrid count={3} label="Loading financial records..." />
      ) : (
        <div className="space-y-6 animate-card-enter motion-reduce:animate-none">
          {metrics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <GlassCard className="p-5">
                <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                  Net Actual Cash
                </div>
                <div className="text-2xl font-bold text-[#fbf7ef] mt-1 font-mono">
                  ${metrics.netActualCashBalance.toLocaleString()}
                </div>
              </GlassCard>
              <GlassCard className="p-5">
                <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                  Monthly Burn Rate
                </div>
                <div className="text-xl sm:text-2xl font-bold text-[#fbf7ef] mt-1 font-mono whitespace-nowrap">
                  {metrics.monthlyBurnRate !== null
                    ? `$${metrics.monthlyBurnRate.toLocaleString()}/mo`
                    : "No burn data"}
                </div>
              </GlassCard>
              <GlassCard className="p-5">
                <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                  Estimated Runway
                </div>
                <div className="text-2xl font-bold text-[#e8c97a] mt-1 font-mono">
                  {metrics.estimatedRunwayMonths !== null
                    ? `${metrics.estimatedRunwayMonths} mos`
                    : "N/A"}
                </div>
              </GlassCard>
              <GlassCard className="p-5">
                <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                  Recorded MRR
                </div>
                <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
                  {metrics.mrr !== null ? `$${metrics.mrr.toLocaleString()}` : "$0"}
                </div>
              </GlassCard>
            </div>
          )}

          <GlassCard className="p-5">
            <form onSubmit={handleAdd} className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-[11px] font-mono text-[#928a79] mb-1">Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as "INCOME" | "EXPENSE")}
                  className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                >
                  <option value="EXPENSE">Expense</option>
                  <option value="INCOME">Income</option>
                </select>
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="block text-[11px] font-mono text-[#928a79] mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#928a79] mb-1">Amount (USD)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-32 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[#d4cfc4] pb-2">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                />
                Recurring
              </label>
              <label className="flex items-center gap-1.5 text-xs text-amber-300 pb-2">
                <input
                  type="checkbox"
                  checked={isEstimate}
                  onChange={(e) => setIsEstimate(e.target.checked)}
                />
                Estimate
              </label>
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Record
              </Button>
            </form>
          </GlassCard>

          <GlassCard className="divide-y divide-[rgba(201,168,76,0.14)]">
            {records.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#928a79]">
                <DollarSign className="w-8 h-8 mx-auto mb-2 text-[#c9a84c]/50" />
                No financial records entered yet.
              </div>
            ) : (
              records.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex items-center justify-between hover:bg-[#1a1a15]/60 transition-colors duration-200 smooth-spring"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#fbf7ef] flex items-center gap-2">
                      <span>{r.category}</span>
                      {r.isEstimate && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          ESTIMATE
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#928a79]">
                      {r.type} · {r.isRecurring ? "Recurring" : "One-time"} ·{" "}
                      {new Date(r.occurredAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm font-bold font-mono ${
                        r.type === "INCOME" ? "text-emerald-400" : "text-rose-300"
                      }`}
                    >
                      {r.type === "INCOME" ? "+" : "-"}${r.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => void remove(r.id)}
                      aria-label="Delete financial record"
                      className="text-[#928a79] hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </GlassCard>
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
