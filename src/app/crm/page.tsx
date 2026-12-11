"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Users, MessageSquare } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface LeadItem {
  id: string;
  name: string;
  email?: string | null;
  organization?: string | null;
  stage: string;
  dealValue?: number | null;
}

interface FeedbackItem {
  id: string;
  title: string;
  content: string;
  sentiment: string;
  source: string;
  createdAt: string;
}

const STAGES = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"];

export default function CrmPage() {
  const { activeWorkspaceId } = useAuth();
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [leadName, setLeadName] = useState("");
  const [leadOrg, setLeadOrg] = useState("");
  const [fbTitle, setFbTitle] = useState("");
  const [fbContent, setFbContent] = useState("");
  const [fbSentiment, setFbSentiment] = useState("neutral");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLeads(data.leads || []);
      setFeedback(data.feedback || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const addLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !leadName.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "lead", name: leadName, organization: leadOrg }),
    });
    setLeadName("");
    setLeadOrg("");
    await load();
  };

  const updateStage = async (id: string, stage: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, stage }),
    });
    await load();
  };

  const addFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !fbTitle.trim() || !fbContent.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "feedback",
        title: fbTitle,
        content: fbContent,
        sentiment: fbSentiment,
      }),
    });
    setFbTitle("");
    setFbContent("");
    await load();
  };

  return (
    <WorkspaceShell
      title="CRM & Customer Feedback"
      subtitle="Track leads, sales pipeline stages, and real customer discovery interviews."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <form
            onSubmit={addLead}
            className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 flex flex-wrap gap-2"
          >
            <input
              type="text"
              required
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Contact / Lead name..."
              className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <input
              type="text"
              value={leadOrg}
              onChange={(e) => setLeadOrg(e.target.value)}
              placeholder="Company"
              className="w-36 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Lead
            </button>
          </form>

          <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Users className="w-4 h-4 text-brand-cyan" />
              Sales & Discovery Pipeline ({leads.length})
            </div>
            {leads.length === 0 ? (
              <p className="text-xs text-slate-400">No leads tracked yet.</p>
            ) : (
              leads.map((l) => (
                <div
                  key={l.id}
                  className="p-3 rounded-xl bg-navy-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{l.name}</div>
                    <div className="text-[11px] text-slate-400">{l.organization || "Independent"}</div>
                  </div>
                  <select
                    value={l.stage}
                    onChange={(e) => updateStage(l.id, e.target.value)}
                    className="px-2 py-1 rounded-lg bg-navy-900 border border-slate-700 text-xs text-white"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <form
            onSubmit={addFeedback}
            className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2.5"
          >
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={fbTitle}
                onChange={(e) => setFbTitle(e.target.value)}
                placeholder="Interview or feedback summary..."
                className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
              />
              <select
                value={fbSentiment}
                onChange={(e) => setFbSentiment(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
              >
                <option value="positive">Positive</option>
                <option value="neutral">Neutral</option>
                <option value="negative">Pain / Negative</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={fbContent}
              onChange={(e) => setFbContent(e.target.value)}
              placeholder="Verbatim customer quote or pain point..."
              className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-brand-violet text-white text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Customer Feedback
            </button>
          </form>

          <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <MessageSquare className="w-4 h-4 text-brand-violet" />
              Customer Insights ({feedback.length})
            </div>
            {feedback.length === 0 ? (
              <p className="text-xs text-slate-400">No customer feedback logged yet.</p>
            ) : (
              feedback.map((f) => (
                <div key={f.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-white">{f.title}</span>
                    <span className="text-[10px] uppercase text-brand-cyan">{f.sentiment}</span>
                  </div>
                  <p className="text-xs text-slate-400">{f.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
