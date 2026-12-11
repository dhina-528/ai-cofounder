"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Scale, CheckCircle2, XCircle } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface DecisionItem {
  id: string;
  title: string;
  description: string;
  recommendation?: string | null;
  status: string;
  createdAt: string;
}

export default function DecisionsPage() {
  const { activeWorkspaceId } = useAuth();
  const [decisions, setDecisions] = useState<DecisionItem[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [recommendation, setRecommendation] = useState("");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setDecisions(data.decisions || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !title.trim() || !description.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, recommendation }),
    });
    setTitle("");
    setDescription("");
    setRecommendation("");
    await load();
  };

  const updateStatus = async (id: string, status: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Decision Intelligence Center"
      subtitle="Persistent record of strategic decisions, options, evidence, and outcomes."
    >
      <form
        onSubmit={handleCreate}
        className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 space-y-3"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Decision title (e.g., Launch at $49/mo vs $99/mo)"
          className="w-full px-3.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        />
        <textarea
          rows={2}
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Context, trade-offs, and evidence..."
          className="w-full px-3.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={recommendation}
            onChange={(e) => setRecommendation(e.target.value)}
            placeholder="Recommended option..."
            className="flex-1 px-3.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Decision
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {decisions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-navy-900/60 border border-slate-800 text-center text-sm text-slate-400">
            <Scale className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No decisions recorded yet.
          </div>
        ) : (
          decisions.map((d) => (
            <div key={d.id} className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">{d.title}</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-cyan/15 text-brand-cyan">
                  {d.status}
                </span>
              </div>
              <p className="text-xs text-slate-300">{d.description}</p>
              {d.recommendation && (
                <p className="text-xs text-brand-cyan">Recommendation: {d.recommendation}</p>
              )}
              {d.status === "PROPOSED" && (
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => updateStatus(d.id, "APPROVED")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    onClick={() => updateStatus(d.id, "REJECTED")}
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
