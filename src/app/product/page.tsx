"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Boxes } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface FeatureItem {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priorityFramework: string;
  reach: number;
  impact: number;
  confidence: number;
  effort: number;
  score: number;
  moscowTier?: string | null;
}

export default function ProductStudioPage() {
  const { activeWorkspaceId } = useAuth();
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [title, setTitle] = useState("");
  const [framework, setFramework] = useState("RICE");
  const [reach, setReach] = useState("100");
  const [impact, setImpact] = useState("3");
  const [confidence, setConfidence] = useState("0.8");
  const [effort, setEffort] = useState("2");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setFeatures(data.features || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !title.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        priorityFramework: framework,
        reach: Number(reach),
        impact: Number(impact),
        confidence: Number(confidence),
        effort: Number(effort),
      }),
    });
    setTitle("");
    await load();
  };

  const updateStatus = async (id: string, status: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load();
  };

  const remove = async (id: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/product?id=${id}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Product Studio & Feature Prioritization"
      subtitle="Score MVP features using RICE or ICE, manage feature lifecycle, and prevent scope creep."
    >
      <form
        onSubmit={handleAdd}
        className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 grid grid-cols-2 md:grid-cols-7 gap-3 items-end"
      >
        <div className="col-span-2">
          <label className="block text-[11px] text-slate-400 mb-1">Feature Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., One-click Stripe checkout"
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Framework</label>
          <select
            value={framework}
            onChange={(e) => setFramework(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="RICE">RICE</option>
            <option value="ICE">ICE</option>
            <option value="MOSCOW">MoSCoW</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Reach</label>
          <input
            type="number"
            value={reach}
            onChange={(e) => setReach(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Impact (1-10)</label>
          <input
            type="number"
            step="0.5"
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Effort (wks)</label>
          <input
            type="number"
            step="0.5"
            value={effort}
            onChange={(e) => setEffort(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Feature
        </button>
      </form>

      <div className="rounded-2xl bg-navy-900/80 border border-slate-800 divide-y divide-slate-800">
        {features.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            <Boxes className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No product features scored yet.
          </div>
        ) : (
          features.map((f) => (
            <div key={f.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">{f.title}</div>
                <div className="text-xs text-slate-400">
                  {f.priorityFramework} Score:{" "}
                  <span className="text-brand-cyan font-bold">{f.score}</span> (R:{f.reach} I:
                  {f.impact} C:{f.confidence} E:{f.effort})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={f.status}
                  onChange={(e) => updateStatus(f.id, e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-navy-950 border border-slate-800 text-xs text-white"
                >
                  <option value="IDEA">IDEA</option>
                  <option value="PLANNED">PLANNED</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="REVIEW">REVIEW</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="DEFERRED">DEFERRED</option>
                </select>
                <button onClick={() => remove(f.id)} className="text-slate-500 hover:text-red-400">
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
