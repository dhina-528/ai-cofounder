"use client";

import React from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useStartup } from "@/context/StartupContext";
import { computeRunwayDiagnosis } from "@/lib/readiness";
import { DollarSign, Flame, TrendingUp, ShieldCheck } from "lucide-react";

export const RunwayCard: React.FC = () => {
  const { project, updateProject } = useStartup();

  const financials = project.financials ?? {
    cashOnHand: 45000,
    monthlyBurn: 3500,
    monthlyRevenue: 400,
    monthlyGrowthPercent: 20,
  };

  const diagnosis = computeRunwayDiagnosis(financials);

  const updateField = (key: keyof typeof financials, rawValue: string) => {
    const parsed = Number(rawValue);
    const nextValue = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    updateProject({
      financials: {
        ...financials,
        [key]: nextValue,
      },
    });
  };

  const badgeTone =
    diagnosis.status === "Default Alive"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
      : diagnosis.status === "Healthy Runway"
      ? "bg-brand-cyan/15 text-brand-cyan border-brand-cyan/40"
      : diagnosis.status === "Watch Burn"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
      : "bg-rose-500/15 text-rose-300 border-rose-500/40";

  return (
    <GlassCard className="p-5 bg-navy-900/70 border-slate-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
            <DollarSign className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              Runway & Default-Alive Unit Economics
            </h3>
            <p className="text-[11px] text-slate-400">
              Live financial discipline model persisted to your workspace
            </p>
          </div>
        </div>

        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border self-start sm:self-center ${badgeTone}`}>
          {diagnosis.status}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1 block">
          <span className="text-[10px] uppercase font-semibold text-slate-400">Cash on Hand ($)</span>
          <input
            type="number"
            min={0}
            value={financials.cashOnHand}
            onChange={(e) => updateField("cashOnHand", e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-brand-cyan"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] uppercase font-semibold text-slate-400">Monthly Burn ($)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyBurn}
            onChange={(e) => updateField("monthlyBurn", e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-brand-cyan"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] uppercase font-semibold text-slate-400">Monthly Revenue ($)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyRevenue}
            onChange={(e) => updateField("monthlyRevenue", e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-brand-cyan"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] uppercase font-semibold text-slate-400">MoM Growth (%)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyGrowthPercent}
            onChange={(e) => updateField("monthlyGrowthPercent", e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-brand-cyan"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <div className="p-3 rounded-xl bg-navy-950/80 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase text-slate-400 block">Net Monthly Burn</span>
            <span className="text-sm font-bold text-white font-mono">
              {diagnosis.netMonthlyBurn <= 0
                ? `+$${Math.abs(diagnosis.netMonthlyBurn).toLocaleString()} Profit`
                : `$${diagnosis.netMonthlyBurn.toLocaleString()}/mo`}
            </span>
          </div>
          <Flame className="w-4 h-4 text-amber-400" />
        </div>

        <div className="p-3 rounded-xl bg-navy-950/80 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase text-slate-400 block">Estimated Runway</span>
            <span className="text-sm font-bold text-white font-mono">
              {diagnosis.runwayMonths === null ? "Infinite (Cash+)" : `${diagnosis.runwayMonths} months`}
            </span>
          </div>
          <ShieldCheck className="w-4 h-4 text-brand-cyan" />
        </div>

        <div className="p-3 rounded-xl bg-navy-950/80 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase text-slate-400 block">Breakeven Horizon</span>
            <span className="text-sm font-bold text-white font-mono">
              {diagnosis.monthsToBreakeven === 0
                ? "Breakeven Reached"
                : diagnosis.monthsToBreakeven !== null
                ? `${diagnosis.monthsToBreakeven} months`
                : "Increase MRR / Cut Burn"}
            </span>
          </div>
          <TrendingUp className="w-4 h-4 text-emerald-400" />
        </div>
      </div>
    </GlassCard>
  );
};
