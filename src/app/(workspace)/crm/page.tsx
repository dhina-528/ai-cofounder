"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Users, MessageSquare, AlertCircle, RotateCw } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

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
  const { activeWorkspaceId } = useStartup();
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [leadName, setLeadName] = useState("");
  const [leadOrg, setLeadOrg] = useState("");
  const [fbTitle, setFbTitle] = useState("");
  const [fbContent, setFbContent] = useState("");
  const [fbSentiment, setFbSentiment] = useState("neutral");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load CRM data.");
        return;
      }
      const data = await res.json();
      setLeads(data.leads || []);
      setFeedback(data.feedback || []);
    } catch {
      setError("Network error loading CRM data.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !leadName.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "lead", name: leadName, organization: leadOrg }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add lead.");
        return;
      }
      setLeadName("");
      setLeadOrg("");
      await load();
    } catch {
      setError("Network error adding lead.");
    }
  };

  const updateStage = async (id: string, stage: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, stage }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to update lead stage.");
        return;
      }
      await load();
    } catch {
      setError("Network error updating lead stage.");
    }
  };

  const addFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !fbTitle.trim() || !fbContent.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/crm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "feedback",
          title: fbTitle,
          content: fbContent,
          sentiment: fbSentiment,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to log customer feedback.");
        return;
      }
      setFbTitle("");
      setFbContent("");
      await load();
    } catch {
      setError("Network error logging customer feedback.");
    }
  };

  return (
    <WorkspacePlatformShell
      title="CRM & Customer Feedback"
      subtitle="Track leads, sales pipeline stages, and verified customer discovery interviews."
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
        <SkeletonGrid count={2} label="Loading CRM data..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-card-enter motion-reduce:animate-none">
          <div className="space-y-4">
            <GlassCard className="p-4">
              <form onSubmit={addLead} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Contact / Lead name..."
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
                <input
                  type="text"
                  value={leadOrg}
                  onChange={(e) => setLeadOrg(e.target.value)}
                  placeholder="Company"
                  className="w-36 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
                <Button type="submit" size="sm">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Lead
                </Button>
              </form>
            </GlassCard>

            <GlassCard className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#fbf7ef]">
                <Users className="w-4 h-4 text-[#e8c97a]" />
                Sales & Discovery Pipeline ({leads.length})
              </div>
              {leads.length === 0 ? (
                <p className="text-xs text-[#928a79]">No leads tracked yet.</p>
              ) : (
                leads.map((l) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#fbf7ef]">{l.name}</div>
                      <div className="text-[11px] text-[#928a79]">{l.organization || "Independent"}</div>
                    </div>
                    <select
                      value={l.stage}
                      onChange={(e) => void updateStage(l.id, e.target.value)}
                      aria-label={`Pipeline stage for ${l.name}`}
                      className="px-2 py-1 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-xs text-[#fbf7ef]"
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
            </GlassCard>
          </div>

          <div className="space-y-4">
            <GlassCard className="p-4">
              <form onSubmit={addFeedback} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={fbTitle}
                    onChange={(e) => setFbTitle(e.target.value)}
                    placeholder="Interview or feedback summary..."
                    className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                  />
                  <select
                    value={fbSentiment}
                    onChange={(e) => setFbSentiment(e.target.value)}
                    className="px-2.5 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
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
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
                <Button type="submit" size="sm" variant="outline">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Log Customer Feedback
                </Button>
              </form>
            </GlassCard>

            <GlassCard className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#fbf7ef]">
                <MessageSquare className="w-4 h-4 text-[#c9a84c]" />
                Customer Insights ({feedback.length})
              </div>
              {feedback.length === 0 ? (
                <p className="text-xs text-[#928a79]">No customer feedback logged yet.</p>
              ) : (
                feedback.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.34)] transition-colors duration-200 smooth-spring"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#fbf7ef]">{f.title}</span>
                      <span className="text-[10px] font-mono uppercase text-[#e8c97a]">
                        {f.sentiment}
                      </span>
                    </div>
                    <p className="text-xs text-[#928a79]">{f.content}</p>
                  </div>
                ))
              )}
            </GlassCard>
          </div>
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
