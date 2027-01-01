"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Boxes, AlertCircle } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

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
  const { activeWorkspaceId } = useStartup();
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [title, setTitle] = useState("");
  const [framework, setFramework] = useState("RICE");
  const [reach, setReach] = useState("100");
  const [impact, setImpact] = useState("3");
  const [confidence, setConfidence] = useState("0.8");
  const [effort, setEffort] = useState("2");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load product backlog.");
        setLoadFailed(true);
        return;
      }
      const data = await res.json();
      setFeatures(data.features || []);
      setError(null);
    } catch {
      setError("Network error loading product backlog.");
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !title.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          priorityFramework: framework,
          reach: Math.max(0, Number(reach) || 0),
          impact: Math.max(1, Number(impact) || 1),
          confidence: Number(confidence),
          effort: Math.max(0.5, Number(effort) || 1),
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add product feature.");
        return;
      }
      setTitle("");
      await load();
    } catch {
      setError("Network error adding product feature.");
    }
  };

  const updateStatus = async (id: string, status: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/product`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to update feature status.");
        return;
      }
      await load();
    } catch {
      setError("Network error updating feature status.");
    }
  };

  const remove = async (id: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/product?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to delete feature.");
        return;
      }
      await load();
    } catch {
      setError("Network error deleting feature.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="Product Studio & Feature Prioritization"
      subtitle="Score MVP features using RICE, ICE, or MoSCoW, manage feature lifecycle, and prevent scope creep."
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
          {loadFailed && (
            <button
              type="button"
              onClick={() => void load()}
              className="shrink-0 px-2.5 py-1 rounded-[2px] border border-[rgba(201,168,76,0.38)] bg-[#0d0d0b] text-[11px] font-mono text-[#e8c97a] hover:border-[#e8c97a] transition-colors duration-200 smooth-spring"
            >
              Retry
            </button>
          )}
        </div>
      )}
      <GlassCard className="p-5">
        <form onSubmit={handleAdd} className="grid grid-cols-2 md:grid-cols-8 gap-3 items-end">
          <div className="col-span-2">
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">
              Feature Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., One-click Stripe checkout"
              className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">Framework</label>
            <select
              value={framework}
              onChange={(e) => setFramework(e.target.value)}
              className="w-full px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            >
              <option value="RICE">RICE</option>
              <option value="ICE">ICE</option>
              <option value="MOSCOW">MoSCoW</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">Reach</label>
            <input
              type="number"
              min="0"
              value={reach}
              onChange={(e) => setReach(e.target.value)}
              className="w-full px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">Impact (1-10)</label>
            <input
              type="number"
              min="1"
              max="10"
              step="0.5"
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
              className="w-full px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <div>
            <label htmlFor="prod-confidence" className="block text-[11px] font-mono text-[#928a79] mb-1">
              Conf (0.1-1)
            </label>
            <input
              id="prod-confidence"
              type="number"
              min="0.1"
              max="1"
              step="0.1"
              value={confidence}
              onChange={(e) => setConfidence(e.target.value)}
              className="w-full px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <div>
            <label htmlFor="prod-effort" className="block text-[11px] font-mono text-[#928a79] mb-1">Effort (wks)</label>
            <input
              id="prod-effort"
              type="number"
              min="0.5"
              step="0.5"
              value={effort}
              onChange={(e) => setEffort(e.target.value)}
              className="w-full px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          <Button type="submit" size="sm">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Feature
          </Button>
        </form>
      </GlassCard>

      {loading && features.length === 0 ? (
        <SkeletonGrid count={3} label="Loading product backlog..." />
      ) : (
        <GlassCard className="divide-y divide-[rgba(201,168,76,0.14)]">
          {features.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#928a79] animate-card-enter motion-reduce:animate-none">
              <Boxes className="w-8 h-8 mx-auto mb-2 text-[#c9a84c]/50" />
              No product features scored yet.
            </div>
          ) : (
            features.map((f) => (
              <div
                key={f.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 animate-card-enter motion-reduce:animate-none"
              >
              <div>
                <div className="text-sm font-semibold text-[#fbf7ef]">{f.title}</div>
                <div className="text-xs text-[#928a79]">
                  {f.priorityFramework} Score:{" "}
                  <span className="text-[#e8c97a] font-bold font-mono">{f.score}</span> (R:
                  {f.reach} I:{f.impact} C:{f.confidence} E:{f.effort})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={f.status}
                  onChange={(e) => updateStatus(f.id, e.target.value)}
                  className="px-2.5 py-1 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                >
                  <option value="IDEA">IDEA</option>
                  <option value="PLANNED">PLANNED</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="REVIEW">REVIEW</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="DEFERRED">DEFERRED</option>
                </select>
                <button
                  type="button"
                  onClick={() => remove(f.id)}
                  aria-label={`Remove feature ${f.title}`}
                  className="text-[#928a79] hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
        </GlassCard>
      )}
    </WorkspacePlatformShell>
  );
}
