"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Rocket, Megaphone, Briefcase } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

export default function GrowthAndLaunchPage() {
  const { activeWorkspaceId } = useAuth();
  const [campaigns, setCampaigns] = useState<Array<{ id: string; name: string; channel: string; status: string }>>([]);
  const [launchItems, setLaunchItems] = useState<Array<{ id: string; title: string; phase: string; status: string }>>([]);
  const [investors, setInvestors] = useState<Array<{ id: string; name: string; firm?: string | null; status: string }>>([]);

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
    load();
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
    <WorkspaceShell
      title="Growth, Launch & Fundraising"
      subtitle="Manage marketing campaigns, launch readiness checklist, and investor pipeline."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Marketing Campaigns */}
        <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Megaphone className="w-4 h-4 text-brand-cyan" />
            Marketing Campaigns
          </div>
          <form onSubmit={addCampaign} className="space-y-2">
            <input
              type="text"
              required
              value={campName}
              onChange={(e) => setCampName(e.target.value)}
              placeholder="Campaign name..."
              className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={campChannel}
                onChange={(e) => setCampChannel(e.target.value)}
                placeholder="Channel"
                className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>
          <div className="space-y-2">
            {campaigns.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 text-xs">
                <div className="font-semibold text-white">{c.name}</div>
                <div className="text-slate-400">
                  {c.channel} • {c.status}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Launch Readiness */}
        <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Rocket className="w-4 h-4 text-brand-violet" />
            Launch Readiness Checklist
          </div>
          <form onSubmit={addLaunchItem} className="flex gap-2">
            <input
              type="text"
              required
              value={launchTitle}
              onChange={(e) => setLaunchTitle(e.target.value)}
              placeholder="Checklist item..."
              className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-brand-violet text-white text-xs font-bold"
            >
              Add
            </button>
          </form>
          <div className="space-y-2">
            {launchItems.map((l) => (
              <button
                key={l.id}
                onClick={() => toggleLaunch(l.id, l.status)}
                className="w-full text-left p-3 rounded-xl bg-navy-950 border border-slate-800 text-xs flex items-center justify-between"
              >
                <span className={l.status === "done" ? "line-through text-slate-500" : "text-white"}>
                  {l.title}
                </span>
                <span className="text-[10px] uppercase text-brand-cyan">{l.status}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Fundraising */}
        <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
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
              className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={invFirm}
                onChange={(e) => setInvFirm(e.target.value)}
                placeholder="Firm"
                className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-emerald-500 text-navy-950 text-xs font-bold"
              >
                Add
              </button>
            </div>
          </form>
          <div className="space-y-2">
            {investors.map((inv) => (
              <div key={inv.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 text-xs">
                <div className="font-semibold text-white">{inv.name}</div>
                <div className="text-slate-400">
                  {inv.firm || "Angel"} • {inv.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
