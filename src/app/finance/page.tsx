"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, DollarSign } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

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
  const { activeWorkspaceId } = useAuth();
  const [records, setRecords] = useState<FinRecord[]>([]);
  const [metrics, setMetrics] = useState<FinMetrics | null>(null);
  const [type, setType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [category, setCategory] = useState("Infrastructure");
  const [amount, setAmount] = useState("");
  const [isRecurring, setIsRecurring] = useState(true);
  const [isEstimate, setIsEstimate] = useState(false);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/finance`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setRecords(data.records || []);
      setMetrics(data.metrics || null);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !amount) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/finance`, {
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
    setAmount("");
    await load();
  };

  const remove = async (id: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/finance?id=${id}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Finance & Runway Intelligence"
      subtitle="Track actual income & expenses separately from estimated projections. Never fabricates financial figures."
    >
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
            <div className="text-xs text-slate-400">Net Actual Cash</div>
            <div className="text-2xl font-bold text-white mt-1">
              \${metrics.netActualCashBalance.toLocaleString()}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
            <div className="text-xs text-slate-400">Monthly Burn Rate</div>
            <div className="text-2xl font-bold text-white mt-1">
              {metrics.monthlyBurnRate !== null
                ? `\$${metrics.monthlyBurnRate.toLocaleString()}/mo`
                : "Insufficient data"}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
            <div className="text-xs text-slate-400">Estimated Runway</div>
            <div className="text-2xl font-bold text-brand-cyan mt-1">
              {metrics.estimatedRunwayMonths !== null
                ? `${metrics.estimatedRunwayMonths} mos`
                : "N/A"}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
            <div className="text-xs text-slate-400">Recorded MRR</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {metrics.mrr !== null ? `\$${metrics.mrr.toLocaleString()}` : "\$0"}
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 flex flex-wrap gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "INCOME" | "EXPENSE")}
            className="px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
          </select>
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="block text-[11px] text-slate-400 mb-1">Category</label>
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Amount (USD)</label>
          <input
            type="number"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-32 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <label className="flex items-center gap-1.5 text-xs text-slate-300 pb-2">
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
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Record
        </button>
      </form>

      <div className="rounded-2xl bg-navy-900/80 border border-slate-800 divide-y divide-slate-800">
        {records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            <DollarSign className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No financial records entered yet.
          </div>
        ) : (
          records.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-white flex items-center gap-2">
                  <span>{r.category}</span>
                  {r.isEstimate && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                      ESTIMATE
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400">
                  {r.type} • {r.isRecurring ? "Recurring" : "One-time"} •{" "}
                  {new Date(r.occurredAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-sm font-bold ${
                    r.type === "INCOME" ? "text-emerald-400" : "text-red-300"
                  }`}
                >
                  {r.type === "INCOME" ? "+" : "-"}\${r.amount.toLocaleString()}
                </span>
                <button onClick={() => remove(r.id)} className="text-slate-500 hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </WorkspaceShell>
  );
}
