"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileText,
  Lightbulb,
  MessageSquareCode,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface DashboardData {
  startupProfile: {
    name: string;
    stage: string;
    tagline?: string | null;
    onboardingCompleted: boolean;
  } | null;
  health: {
    overallScore: number;
    readinessScore: number;
    dataCompletenessPercent: number;
    dimensions: Array<{
      key: string;
      label: string;
      score: number | null;
      confidence: string;
      explanation: string;
      missingDataHint?: string;
    }>;
  };
  taskStats: {
    total: number;
    completed: number;
    inProgress: number;
    todo: number;
    blocked: number;
    overdue: number;
  };
  milestones: Array<{
    id: string;
    monthNumber: number;
    title: string;
    status: string;
    progressPercent: number;
  }>;
  pendingApprovalsCount: number;
  recentExecutions: Array<{
    id: string;
    agentKey: string;
    status: string;
    startedAt: string;
  }>;
  recentArtifacts: Array<{
    id: string;
    title: string;
    agentKey: string;
    category: string;
    createdAt: string;
  }>;
  latestBriefing: {
    dateKey: string;
    summary: string;
    nextBestAction: string;
  } | null;
}

export default function DashboardPage() {
  const { activeWorkspaceId } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!activeWorkspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/dashboard`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load dashboard.");
      } else {
        setData(json);
      }
    } catch {
      setError("Network error loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <WorkspaceShell
      title={data?.startupProfile?.name ? `${data.startupProfile.name} Command Center` : "Founder Command Center"}
      subtitle={
        data?.startupProfile?.tagline ||
        "Real-time startup health, execution milestones, agent activity, and approvals."
      }
      actions={
        <>
          <Link
            href="/chat"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <MessageSquareCode className="w-3.5 h-3.5" />
            Ask AI Co-Founder
          </Link>
          <Link
            href="/agents"
            className="px-3.5 py-2 rounded-xl bg-navy-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-navy-700"
          >
            <Bot className="w-3.5 h-3.5 text-brand-cyan" />
            Run Agent
          </Link>
        </>
      }
    >
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-navy-900/60 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={loadDashboard}
            className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {!data.startupProfile?.onboardingCompleted && (
            <div className="p-4 rounded-2xl bg-brand-cyan/10 border border-brand-cyan/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-brand-cyan shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">Complete Conversational Onboarding</p>
                  <p className="text-xs text-slate-300">
                    Share your startup idea, target market, and constraints to generate your tailored 90-day roadmap.
                  </p>
                </div>
              </div>
              <Link
                href="/onboarding"
                className="px-4 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold shrink-0 text-center"
              >
                Start Onboarding
              </Link>
            </div>
          )}

          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Readiness Score</span>
                <Target className="w-4 h-4 text-brand-cyan" />
              </div>
              <div className="text-3xl font-bold text-white">{data.health.readinessScore}/100</div>
              <p className="text-[11px] text-slate-400 mt-1">
                Data completeness: {data.health.dataCompletenessPercent}%
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Execution Tasks</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-3xl font-bold text-white">
                {data.taskStats.completed}/{data.taskStats.total}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {data.taskStats.blocked} blocked • {data.taskStats.overdue} overdue
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Pending Approvals</span>
                <ShieldCheck className="w-4 h-4 text-brand-violet" />
              </div>
              <div className="text-3xl font-bold text-white">{data.pendingApprovalsCount}</div>
              <Link href="/approvals" className="text-[11px] text-brand-cyan hover:underline mt-1 inline-block">
                Review approval queue →
              </Link>
            </div>

            <div className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Startup Stage</span>
                <Rocket className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white uppercase">
                {data.startupProfile?.stage || "idea"}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {data.milestones.length} active roadmap milestone(s)
              </p>
            </div>
          </div>

          {/* Daily Briefing & Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-brand-cyan" />
                  <h2 className="text-base font-semibold text-white">Startup Health Breakdown</h2>
                </div>
                <span className="text-xs text-slate-400">Overall: {data.health.overallScore}/100</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.health.dimensions.map((d) => (
                  <div key={d.key} className="p-3.5 rounded-xl bg-navy-950/70 border border-slate-800/80">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-white">{d.label}</span>
                      <span className="text-xs font-bold text-brand-cyan">
                        {d.score !== null ? `${d.score}%` : "No Data"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{d.explanation}</p>
                    {d.missingDataHint && (
                      <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {d.missingDataHint}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-4">
              <h2 className="text-base font-semibold text-white">Daily Briefing & Quick Actions</h2>
              {data.latestBriefing ? (
                <div className="p-3.5 rounded-xl bg-navy-950 border border-brand-violet/30 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase text-brand-violet">
                    Briefing ({data.latestBriefing.dateKey})
                  </div>
                  <p className="text-xs text-slate-200">{data.latestBriefing.summary}</p>
                  <p className="text-xs text-brand-cyan font-medium">
                    Next Best Action: {data.latestBriefing.nextBestAction}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No automated briefing generated yet. Configure a routine in Automations or run ALEX.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link href="/intelligence" className="p-2.5 rounded-xl bg-navy-950 border border-slate-800 hover:border-brand-cyan/40 text-xs text-slate-200 flex items-center gap-2">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  Intelligence
                </Link>
                <Link href="/planner" className="p-2.5 rounded-xl bg-navy-950 border border-slate-800 hover:border-brand-cyan/40 text-xs text-slate-200 flex items-center gap-2">
                  <Target className="w-3.5 h-3.5 text-brand-cyan" />
                  Roadmap
                </Link>
                <Link href="/artifacts" className="p-2.5 rounded-xl bg-navy-950 border border-slate-800 hover:border-brand-cyan/40 text-xs text-slate-200 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-brand-violet" />
                  Skills Hub
                </Link>
                <Link href="/finance" className="p-2.5 rounded-xl bg-navy-950 border border-slate-800 hover:border-brand-cyan/40 text-xs text-slate-200 flex items-center gap-2">
                  <Rocket className="w-3.5 h-3.5 text-emerald-400" />
                  Finance
                </Link>
              </div>
            </div>
          </div>

          {/* Milestones & Recent Artifacts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">90-Day Milestones</h2>
                <Link href="/planner" className="text-xs text-brand-cyan hover:underline">
                  Manage Roadmap →
                </Link>
              </div>
              {data.milestones.length === 0 ? (
                <p className="text-xs text-slate-400">No milestones yet. Complete onboarding or add one in Roadmap.</p>
              ) : (
                data.milestones.map((m) => (
                  <div key={m.id} className="p-3.5 rounded-xl bg-navy-950/70 border border-slate-800/80">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-white">
                        Month {m.monthNumber}: {m.title}
                      </span>
                      <span className="text-brand-cyan font-bold">{m.progressPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-brand-cyan to-brand-violet"
                        style={{ width: `${m.progressPercent}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-6 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Recent Deliverables</h2>
                <Link href="/artifacts" className="text-xs text-brand-cyan hover:underline">
                  View All →
                </Link>
              </div>
              {data.recentArtifacts.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No artifacts generated yet. Run an AI agent or skill to create persistent deliverables.
                </p>
              ) : (
                data.recentArtifacts.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-navy-950/70 border border-slate-800/80 flex items-center justify-between">
                    <div className="truncate pr-3">
                      <div className="text-xs font-semibold text-white truncate">{a.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {a.agentKey} • {a.category}
                      </div>
                    </div>
                    <Link href="/artifacts" className="text-xs text-brand-cyan shrink-0 hover:underline">
                      Open
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
