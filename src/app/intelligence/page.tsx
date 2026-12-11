"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lightbulb, Sparkles, AlertCircle } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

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
  const { activeWorkspaceId } = useAuth();
  const [reports, setReports] = useState<IntelReport[]>([]);
  const [selectedType, setSelectedType] = useState<string>("IDEA_VALIDATION");
  const [focusPrompt, setFocusPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/intelligence`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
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
    <WorkspaceShell
      title="Startup Intelligence Center"
      subtitle="Evidence-grounded validation, market & competitor intelligence, SWOT, business model, and risk analysis."
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 space-y-4"
      >
        <div className="flex flex-wrap gap-2">
          {INTEL_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedType(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedType === t
                  ? "bg-brand-cyan text-navy-950"
                  : "bg-navy-950 border border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              {t.replace("_", " ")}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={focusPrompt}
            onChange={(e) => setFocusPrompt(e.target.value)}
            placeholder="Optional focus (e.g., compare against Notion & Linear for seed startups)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white"
          />
          <button
            type="submit"
            disabled={generating}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? "Analyzing..." : "Generate Report"}
          </button>
        </div>
      </form>

      <div className="space-y-4">
        {reports.length === 0 ? (
          <div className="p-8 rounded-2xl bg-navy-900/60 border border-slate-800 text-center text-sm text-slate-400">
            <Lightbulb className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No intelligence reports generated yet. Select an analysis module above to begin.
          </div>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-brand-cyan">
                    {r.type.replace("_", " ")} • Confidence {r.confidenceScore}% • {r.evidenceStatus}
                  </span>
                  <h3 className="text-lg font-bold text-white">{r.title}</h3>
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(r.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm text-slate-300">{r.summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                  <div className="font-bold text-emerald-300 mb-1.5">Confirmed Facts</div>
                  <ul className="space-y-1 text-slate-300 list-disc pl-4">
                    {(r.contentJson.confirmedFacts || []).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <div className="font-bold text-amber-300 mb-1.5">Assumptions & Hypotheses</div>
                  <ul className="space-y-1 text-slate-300 list-disc pl-4">
                    {(r.contentJson.assumptionsAndHypotheses || []).map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </WorkspaceShell>
  );
}
