"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Rocket, Megaphone, Briefcase } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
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

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setCampaigns(data.campaigns || []);
      setLaunchItems(data.launchItems || []);
      setInvestors(data.investors || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !campName.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "campaign", name: campName, channel: campChannel }),
    });
    setCampName("");
    await load();
  };

  const addLaunchItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !launchTitle.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "launch", title: launchTitle }),
    });
    setLaunchTitle("");
    await load();
  };

  const toggleLaunch = async (id: string, current: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "launch",
        id,
        status: current === "done" ? "todo" : "done",
      }),
    });
    await load();
  };

  const addInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !invName.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/growth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "investor", name: invName, firm: invFirm }),
    });
    setInvName("");
    setInvFirm("");
    await load();
  };

  return (
    <WorkspacePlatformShell
      title="Growth, Launch & Fundraising"
      subtitle="Manage marketing campaigns, launch readiness checklist, and investor pipeline."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-xs"
              >
                <div className="font-semibold text-[#fbf7ef]">{c.name}</div>
                <div className="text-[#928a79]">
                  {c.channel} · {c.status}
                </div>
              </div>
            ))}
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
              Add
            </Button>
          </form>
          <div className="space-y-2">
            {launchItems.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => toggleLaunch(l.id, l.status)}
                className="w-full text-left p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-xs flex items-center justify-between"
              >
                <span className={l.status === "done" ? "line-through text-[#928a79]" : "text-[#fbf7ef]"}>
                  {l.title}
                </span>
                <span className="text-[10px] font-mono uppercase text-[#e8c97a]">{l.status}</span>
              </button>
            ))}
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
              <Button type="submit" size="sm" variant="secondary">
                Add
              </Button>
            </div>
          </form>
          <div className="space-y-2">
            {investors.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-xs"
              >
                <div className="font-semibold text-[#fbf7ef]">{inv.name}</div>
                <div className="text-[#928a79]">
                  {inv.firm || "Angel"} · {inv.status}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </WorkspacePlatformShell>
  );
}
