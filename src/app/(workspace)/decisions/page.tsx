"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Scale, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";

interface DecisionItem {
  id: string;
  title: string;
  description: string;
  recommendation?: string | null;
  status: string;
  createdAt: string;
}

export default function DecisionsPage() {
  const { activeWorkspaceId } = useStartup();
  const [decisions, setDecisions] = useState<DecisionItem[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load decisions.");
        return;
      }
      const data = await res.json();
      setDecisions(data.decisions || []);
    } catch {
      setError("Network error loading decisions.");
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !title.trim() || !description.trim()) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, recommendation }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Failed to log decision.");
      return;
    }
    setTitle("");
    setDescription("");
    setRecommendation("");
    await load();
  };

  const updateStatus = async (id: string, status: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/decisions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Failed to update decision.");
      return;
    }
    await load();
  };

  return (
    <WorkspacePlatformShell
      title="Decision Intelligence Center"
      subtitle="Persistent record of strategic decisions, options, evidence, and post-decision outcomes."
    >
      {error && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <GlassCard className="p-5">
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Decision title (e.g., Launch at $49/mo vs $99/mo)"
            className="w-full px-3.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          />
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Context, trade-offs, and evidence..."
            className="w-full px-3.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              placeholder="Recommended option..."
              className="flex-1 px-3.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
            <Button type="submit" size="sm">
              <Plus className="w-3.5 h-3.5 mr-1" />
              Log Decision
            </Button>
          </div>
        </form>
      </GlassCard>

      <div className="space-y-3">
        {decisions.length === 0 ? (
          <GlassCard className="p-8 text-center text-sm text-[#928a79]">
            <Scale className="w-8 h-8 mx-auto mb-2 text-[#c9a84c]/50" />
            No decisions recorded yet.
          </GlassCard>
        ) : (
          decisions.map((d) => (
            <GlassCard key={d.id} className="p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#fbf7ef]">{d.title}</h3>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)]">
                  {d.status}
                </span>
              </div>
              <p className="text-xs text-[#d4cfc4]">{d.description}</p>
              {d.recommendation && (
                <p className="text-xs text-[#e8c97a]">Recommendation: {d.recommendation}</p>
              )}
              {d.status === "PROPOSED" && (
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => updateStatus(d.id, "APPROVED")}
                    className="px-3 py-1.5 rounded-[2px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus(d.id, "REJECTED")}
                    className="px-3 py-1.5 rounded-[2px] bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1"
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
    </WorkspacePlatformShell>
  );
}
