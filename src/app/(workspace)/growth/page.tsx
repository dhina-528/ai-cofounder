"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Rocket, Megaphone, Briefcase, AlertCircle, RotateCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

export default function GrowthAndLaunchPage() {
  const { activeWorkspaceId } = useStartup();
  const [campaigns, setCampaigns] = useState<
    Array<{ id: string; name: string; channel: string; status: string }>
  >([]);
  const [launchItems, setLaunchItems] = useState<
    Array<{ id: string; title: string; phase: string; status: string }>
  >([]);
  const [investors, setInvestors] = useState<
    Array<{ id: string; name: string; firm?: string | null; status: string }>
  >([]);

  const [campName, setCampName] = useState("");
  const [campChannel, setCampChannel] = useState("LinkedIn");
  const [launchTitle, setLaunchTitle] = useState("");
  const [invName, setInvName] = useState("");
  const [invFirm, setInvFirm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load growth pipeline.");
        return;
      }
      const data = await res.json();
      setCampaigns(data.campaigns || []);
      setLaunchItems(data.launchItems || []);
      setInvestors(data.investors || []);
    } catch {
      setError("Network error loading growth pipeline.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !campName.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "campaign", name: campName, channel: campChannel }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add campaign.");
        return;
      }
      setCampName("");
      await load();
    } catch {
      setError("Network error adding campaign.");
    }
  };

  const addLaunchItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !launchTitle.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "launch", title: launchTitle }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add launch checklist item.");
        return;
      }
      setLaunchTitle("");
      await load();
    } catch {
      setError("Network error adding launch checklist item.");
    }
  };

  const toggleLaunch = async (id: string, current: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "launch",
          id,
          status: current === "done" ? "todo" : "done",
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to update launch checklist item.");
        return;
      }
      await load();
    } catch {
      setError("Network error updating launch checklist item.");
    }
  };

  const addInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !invName.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "investor", name: invName, firm: invFirm }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add investor.");
        return;
      }
      setInvName("");
      setInvFirm("");
      await load();
    } catch {
      setError("Network error adding investor.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="Growth, Launch & Fundraising"
      subtitle="Manage marketing campaigns, launch readiness checklist, and investor pipeline."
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
            onClick={() => {
              setLoading(true);
              void load();
            }}
            leftIcon={<RotateCw className="w-3 h-3" />}
          >
            Retry
          </Button>
        </div>
      )}
      {loading ? (
        <SkeletonGrid count={3} label="Loading growth pipeline..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-card-enter motion-reduce:animate-none">
          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#fbf7ef]">
              <Megaphone className="w-4 h-4 text-[#e8c97a]" />
              Marketing Campaigns
            </div>
            <form onSubmit={addCampaign} className="space-y-2">
              <input
                type="text"
                required
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="Campaign name..."
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={campChannel}
                  onChange={(e) => setCampChannel(e.target.value)}
                  placeholder="Channel"
                  className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
                <Button type="submit" size="sm">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add
                </Button>
              </div>
            </form>
            <div className="space-y-2">
              {campaigns.length === 0 ? (
                <p className="text-xs text-[#928a79] p-3 rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)] text-center">
                  No marketing campaigns added yet.
                </p>
              ) : (
                campaigns.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring text-xs"
                  >
                    <div className="font-semibold text-[#fbf7ef]">{c.name}</div>
                    <div className="text-[#928a79]">
                      {c.channel} · {c.status}
                    </div>
                  </div>
                ))
              )}
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#fbf7ef]">
              <Rocket className="w-4 h-4 text-[#c9a84c]" />
              Launch Readiness Checklist
            </div>
            <form onSubmit={addLaunchItem} className="flex gap-2">
              <input
                type="text"
                required
                value={launchTitle}
                onChange={(e) => setLaunchTitle(e.target.value)}
                placeholder="Checklist item..."
                className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
              <Button type="submit" size="sm" variant="outline">
                <Plus className="w-3.5 h-3.5" />
                Add
              </Button>
            </form>
            <div className="space-y-2">
              {launchItems.length === 0 ? (
                <p className="text-xs text-[#928a79] p-3 rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)] text-center">
                  No launch checklist items yet.
                </p>
              ) : (
                launchItems.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => void toggleLaunch(l.id, l.status)}
                    className="w-full text-left p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring text-xs flex items-center justify-between"
                  >
                    <span className={l.status === "done" ? "line-through text-[#928a79]" : "text-[#fbf7ef]"}>
                      {l.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[#e8c97a]">{l.status}</span>
                  </button>
                ))
              )}
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#fbf7ef]">
              <Briefcase className="w-4 h-4 text-emerald-400" />
              Investor Pipeline
            </div>
            <form onSubmit={addInvestor} className="space-y-2">
              <input
                type="text"
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="Investor name..."
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={invFirm}
                  onChange={(e) => setInvFirm(e.target.value)}
                  placeholder="Firm"
                  className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
                <Button type="submit" size="sm" variant="outline">
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </Button>
              </div>
            </form>
            <div className="space-y-2">
              {investors.length === 0 ? (
                <p className="text-xs text-[#928a79] p-3 rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)] text-center">
                  No investors tracked yet.
                </p>
              ) : (
                investors.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring text-xs"
                  >
                    <div className="font-semibold text-[#fbf7ef]">{inv.name}</div>
                    <div className="text-[#928a79]">
                      {inv.firm || "Angel"} · {inv.status}
                    </div>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
