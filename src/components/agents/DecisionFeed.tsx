"use client";

import React, { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useStartup } from "@/context/StartupContext";
import {
  Activity,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  Clock,
} from "lucide-react";

export const DecisionFeed: React.FC = () => {
  const {
    project,
    executionLogs,
    artifacts,
    pendingApprovals,
    approvalGateEnabled,
    toggleApprovalGate,
    resolveApproval,
  } = useStartup();

  const [showResolved, setShowResolved] = useState(false);

  const openApprovals = pendingApprovals.filter((a) => a.status === "pending");
  const visibleApprovals = showResolved ? pendingApprovals : openApprovals;

  const realEvents = [
    ...executionLogs.map((log) => ({
      id: log.id,
      type: "routine",
      agentName: log.agentName,
      agentAvatar: log.agentAvatar,
      text: `${log.headline} — ${log.summary}`,
      timestamp: log.executedAt,
    })),
    ...artifacts.slice(0, 6).map((art) => ({
      id: art.id,
      type: "artifact",
      agentName: art.authorAgentName,
      agentAvatar: art.authorAvatar,
      text: `Artifact saved: "${art.title}" (${art.wordCount} words)`,
      timestamp: art.createdAt,
    })),
  ].slice(0, 12);

  return (
    <GlassCard className="p-5 bg-navy-900/70 border-slate-800 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-brand-cyan/15 text-brand-cyan">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Approval Queue & Execution Telemetry</span>
              {openApprovals.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {openApprovals.length} Pending
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400">
              Human-in-the-loop gate & verified agent activity for {project.name}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleApprovalGate}
          className={`px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase border transition-all flex items-center gap-1.5 self-start sm:self-center ${
            approvalGateEnabled
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
              : "bg-amber-500/10 text-amber-300 border-amber-500/30"
          }`}
        >
          {approvalGateEnabled ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Approval Gate: ON</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Auto-Apply: ON</span>
            </>
          )}
        </button>
      </div>

      {/* Pending Approvals Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Agent Proposed Actions
          </span>
          {pendingApprovals.length > openApprovals.length && (
            <button
              type="button"
              onClick={() => setShowResolved((v) => !v)}
              className="text-[10px] text-brand-cyan hover:underline"
            >
              {showResolved ? "Hide resolved" : `Show all (${pendingApprovals.length})`}
            </button>
          )}
        </div>

        {visibleApprovals.length === 0 ? (
          <div className="p-3 rounded-xl bg-navy-950/70 border border-slate-800/80 text-xs text-slate-400">
            No pending agent proposals. Run a standing routine or skill to queue tasks/scope cuts for review.
          </div>
        ) : (
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {visibleApprovals.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-navy-950/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span>{item.agentAvatar}</span>
                    <span className="font-semibold text-white">{item.agentName}</span>
                    <span>•</span>
                    <span className="uppercase px-1.5 py-0.5 rounded bg-brand-violet/15 text-brand-violet border border-brand-violet/30">
                      {item.kind.replace("_", " ")}
                    </span>
                    <span>•</span>
                    <span>M{item.milestoneMonth}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-100">{item.title}</p>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{item.detail}</p>
                </div>

                {item.status === "pending" ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => resolveApproval(item.id, "approved")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveApproval(item.id, "rejected")}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : (
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-1 rounded border shrink-0 ${
                      item.status === "approved"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                  >
                    {item.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified Execution Event Stream */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
          Verified Execution Log
        </span>
        <div className="space-y-2 max-h-56 overflow-y-auto font-mono text-xs pr-1">
          {realEvents.map((ev) => (
            <div
              key={ev.id}
              className="p-2.5 rounded-lg bg-navy-950/80 border border-slate-800/80 flex items-start gap-3"
            >
              <span className="text-base select-none shrink-0 mt-0.5">{ev.agentAvatar}</span>
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-white">{ev.agentName}</span>
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {ev.timestamp}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-2">{ev.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </GlassCard>
  );
};
