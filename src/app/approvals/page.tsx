"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, Plus } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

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
  const { activeWorkspaceId } = useAuth();
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [actionType, setActionType] = useState("send_email");
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setActions(data.actions || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const queueTestAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !target.trim() || !reason.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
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
    setTarget("");
    setReason("");
    await load();
  };

  const review = async (id: string, decision: "APPROVED" | "REJECTED") => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/approvals`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, decision }),
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Human-in-the-Loop Approval Queue"
      subtitle="External messages, emails, publishing, and plan changes require explicit founder authorization."
    >
      <form
        onSubmit={queueTestAction}
        className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 flex flex-wrap gap-2 items-center"
      >
        <select
          value={actionType}
          onChange={(e) => setActionType(e.target.value)}
          className="px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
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
          className="w-52 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        />
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Message / Reason..."
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        />
        <button
          type="submit"
          className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Queue Action
        </button>
      </form>

      <div className="space-y-3">
        {actions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-navy-900/60 border border-slate-800 text-center text-sm text-slate-400">
            <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No pending or historical approvals.
          </div>
        ) : (
          actions.map((a) => (
            <div key={a.id} className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-white">
                  [{a.requestedByAgent}] {a.actionType} → {a.target}
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-violet/20 text-brand-violet">
                  {a.status}
                </span>
              </div>
              <p className="text-xs text-slate-300">{a.reason}</p>
              {a.reviewNote && <p className="text-[11px] text-amber-300">{a.reviewNote}</p>}
              {a.status === "PENDING" && (
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => review(a.id, "APPROVED")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve & Execute
                  </button>
                  <button
                    onClick={() => review(a.id, "REJECTED")}
                    className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </WorkspaceShell>
  );
}
