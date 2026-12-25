"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, Plus, AlertCircle, RotateCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

interface ActionItem {
  id: string;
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Unable to load approval queue.");
        return;
      }
      const data = await res.json();
      setActions(data.actions || []);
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

  const review = async (id: string, decision: "APPROVED" | "REJECTED") => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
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
      subtitle="External messages, emails, publishing, and milestone shifts require explicit founder authorization."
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
        <form onSubmit={queueTestAction} className="flex flex-wrap gap-2 items-center">
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          >
            <option value="send_email">Send Email</option>
            <option value="discord_message">Discord Message</option>
            <option value="telegram_message">Telegram Message</option>
            <option value="adaptive_reschedule">Milestone Schedule Change</option>
          </select>
          <input
            type="text"
            required
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Target (e.g., investor@fund.vc)"
            className="w-52 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          />
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Message / Reason..."
            className="flex-1 min-w-[200px] px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          />
          <Button type="submit" size="sm">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Queue Action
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
              <GlassCard key={a.id} className="p-5 space-y-2 hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#fbf7ef]">
                    [{a.requestedByAgent}] {a.actionType} → {a.target}
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)]">
                    {a.status}
                  </span>
                </div>
                <p className="text-xs text-[#d4cfc4]">{a.reason}</p>
                {a.reviewNote && <p className="text-[11px] text-amber-300">{a.reviewNote}</p>}
                {a.status === "PENDING" && (
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => review(a.id, "APPROVED")}
                      className="px-3 py-1.5 rounded-[2px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1 hover:bg-emerald-500/25 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Execute
                    </button>
                    <button
                      type="button"
                      onClick={() => review(a.id, "REJECTED")}
                      className="px-3 py-1.5 rounded-[2px] bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 hover:bg-rose-500/25 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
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
