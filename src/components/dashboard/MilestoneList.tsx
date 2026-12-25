"use client";

import React from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Milestone } from "@/types/milestone";
import { getStatusBadgeColor } from "@/lib/utils";
import { CheckCircle2, Calendar, CheckSquare, Target } from "lucide-react";

interface MilestoneListProps {
  milestones: Milestone[];
}

export const MilestoneList: React.FC<MilestoneListProps> = ({ milestones }) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-serif font-medium text-[#fbf7ef]">90-Day Execution Milestones</h2>
          <p className="text-xs text-[#928a79]">
            Structured 3-month phases to systematically validate, build, and monetize.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {milestones.map((m) => {
          const isCompleted = m.status === "completed";
          const isInProgress = m.status === "in_progress";

          return (
            <GlassCard
              key={m.id}
              variant="hoverable"
              className={`p-5 flex flex-col justify-between transition-colors duration-300 smooth-spring ${
                isInProgress
                  ? "border-[rgba(201,168,76,0.45)] bg-[#141410]/90 shadow-glass-glow"
                  : "bg-[#141410]/65 border-[rgba(201,168,76,0.18)] hover:border-[rgba(201,168,76,0.34)]"
              }`}
            >
              <div className="space-y-4">
                {/* Header status */}
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#928a79]">
                    Month {m.month}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] border uppercase ${getStatusBadgeColor(
                      m.status
                    )}`}
                  >
                    {m.status.replace("_", " ")}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-serif font-medium text-[#fbf7ef] line-clamp-1">
                    {m.title}
                  </h3>
                  <p className="text-xs text-[#928a79] mt-1 line-clamp-2 leading-relaxed">
                    {m.description}
                  </p>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#d4cfc4]">
                    <span>Phase Completion</span>
                    <span className="font-mono font-semibold text-[#fbf7ef]">{m.progressPercent}%</span>
                  </div>
                  <div className="w-full bg-[#1a1a15] rounded-[2px] h-1.5 overflow-hidden border border-[rgba(201,168,76,0.12)]">
                    <div
                      className={`h-1.5 rounded-[2px] ${
                        isCompleted
                          ? "bg-emerald-400"
                          : isInProgress
                          ? "bg-gradient-to-r from-[#c9a84c] to-[#e8c97a]"
                          : "bg-[#928a79]/40"
                      }`}
                      style={{ width: `${m.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Metric Target */}
                {m.metricTarget && (
                  <div className="p-2.5 rounded-[2px] bg-[#0d0d0b]/80 border border-[rgba(201,168,76,0.18)] flex items-start gap-2 text-xs">
                    <Target className="w-3.5 h-3.5 text-[#c9a84c] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#e8c97a] block">
                        Key Metric Target
                      </span>
                      <span className="text-[#d4cfc4] text-[11px]">
                        {m.metricTarget}
                      </span>
                    </div>
                  </div>
                )}

                {/* Deliverables */}
                <div className="space-y-2 pt-2 border-t border-[rgba(201,168,76,0.14)]">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#928a79] block">
                    Core Deliverables
                  </span>
                  <ul className="space-y-1.5">
                    {m.keyDeliverables.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#d4cfc4]">
                        {isCompleted ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <CheckSquare className="w-3.5 h-3.5 text-[#928a79] shrink-0 mt-0.5" />
                        )}
                        <span className="line-clamp-1">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Target Date */}
              <div className="mt-5 pt-3 border-t border-[rgba(201,168,76,0.14)] flex items-center justify-between text-[11px] text-[#928a79]">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3 h-3 text-[#c9a84c]/70" />
                  <span>Due {m.targetDate}</span>
                </div>
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};
