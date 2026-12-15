"use client";

import React, { useMemo, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from "lucide-react";

interface FeedEvent {
  id: string;
  kind: "execution" | "hitl_resolved" | "milestone" | "blocker";
  agentName: string;
  agentAvatar: string;
  headline: string;
  detail: string;
  timestamp: string;
  badge?: string;
  badgeTone?: "emerald" | "amber" | "rose" | "cyan";
}

const BADGE_STYLES: Record<NonNullable<FeedEvent["badgeTone"]>, string> = {
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  rose: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  cyan: "bg-brand-cyan/15 text-brand-cyan border-brand-cyan/30",
};

export const DecisionFeed: React.FC = () => {
  const {
    project,
    milestones = [],
    agents = [],
    executionLogs = [],
    pendingActions = [],
    resolvePendingAction,
  } = useStartup();

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingQueue = useMemo(
    () => pendingActions.filter((action) => action.status === "pending"),
    [pendingActions]
  );

  const handleDecision = async (
    actionId: string,
    decision: "approve" | "reject"
  ) => {
    try {
      setActionError(null);
      setResolvingId(actionId);
      await resolvePendingAction(actionId, decision);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : `Failed to ${decision} pending action.`
      );
    } finally {
      setResolvingId(null);
    }
  };

  const events = useMemo<FeedEvent[]>(() => {
    const logEvents: FeedEvent[] = executionLogs.map((log) => ({
      id: `log-${log.id}`,
      kind: "execution",
      agentName: log.agentName,
      agentAvatar: log.agentAvatar,
      headline: log.headline,
      detail: log.summary,
      timestamp: log.executedAt,
      badge:
        log.deliverablesCreated.length > 0
          ? `${log.deliverablesCreated.length} deliverable${
              log.deliverablesCreated.length === 1 ? "" : "s"
            }`
          : undefined,
      badgeTone: "cyan",
    }));

    const resolvedHitlEvents: FeedEvent[] = pendingActions
      .filter((action) => action.status !== "pending")
      .map((action) => {
        const agent = agents.find((a) => a.id === action.agentId);
        return {
          id: `hitl-${action.id}`,
          kind: "hitl_resolved",
          agentName: agent?.displayName || action.agentId,
          agentAvatar: agent?.avatar || "🛡️",
          headline: action.title,
          detail: action.description,
          timestamp: action.resolvedAt || action.requestedAt,
          badge: action.status === "approved" ? "Approved" : "Rejected",
          badgeTone: action.status === "approved" ? "emerald" : "rose",
        };
      });

    const milestoneEvents: FeedEvent[] = milestones.map((m) => ({
      id: `milestone-${m.id}`,
      kind: "milestone",
      agentName: `Month ${m.month} Roadmap`,
      agentAvatar: m.status === "delayed" ? "⏳" : m.status === "completed" ? "✅" : "🎯",
      headline: `${m.title} (${m.progressPercent}%)`,
      detail: m.description,
      timestamp: m.targetDate || m.monthName,
      badge: m.status.replace("_", " "),
      badgeTone:
        m.status === "completed"
          ? "emerald"
          : m.status === "delayed"
          ? "rose"
          : "amber",
    }));

    const blockerEvents: FeedEvent[] = (project?.blockers || []).map((b) => ({
      id: `blocker-${b.id}`,
      kind: "blocker",
      agentName: "Workspace Blocker",
      agentAvatar: b.resolved ? "✓" : "⚠️",
      headline: b.title,
      detail: b.suggestedAction || "Review mitigation plan.",
      timestamp: b.resolved ? "Resolved" : `${b.severity} severity`,
      badge: b.resolved ? "Resolved" : b.severity,
      badgeTone: b.resolved
        ? "emerald"
        : b.severity === "high"
        ? "rose"
        : "amber",
    }));

    return [
      ...logEvents,
      ...resolvedHitlEvents,
      ...blockerEvents,
      ...milestoneEvents,
    ];
  }, [executionLogs, pendingActions, agents, milestones, project?.blockers]);

  return (
    <GlassCard className="p-5 bg-navy-900/70 border-slate-800 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-brand-cyan/15 text-brand-cyan">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Decision Feed & HITL Approval Queue</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Real execution logs, pending channel dispatches, and workspace activity for{" "}
              {project?.name || "your startup"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-mono">
          <span
            className={`px-2.5 py-1 rounded-md font-semibold uppercase border ${
              pendingQueue.length > 0
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-slate-800 text-slate-300 border-slate-700"
            }`}
          >
            {pendingQueue.length} Pending HITL
          </span>
          <span className="px-2.5 py-1 rounded-md font-semibold uppercase border bg-brand-cyan/10 text-brand-cyan border-brand-cyan/30">
            {executionLogs.length} Logged Runs
          </span>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Pending Human-in-the-Loop Approvals */}
      {pendingQueue.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Pending Human-in-the-Loop Approvals ({pendingQueue.length})</span>
          </div>

          <div className="space-y-2">
            {pendingQueue.map((action) => {
              const agent = agents.find((a) => a.id === action.agentId);
              const isBusy = resolvingId === action.id;

              return (
                <div
                  key={action.id}
                  className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-lg select-none shrink-0 mt-0.5">
                      {agent?.avatar || "🛡️"}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          {action.title}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-navy-950 text-amber-300 border border-amber-500/30">
                          {action.actionType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {action.description}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span>{agent?.displayName || action.agentId}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {action.requestedAt}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      onClick={() => handleDecision(action.id, "approve")}
                      leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    >
                      {isBusy ? "Saving..." : "Approve"}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={isBusy}
                      onClick={() => handleDecision(action.id, "reject")}
                      leftIcon={<XCircle className="w-3.5 h-3.5" />}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Real Execution & Workspace Activity Stream */}
      <div className="space-y-2 max-h-72 overflow-y-auto text-xs pr-1">
        {events.length === 0 ? (
          <div className="p-4 rounded-xl bg-navy-950/70 border border-slate-800 text-center text-slate-400">
            No persisted agent executions yet. Run a standing routine or skill to populate telemetry.
          </div>
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="p-2.5 rounded-lg bg-navy-950/80 border border-slate-800/80 hover:border-slate-700 transition-colors flex items-start gap-3"
            >
              <span className="text-base select-none shrink-0 mt-0.5">
                {ev.agentAvatar}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold text-brand-cyan truncate">
                      {ev.agentName}
                    </span>
                    {ev.badge && ev.badgeTone && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border capitalize ${
                          BADGE_STYLES[ev.badgeTone]
                        }`}
                      >
                        {ev.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0">
                    {ev.timestamp}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white mt-0.5">
                  {ev.headline}
                </p>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  {ev.detail}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </GlassCard>
  );
};
