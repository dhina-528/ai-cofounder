"use client";

import React, { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Blocker, StartupProject } from "@/types/startup";
import { useStartup } from "@/context/StartupContext";
import { computeEvidenceReadiness } from "@/lib/readiness";
import {
  TrendingUp,
  Target,
  Users2,
  BookmarkCheck,
  AlertOctagon,
  Sparkles,
  ArrowRight,
  Plus,
  Pencil,
  Check,
  RotateCcw,
  Trash2,
  Brain,
  ShieldAlert,
  DollarSign,
  Compass,
  RotateCw,
} from "lucide-react";
import Link from "next/link";

interface ProgressCardProps {
  project: StartupProject;
}

export const ProgressCard: React.FC<ProgressCardProps> = ({ project }) => {
  const {
    updateProject,
    addBlocker,
    toggleBlockerResolved,
    deleteBlocker,
    tasks = [],
    artifacts = [],
    intelligenceReport = null,
    isGeneratingIntelligence = false,
    generateIntelligence,
    onboardingCompleted = true,
  } = useStartup();

  const evidenceReadiness = computeEvidenceReadiness(project, tasks, artifacts);

  const [focusAreaInput, setFocusAreaInput] = useState("");
  const [intelligenceError, setIntelligenceError] = useState<string | null>(null);

  const [isEditingInterviews, setIsEditingInterviews] = useState(false);
  const [interviewsInput, setInterviewsInput] = useState(
    String(project.metrics.interviewsCompleted)
  );

  const [isEditingWaitlist, setIsEditingWaitlist] = useState(false);
  const [waitlistInput, setWaitlistInput] = useState(
    String(project.metrics.waitlistCount)
  );

  const [isAddingBlocker, setIsAddingBlocker] = useState(false);
  const [blockerTitle, setBlockerTitle] = useState("");
  const [blockerSeverity, setBlockerSeverity] = useState<Blocker["severity"]>("medium");
  const [blockerAction, setBlockerAction] = useState("");
  const [blockerError, setBlockerError] = useState<string | null>(null);

  const handleIncrementInterviews = () => {
    const nextVal = (project.metrics.interviewsCompleted || 0) + 1;
    updateProject({
      metrics: {
        ...project.metrics,
        interviewsCompleted: nextVal,
      },
    });
  };

  const handleSaveInterviews = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(interviewsInput, 10);
    const nextVal = Number.isFinite(parsed) ? Math.max(0, parsed) : project.metrics.interviewsCompleted;
    updateProject({
      metrics: {
        ...project.metrics,
        interviewsCompleted: nextVal,
      },
    });
    setIsEditingInterviews(false);
  };

  const handleIncrementWaitlist = () => {
    const nextVal = (project.metrics.waitlistCount || 0) + 10;
    updateProject({
      metrics: {
        ...project.metrics,
        waitlistCount: nextVal,
      },
    });
  };

  const handleSaveWaitlist = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(waitlistInput, 10);
    const nextVal = Number.isFinite(parsed) ? Math.max(0, parsed) : project.metrics.waitlistCount;
    updateProject({
      metrics: {
        ...project.metrics,
        waitlistCount: nextVal,
      },
    });
    setIsEditingWaitlist(false);
  };

  const handleAddBlockerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = blockerTitle.trim();
    if (!title) {
      setBlockerError("Please enter a blocker title.");
      return;
    }
    setBlockerError(null);
    addBlocker(title, blockerSeverity, blockerAction.trim());
    setBlockerTitle("");
    setBlockerSeverity("medium");
    setBlockerAction("");
    setIsAddingBlocker(false);
  };

  const handleGenerateIntelligence = async () => {
    if (!generateIntelligence) return;
    setIntelligenceError(null);
    try {
      await generateIntelligence(focusAreaInput.trim() || undefined);
    } catch (err) {
      setIntelligenceError(
        err instanceof Error
          ? err.message
          : "Failed to generate startup intelligence report."
      );
    }
  };
  return (
    <div className="space-y-6">
      {onboardingCompleted === false && (
        <GlassCard
          variant="accent-border"
          hasReflection
          className="p-5 bg-gradient-to-r from-[#1a1a15] via-[#141410] to-[#1a1a15] border-[rgba(201,168,76,0.42)] hover:border-[rgba(232,201,122,0.55)] transition-[border-color,box-shadow] duration-300 smooth-spring"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[#c9a84c]/30 shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#e8c97a]">
                  Action Recommended · AI Startup Analysis
                </span>
                <h2 className="text-base font-bold text-[#fbf7ef]">
                  Complete your AI Startup Analysis to tailor this workspace
                </h2>
                <p className="text-xs text-[#d4cfc4] max-w-2xl">
                  Share your startup idea, target ICP, traction, and founder constraints so your AI Co-Founder can calibrate your readiness score, 90-day milestones, and initial action queue.
                </p>
              </div>
            </div>
            <Link
              href="/onboarding"
              className="px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] rounded-[2px] bg-[#c9a84c] hover:bg-[#e8c97a] text-[#17140c] border border-[#c9a84c] transition-colors inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Complete AI Startup Analysis</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </GlassCard>
      )}

      {/* Top Banner / Project Focus */}
      <GlassCard
        hasReflection
        className="p-6 bg-gradient-to-r from-[#141410] via-[#1a1a15] to-[#0d0d0b] border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.44)] transition-[border-color,box-shadow] duration-300 smooth-spring"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.3)]">
                Phase: {project.stage}
              </span>
              <span className="text-xs text-[#928a79]">
                Started {project.createdAt}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#fbf7ef] tracking-tight">
              {project.name}
            </h1>
            <p className="text-xs sm:text-sm text-[#d4cfc4] max-w-2xl">
              {project.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/chat"
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#1a1a15] hover:bg-[#24231b] text-[#f5f0e8] border border-[rgba(201,168,76,0.3)] transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#e8c97a]" />
              <span>Ask AI Co-Founder</span>
            </Link>
            <Link
              href="/planner"
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] text-[#17140c] shadow-md hover:brightness-110 transition-all flex items-center gap-1.5"
            >
              <span>View 90-Day Roadmap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Current Weekly Focus Highlight */}
        <div className="mt-6 p-4 rounded-[2px] bg-[#0d0d0b]/75 border border-[rgba(201,168,76,0.2)] hover:border-[rgba(201,168,76,0.42)] transition-colors duration-300 smooth-spring flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-[2px] bg-[#c9a84c]/10 text-[#e8c97a] shrink-0 mt-0.5">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#e8c97a]">
                Active Weekly Sprint Target
              </span>
              <p className="text-xs sm:text-sm font-medium text-[#f5f0e8] mt-0.5">
                {project.currentWeeklyGoal}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#928a79] bg-[#1a1a15]/90 px-2.5 py-1 rounded-[2px] self-start sm:self-center shrink-0">
            {project.metrics.tasksRemainingThisWeek} tasks pending
          </span>
        </div>
      </GlassCard>

      {/* Key Metric Gauges Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <GlassCard className="p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#928a79]">Roadmap Progress</span>
            <div className="p-1.5 rounded-[2px] bg-[#c9a84c]/12 text-[#c9a84c]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#fbf7ef]">{project.progressPercent}%</span>
            <span className="text-xs font-medium text-emerald-400">
              {project.metrics.tasksRemainingThisWeek === 0
                ? "Sprint complete"
                : `${project.metrics.tasksRemainingThisWeek} tasks left`}
            </span>
          </div>
          <div className="mt-3 w-full bg-[#1a1a15] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] h-1.5 rounded-full"
              style={{ width: `${Math.min(100, Math.max(0, project.progressPercent))}%` }}
            />
          </div>
        </GlassCard>

        {/* Metric 2 */}
        <GlassCard className="p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#928a79]">Validation Score</span>
            <div className="p-1.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a]">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#fbf7ef]">{project.readinessScore}/100</span>
            <span className="text-xs font-medium text-[#e8c97a]">
              {project.readinessScore >= 75
                ? "High Confidence"
                : project.readinessScore >= 55
                ? "Building Signal"
                : "Early Validation"}
            </span>
          </div>
          <div className="mt-3 w-full bg-[#1a1a15] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-[#c9a84c] h-1.5 rounded-full"
              style={{ width: `${Math.min(100, Math.max(0, project.readinessScore))}%` }}
            />
          </div>
        </GlassCard>

        {/* Metric 3 */}
        <GlassCard className="p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#928a79]">Customer Discovery</span>
            <div className="p-1.5 rounded-[2px] bg-emerald-500/15 text-emerald-400">
              <Users2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span data-testid="interviews-count" className="text-2xl font-bold text-[#fbf7ef]">
              {project.metrics.interviewsCompleted}
            </span>
            <span className="text-xs font-medium text-[#928a79]"> / 15 target calls</span>
          </div>
          <div className="mt-3 w-full bg-[#1a1a15] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-emerald-400 h-1.5 rounded-full"
              style={{
                width: `${Math.min(100, Math.max(0, Math.round((project.metrics.interviewsCompleted / 15) * 100)))}%`,
              }}
            />
          </div>
          <div className="mt-3 pt-2 border-t border-[rgba(201,168,76,0.14)]">
            {isEditingInterviews ? (
              <form onSubmit={handleSaveInterviews} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={interviewsInput}
                  onChange={(e) => setInterviewsInput(e.target.value)}
                  aria-label="Edit completed interviews count"
                  className="w-20 px-2 py-1 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
                <button
                  type="submit"
                  aria-label="Save completed interviews count"
                  className="px-2 py-1 text-[11px] font-semibold rounded-[2px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 transition-colors"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingInterviews(false)}
                  className="px-2 py-1 text-[11px] text-[#928a79] hover:text-[#fbf7ef] transition-colors"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleIncrementInterviews}
                  aria-label="Increment customer interviews by 1"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>+1 Interview</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInterviewsInput(String(project.metrics.interviewsCompleted));
                    setIsEditingInterviews(true);
                  }}
                  aria-label="Edit customer interviews count"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] transition-colors"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>
        </GlassCard>

        {/* Metric 4 */}
        <GlassCard className="p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.42)] transition-[border-color,box-shadow] duration-300 smooth-spring">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#928a79]">Qualified Waitlist</span>
            <div className="p-1.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a]">
              <BookmarkCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span data-testid="waitlist-count" className="text-2xl font-bold text-[#fbf7ef]">
              {project.metrics.waitlistCount}
            </span>
            <span className="text-xs font-medium text-[#d4cfc4]"> / 500 target signups</span>
          </div>
          <div className="mt-3 w-full bg-[#1a1a15] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] h-1.5 rounded-full"
              style={{
                width: `${Math.min(100, Math.max(0, Math.round((project.metrics.waitlistCount / 500) * 100)))}%`,
              }}
            />
          </div>
          <div className="mt-3 pt-2 border-t border-[rgba(201,168,76,0.14)]">
            {isEditingWaitlist ? (
              <form onSubmit={handleSaveWaitlist} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={waitlistInput}
                  onChange={(e) => setWaitlistInput(e.target.value)}
                  aria-label="Edit waitlist signups count"
                  className="w-20 px-2 py-1 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
                <button
                  type="submit"
                  aria-label="Save waitlist signups count"
                  className="px-2 py-1 text-[11px] font-semibold rounded-[2px] bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.35)] hover:bg-[#c9a84c]/30 transition-colors"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingWaitlist(false)}
                  className="px-2 py-1 text-[11px] text-[#928a79] hover:text-[#fbf7ef] transition-colors"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleIncrementWaitlist}
                  aria-label="Increment qualified waitlist by 10"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] text-[11px] font-semibold bg-[#c9a84c]/15 hover:bg-[#c9a84c]/25 text-[#e8c97a] border border-[rgba(201,168,76,0.35)] transition-colors"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>+10</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistInput(String(project.metrics.waitlistCount));
                    setIsEditingWaitlist(true);
                  }}
                  aria-label="Edit qualified waitlist count"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] transition-colors"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>
        </GlassCard>
      </div>

      {/* 5-Pillar Evidence Readiness Breakdown */}
      <GlassCard className="p-4 bg-[#141410]/70 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)] transition-[border-color,box-shadow] duration-300 smooth-spring">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#d4cfc4]">
            5-Pillar Evidence Readiness Breakdown
          </span>
          <span className="text-[11px] font-mono text-[#e8c97a]">
            Evidence Score: {evidenceReadiness.totalScore}/100 · {evidenceReadiness.confidenceLabel}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {evidenceReadiness.pillars.map((pillar) => (
            <div
              key={pillar.id}
              className="p-3 rounded-[2px] bg-[#0d0d0b]/80 border border-[rgba(201,168,76,0.16)] hover:border-[rgba(232,201,122,0.38)] transition-colors duration-300 smooth-spring space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#fbf7ef]">{pillar.label}</span>
                <span className="font-mono text-[#e8c97a]">
                  {pillar.score}/{pillar.maxScore}
                </span>
              </div>
              <div className="w-full bg-[#1a1a15] rounded-[1px] h-1 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-[#7a6330] via-[#c9a84c] to-[#e8c97a] h-1"
                  style={{ width: `${Math.round((pillar.score / pillar.maxScore) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-[#928a79]">{pillar.evidence}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Blockers & Countermeasures */}
      <GlassCard className="p-5 bg-[#141410]/85 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)] transition-[border-color,box-shadow] duration-300 smooth-spring space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-[#fbf7ef]">
              Identified Blockers & AI Countermeasures
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#1a1a15] text-[#d4cfc4]">
              {project.blockers.filter((b) => !b.resolved).length} Active
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setBlockerError(null);
              setIsAddingBlocker((prev) => !prev);
            }}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add Blocker
          </Button>
        </div>

        {isAddingBlocker && (
          <form
            onSubmit={handleAddBlockerSubmit}
            className="p-4 rounded-[2px] bg-[#0d0d0b]/95 border border-[rgba(201,168,76,0.3)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="blocker-title-input" className="block text-[11px] font-semibold text-[#d4cfc4] mb-1">
                  Blocker Title *
                </label>
                <input
                  id="blocker-title-input"
                  type="text"
                  aria-label="Blocker title"
                  placeholder="e.g. Low response rate on cold discovery emails"
                  value={blockerTitle}
                  onChange={(e) => setBlockerTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#e8c97a]"
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="blocker-severity-select" className="block text-[11px] font-semibold text-[#d4cfc4] mb-1">
                  Severity
                </label>
                <select
                  id="blocker-severity-select"
                  aria-label="Blocker severity"
                  value={blockerSeverity}
                  onChange={(e) => setBlockerSeverity(e.target.value as Blocker["severity"])}
                  className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="blocker-action-input" className="block text-[11px] font-semibold text-[#d4cfc4] mb-1">
                Suggested Countermeasure
              </label>
              <input
                id="blocker-action-input"
                type="text"
                aria-label="Suggested countermeasure"
                placeholder="e.g. Switch to warm founder referrals and shorten outreach to 3 lines"
                value={blockerAction}
                onChange={(e) => setBlockerAction(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#e8c97a]"
              />
            </div>

            {blockerError && (
              <p role="alert" className="text-xs text-rose-400">
                {blockerError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsAddingBlocker(false);
                  setBlockerError(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary">
                Save Blocker
              </Button>
            </div>
          </form>
        )}

        {project.blockers.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#928a79] rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)]">
            No blockers logged yet. Click &ldquo;Add Blocker&rdquo; to track operational risks and countermeasures.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {project.blockers.map((b) => {
              const isResolved = Boolean(b.resolved);
              return (
                <div
                  key={b.id}
                  data-resolved={isResolved ? "true" : "false"}
                  className={`p-3.5 rounded-[2px] border space-y-2.5 transition-[border-color,opacity,background-color] duration-300 smooth-spring ${
                    isResolved
                      ? "bg-[#0d0d0b]/50 border-emerald-500/30 opacity-75"
                      : "bg-[#0d0d0b]/85 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.36)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isResolved ? "line-through text-[#928a79]" : "text-[#f5f0e8]"
                      }`}
                    >
                      {b.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isResolved && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          Resolved
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                          b.severity === "high"
                            ? "bg-rose-500/20 text-rose-400"
                            : b.severity === "medium"
                            ? "bg-amber-500/20 text-amber-400"
                            : "bg-[#24231b]/80 text-[#d4cfc4]"
                        }`}
                      >
                        {b.severity} severity
                      </span>
                    </div>
                  </div>
                  {b.suggestedAction && (
                    <div className="text-xs text-[#928a79] bg-[#0d0d0b]/70 p-2.5 rounded-[2px] border border-[rgba(201,168,76,0.14)]">
                      <span className="font-semibold text-[#e8c97a]">AI Co-Founder Advice: </span>
                      {b.suggestedAction}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleBlockerResolved(b.id)}
                      aria-pressed={isResolved}
                      aria-label={
                        isResolved
                          ? `Reopen blocker: ${b.title}`
                          : `Resolve blocker: ${b.title}`
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] text-[11px] font-semibold border transition-colors ${
                        isResolved
                          ? "bg-[#1a1a15]/90 text-[#d4cfc4] border-[rgba(201,168,76,0.24)] hover:text-[#fbf7ef]"
                          : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                      }`}
                    >
                      {isResolved ? (
                        <>
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Resolve</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBlocker(b.id)}
                      aria-label={`Delete blocker: ${b.title}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] text-[11px] text-[#928a79] hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Startup Intelligence (SWOT, Positioning, Pricing & Risks) */}
      <GlassCard className="p-5 bg-[#141410]/85 border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)] transition-[border-color,box-shadow] duration-300 smooth-spring space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Brain className="w-4 h-4 text-[#c9a84c]" />
            <h3 className="text-sm font-bold text-[#fbf7ef]">
              Startup Intelligence (SWOT, Positioning, Pricing &amp; Risks)
            </h3>
            {intelligenceReport && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                  intelligenceReport.mode === "live"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {intelligenceReport.mode}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              aria-label="Optional intelligence focus area"
              placeholder="Focus area (optional, e.g. B2B pricing)"
              value={focusAreaInput}
              onChange={(e) => setFocusAreaInput(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#e8c97a]"
            />
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={isGeneratingIntelligence}
              onClick={() => void handleGenerateIntelligence()}
              leftIcon={
                isGeneratingIntelligence ? (
                  <RotateCw className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )
              }
            >
              {isGeneratingIntelligence ? "Generating..." : "Generate Intelligence"}
            </Button>
          </div>
        </div>

        {intelligenceError && (
          <p role="alert" className="text-xs text-rose-400">
            {intelligenceError}
          </p>
        )}

        {!intelligenceReport ? (
          <div className="p-6 text-center text-xs text-[#928a79] rounded-[2px] border border-dashed border-[rgba(201,168,76,0.16)]">
            Synthesize a structured SWOT analysis, market positioning wedge, pricing strategy, and prioritized risk/opportunity matrix from your live workspace data.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-[11px] text-[#928a79]">
              <span>Provider: {intelligenceReport.provider}</span>
              <span>
                Generated {new Date(intelligenceReport.generatedAt).toLocaleString()}
              </span>
            </div>

            {/* 4-Quadrant SWOT */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  title: "Strengths",
                  items: intelligenceReport.swot.strengths,
                  accent: "border-emerald-500/30 text-emerald-300",
                },
                {
                  title: "Weaknesses",
                  items: intelligenceReport.swot.weaknesses,
                  accent: "border-amber-500/30 text-amber-300",
                },
                {
                  title: "Opportunities",
                  items: intelligenceReport.swot.opportunities,
                  accent: "border-[rgba(201,168,76,0.38)] text-[#e8c97a]",
                },
                {
                  title: "Threats",
                  items: intelligenceReport.swot.threats,
                  accent: "border-rose-500/30 text-rose-300",
                },
              ].map((quadrant) => (
                <div
                  key={quadrant.title}
                  className={`p-3.5 rounded-[2px] bg-[#0d0d0b]/85 border ${quadrant.accent.split(" ")[0]} space-y-2`}
                >
                  <h4
                    className={`text-xs font-bold uppercase tracking-wider ${
                      quadrant.accent.split(" ")[1]
                    }`}
                  >
                    {quadrant.title}
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#d4cfc4] list-disc list-inside">
                    {quadrant.items.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Market Positioning & Pricing Strategy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#e8c97a] uppercase tracking-wider">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Market Positioning</span>
                </div>
                <p className="text-xs text-[#d4cfc4] leading-relaxed">
                  {intelligenceReport.marketPositioning}
                </p>
              </div>
              <div className="p-3.5 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 uppercase tracking-wider">
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Pricing Strategy</span>
                </div>
                <p className="text-xs text-[#d4cfc4] leading-relaxed">
                  {intelligenceReport.pricingStrategy}
                </p>
              </div>
            </div>

            {/* Risk & Opportunity Matrix */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#d4cfc4] uppercase tracking-wider">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Risk &amp; Opportunity Matrix</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {intelligenceReport.riskOpportunityMatrix.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-[2px] bg-[#0d0d0b]/75 border border-[rgba(201,168,76,0.16)] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#fbf7ef]">
                        {entry.item}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            entry.type === "opportunity"
                              ? "bg-[#c9a84c]/15 text-[#e8c97a]"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {entry.type}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            entry.severity === "high"
                              ? "bg-rose-500/20 text-rose-300"
                              : entry.severity === "medium"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-[#24231b] text-[#d4cfc4]"
                          }`}
                        >
                          {entry.severity}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#928a79] leading-relaxed">
                      {entry.mitigationOrAction}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </GlassCard>
    </div>
  );
};
