"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, Plus, AlertCircle, RotateCw, Ban } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

interface ActionItem {
  id: string;
  source: "approval_request" | "pending_action";
  requestedByAgent: string;
  actionType: string;
  target: string;
  reason: string;
  expectedImpact?: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
}

export default function ApprovalsPage() {
  const { activeWorkspaceId } = useStartup();
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [actionType, setActionType] = useState("send_email");
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [approvalsRes, pendingRes] = await Promise.all([
        fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, { cache: "no-store" }),
        fetch(`/api/workspaces/${activeWorkspaceId}/pending-actions`, { cache: "no-store" }),
      ]);
      if (!approvalsRes.ok) {
        const d = await approvalsRes.json().catch(() => ({}));
        setError(d.error || "Unable to load approval queue.");
        return;
      }
      const approvalsData = await approvalsRes.json();
      const pendingData = pendingRes.ok ? await pendingRes.json().catch(() => ({})) : {};

      const mappedApprovals: ActionItem[] = (approvalsData.actions || []).map(
        (a: Omit<ActionItem, "source">) => ({ ...a, source: "approval_request" })
      );
      const mappedPending: ActionItem[] = (pendingData.pendingActions || []).map(
        (p: {
          id: string;
          agentId: string;
          actionType: string;
          title: string;
          description: string;
          status: string;
          requestedAt: string;
        }) => ({
          id: p.id,
          source: "pending_action",
          requestedByAgent: p.agentId,
          actionType: p.actionType,
          target: p.title,
          reason: p.description,
          status: p.status.toUpperCase(),
          createdAt: p.requestedAt,
        })
      );

      const combined = [...mappedApprovals, ...mappedPending].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      );
      setActions(combined);
      setError(null);
    } catch {
      setError("Network error loading approval queue.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const queueTestAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !target.trim() || !reason.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedByAgent: "PULSE",
          actionType,
          target,
          reason,
          payload: { message: reason },
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to queue action.");
        return;
      }
      setTarget("");
      setReason("");
      await load();
    } catch {
      setError("Network error queuing action. Please try again.");
    }
  };

  const review = async (
    item: ActionItem,
    decision: "APPROVED" | "REJECTED" | "CANCELLED"
  ) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res =
        item.source === "pending_action"
          ? await fetch(
              `/api/workspaces/${activeWorkspaceId}/pending-actions/${item.id}`,
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: decision === "APPROVED" ? "approve" : "reject",
                }),
              }
            )
          : await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: item.id,
                decision,
                reviewNote: reviewNotes[item.id]?.trim() || undefined,
              }),
            });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to review approval.");
        return;
      }
      await load();
    } catch {
      setError("Network error reviewing approval. Please try again.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="Human-in-the-Loop Approval Queue"
      subtitle="Unified inbox for Approval Requests and Agent Pending Actions. External messages and founder-approved milestone shifts require explicit sign-off."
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
            onClick={() => void load()}
            className="shrink-0"
          >
            <RotateCw className="w-3 h-3 mr-1" />
            Retry
          </Button>
        </div>
      )}

      <GlassCard className="p-4">
        <form onSubmit={queueTestAction} className="flex flex-wrap gap-2 items-end">
          <div>
            <label htmlFor="approval-action-type" className="block text-[10px] font-mono text-[#928a79] mb-1">
              Action Type
            </label>
            <select
              id="approval-action-type"
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            >
              <option value="send_email">Send Email</option>
              <option value="discord_message">Discord Message</option>
              <option value="telegram_message">Telegram Message</option>
              <option value="adaptive_reschedule">Milestone Schedule Change</option>
            </select>
          </div>
          <div>
            <label htmlFor="approval-target" className="block text-[10px] font-mono text-[#928a79] mb-1">
              Target
            </label>
            <input
              id="approval-target"
              type="text"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g., investor@fund.vc"
              className="w-52 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="approval-reason" className="block text-[10px] font-mono text-[#928a79] mb-1">
              Message / Reason
            </label>
            <input
              id="approval-reason"
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Draft message or reason for review..."
              className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <Button type="submit" size="sm">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Queue Request
          </Button>
        </form>
      </GlassCard>

      {loading ? (
        <SkeletonGrid count={3} label="Loading approval queue..." />
      ) : (
        <div className="space-y-3 animate-card-enter motion-reduce:animate-none">
          {actions.length === 0 ? (
            <GlassCard className="p-8 text-center text-sm text-[#928a79]">
              <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-[#c9a84c]/50" />
              No pending or historical approval requests.
            </GlassCard>
          ) : (
            actions.map((a) => (
              <GlassCard key={`${a.source}:${a.id}`} className="p-5 space-y-2 hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-bold text-[#fbf7ef]">
                    [{a.requestedByAgent}] {a.actionType} → {a.target}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-[#928a79] px-1.5 py-0.5 rounded-[2px] border border-[rgba(201,168,76,0.16)]">
                      {a.source === "pending_action" ? "Agent Routine" : "Approval Gate"}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)]">
                      {a.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#d4cfc4]">{a.reason}</p>
                {a.expectedImpact && (
                  <p className="text-[11px] text-[#928a79]">Impact: {a.expectedImpact}</p>
                )}
                {a.reviewNote && <p className="text-[11px] text-amber-300">{a.reviewNote}</p>}
                {a.status === "PENDING" && (
                  <div className="space-y-2 pt-2">
                    {a.source === "approval_request" && (
                      <div>
                        <label htmlFor={`note-${a.id}`} className="sr-only">
                          Review note
                        </label>
                        <input
                          id={`note-${a.id}`}
                          type="text"
                          value={reviewNotes[a.id] ?? ""}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                          }
                          placeholder="Optional review note..."
                          className="w-full max-w-md px-2.5 py-1.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.2)] text-xs text-[#fbf7ef]"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => review(a, "APPROVED")}
                        className="px-3 py-1.5 rounded-[2px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1 hover:bg-emerald-500/25 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve & Execute
                      </button>
                      <button
                        type="button"
                        onClick={() => review(a, "REJECTED")}
                        className="px-3 py-1.5 rounded-[2px] bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 hover:bg-rose-500/25 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      {a.source === "approval_request" && (
                        <button
                          type="button"
                          onClick={() => review(a, "CANCELLED")}
                          className="px-3 py-1.5 rounded-[2px] bg-[#1a1a15] text-[#d4cfc4] border border-[rgba(201,168,76,0.2)] text-xs font-semibold flex items-center gap-1 hover:border-[rgba(201,168,76,0.4)] transition-colors"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </GlassCard>
            ))
          )}
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
