"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lightbulb, Sparkles, AlertCircle } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

const INTEL_TYPES = [
  "IDEA_VALIDATION",
  "MARKET_RESEARCH",
  "COMPETITOR_INTEL",
  "SWOT",
  "BUSINESS_MODEL",
  "POSITIONING",
  "PRICING",
  "RISK",
] as const;

interface IntelReport {
  id: string;
  type: string;
  title: string;
  summary: string;
  confidenceScore: number;
  evidenceStatus: string;
  contentJson: {
    confirmedFacts?: string[];
    assumptionsAndHypotheses?: string[];
    evidenceGaps?: string[];
    sections?: Array<{ heading: string; content: string; items?: string[] }>;
  };
  createdAt: string;
}

export default function IntelligencePage() {
  const { activeWorkspaceId } = useStartup();
  const [reports, setReports] = useState<IntelReport[]>([]);
  const [selectedType, setSelectedType] = useState<string>("IDEA_VALIDATION");
  const [focusPrompt, setFocusPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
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
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/intelligence`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Unable to load intelligence reports.");
        setLoadFailed(true);
        return;
      }
      const data = await res.json();
      setReports(data.reports || []);
      setError(null);
    } catch {
      setError("Network error loading intelligence reports.");
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/intelligence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: selectedType, focusPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate intelligence.");
      } else {
        setFocusPrompt("");
        await load();
      }
    } catch {
      setError("Network error generating report.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <WorkspacePlatformShell
      title="Startup Intelligence Center"
      subtitle="Evidence-grounded validation, market & competitor intelligence, SWOT, business model, and risk analysis."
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

      <GlassCard className="p-6">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {INTEL_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedType(t)}
                className={`px-3 py-1.5 rounded-[2px] text-xs font-mono font-semibold transition border ${
                  selectedType === t
                    ? "bg-[#c9a84c] text-[#17140c] border-[#e8c97a]"
                    : "bg-[#0d0d0b] border-[rgba(201,168,76,0.2)] text-[#d4cfc4] hover:border-[#c9a84c]/50"
                }`}
              >
                {t.replace(/_/g, " ")}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Optional focus (e.g., compare against Notion & Linear for seed startups)..."
              className="flex-1 px-3.5 py-2.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-sm text-[#fbf7ef]"
            />
            <Button type="submit" disabled={generating}>
              <Sparkles className="w-3.5 h-3.5 mr-1.5" />
              {generating ? "Analyzing..." : "Generate Report"}
            </Button>
          </div>
        </form>
      </GlassCard>

      {loading && reports.length === 0 ? (
        <SkeletonGrid count={3} label="Loading intelligence reports..." />
      ) : (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <GlassCard className="p-8 text-center text-sm text-[#928a79] animate-card-enter motion-reduce:animate-none">
              <Lightbulb className="w-8 h-8 mx-auto mb-2 text-[#c9a84c]/50" />
              No intelligence reports generated yet. Select an analysis module above to begin.
            </GlassCard>
          ) : (
            reports.map((r) => (
              <GlassCard
                key={r.id}
                className="p-6 space-y-4 animate-card-enter motion-reduce:animate-none"
              >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-[#e8c97a]">
                    {r.type.replace(/_/g, " ")} · Confidence {r.confidenceScore}% ·{" "}
                    {r.evidenceStatus}
                  </span>
                  <h3 className="font-serif text-lg font-medium text-[#fbf7ef]">{r.title}</h3>
                </div>
                <span className="text-xs font-mono text-[#928a79]">
                  {new Date(r.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm text-[#d4cfc4]">{r.summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-[2px] bg-emerald-500/5 border border-emerald-500/20">
                  <div className="font-bold text-emerald-300 mb-1.5">Confirmed Facts</div>
                  <ul className="space-y-1 text-[#d4cfc4] list-disc pl-4">
                    {(r.contentJson.confirmedFacts || []).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 rounded-[2px] bg-amber-500/5 border border-amber-500/20">
                  <div className="font-bold text-amber-300 mb-1.5">
                    Assumptions & Hypotheses
                  </div>
                  <ul className="space-y-1 text-[#d4cfc4] list-disc pl-4">
                    {(r.contentJson.assumptionsAndHypotheses || []).map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </GlassCard>
          ))
        )}
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
