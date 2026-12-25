"use client";

import React from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { useStartup } from "@/context/StartupContext";
import { computeRunwayDiagnosis } from "@/lib/readiness";
import { ArrowRight, DollarSign, Flame, TrendingUp, ShieldCheck } from "lucide-react";

export const RunwayCard: React.FC = () => {
  const { project, updateProject } = useStartup();

  const isDefaultAssumptions = !project.financials;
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
      ? "bg-[#c9a84c]/15 text-[#e8c97a] border-[#c9a84c]/40"
      : diagnosis.status === "Watch Burn"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
      : "bg-rose-500/15 text-rose-300 border-rose-500/40";

  return (
    <GlassCard className="p-5 space-y-4 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(201,168,76,0.16)] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.28)]">
            <DollarSign className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-serif text-base font-medium text-[#fbf7ef]">
                Runway & Default-Alive Unit Economics
              </h3>
              {isDefaultAssumptions && (
                <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase tracking-[0.08em] bg-amber-500/12 text-amber-300 border border-amber-500/30">
                  Illustrative Defaults
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#928a79]">
              {isDefaultAssumptions
                ? "Showing sample baseline assumptions until you edit values or record actuals."
                : "Live financial discipline model persisted to your startup workspace."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-[2px] text-[11px] font-mono font-bold border ${badgeTone}`}
          >
            {diagnosis.status}
          </span>
          <Link
            href="/finance"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] text-[11px] font-mono font-medium text-[#e8c97a] border border-[rgba(201,168,76,0.28)] bg-[#0d0d0b] hover:border-[rgba(232,201,122,0.55)] hover:bg-[#1a1a15] transition-colors duration-200 smooth-spring"
          >
            <span>Open Finance Ledger</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-[#928a79]">Cash on Hand ($)</span>
          <input
            type="number"
            min={0}
            value={financials.cashOnHand}
            onChange={(e) => updateField("cashOnHand", e.target.value)}
            className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] text-xs font-mono text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-[#928a79]">Monthly Burn ($)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyBurn}
            onChange={(e) => updateField("monthlyBurn", e.target.value)}
            className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] text-xs font-mono text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-[#928a79]">Monthly Revenue ($)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyRevenue}
            onChange={(e) => updateField("monthlyRevenue", e.target.value)}
            className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] text-xs font-mono text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-[#928a79]">MoM Growth (%)</span>
          <input
            type="number"
            min={0}
            value={financials.monthlyGrowthPercent}
            onChange={(e) => updateField("monthlyGrowthPercent", e.target.value)}
            className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] text-xs font-mono text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-[#928a79] block">
              Net Monthly Burn
            </span>
            <span className="text-sm font-bold text-[#fbf7ef] font-mono">
              {diagnosis.netMonthlyBurn <= 0
                ? `+$${Math.abs(diagnosis.netMonthlyBurn).toLocaleString()} Profit`
                : `$${diagnosis.netMonthlyBurn.toLocaleString()}/mo`}
            </span>
          </div>
          <Flame className="w-4 h-4 text-amber-400" />
        </div>

        <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-[#928a79] block">
              Estimated Runway
            </span>
            <span className="text-sm font-bold text-[#fbf7ef] font-mono">
              {diagnosis.runwayMonths === null
                ? "Infinite (Cash+)"
                : `${diagnosis.runwayMonths} months`}
            </span>
          </div>
          <ShieldCheck className="w-4 h-4 text-[#e8c97a]" />
        </div>

        <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-[#928a79] block">
              Breakeven Horizon
            </span>
            <span className="text-sm font-bold text-[#fbf7ef] font-mono">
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
