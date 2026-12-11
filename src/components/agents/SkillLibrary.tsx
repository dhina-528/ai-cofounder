"use client";

import React, { useState, useEffect, useRef } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { skillCatalog, Skill } from "@/lib/skills";
import { useStartup } from "@/context/StartupContext";
import type { Artifact } from "@/types/artifact";
import type { RoutineExecutionResult } from "@/types/agent";
import {
  Wrench,
  Play,
  RotateCw,
  CheckCircle2,
  ChevronRight,
  X,
  AlertCircle,
} from "lucide-react";

interface SkillExecutionState {
  mode: "live" | "fallback";
  provider: string;
  artifact: Artifact;
  executionLog: RoutineExecutionResult;
}

export const SkillLibrary: React.FC = () => {
  const { project, runSkill } = useStartup();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activeSkillModal, setActiveSkillModal] = useState<Skill | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<SkillExecutionState | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const closeModal = () => {
    setActiveSkillModal(null);
    setExecutionResult(null);
    setExecutionError(null);
  };

  useEffect(() => {
    if (!activeSkillModal) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const dialog = dialogRef.current;
    const focusSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(focusSelector))
      : [];
    (focusables[0] ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
        return;
      }
      if (e.key === "Tab" && dialog) {
        const currentFocusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(focusSelector)
        );
        if (currentFocusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = currentFocusables[0];
        const last = currentFocusables[currentFocusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !dialog.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const prev = previousFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [activeSkillModal]);

  const categories = [
    { id: "all", label: "All Skills" },
    { id: "analysis", label: "Analysis & Audit" },
    { id: "writing", label: "Writing & Content" },
    { id: "research", label: "Research & Recon" },
    { id: "finance", label: "Finance & Monetization" },
    { id: "ops", label: "Ops & Telemetry" },
    { id: "growth", label: "Growth & Traffic" },
  ];

  const filteredSkills = skillCatalog.filter((s) => {
    if (selectedCategory === "all") return true;
    return s.category === selectedCategory;
  });

  const handleExecuteSkill = async (skill: Skill) => {
    setIsExecuting(true);
    setExecutionResult(null);
    setExecutionError(null);

    try {
      const result = await runSkill(skill.id);
      setExecutionResult(result);
    } catch (err) {
      setExecutionError(
        err instanceof Error ? err.message : "Failed to execute skill."
      );
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <GlassCard className="p-6 bg-navy-900/70 border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-brand-cyan" />
            <span>Co-Founder Skill Library (Engine v1.0)</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Modular agent skills ported from artemiimillier/ai-cofounder: content generation, SEO auditing, SERP research, and revenue triage.
          </p>
        </div>

        <span className="text-xs text-slate-400 font-mono">
          {skillCatalog.length} Skills Loaded
        </span>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            type="button"
            key={c.id}
            aria-pressed={selectedCategory === c.id}
            onClick={() => setSelectedCategory(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              selectedCategory === c.id
                ? "bg-brand-violet/20 text-brand-violet border border-brand-violet/40"
                : "bg-navy-950 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Skills Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredSkills.map((skill) => (
          <button
            type="button"
            key={skill.id}
            onClick={() => {
              setExecutionResult(null);
              setExecutionError(null);
              setActiveSkillModal(skill);
            }}
            className="p-4 rounded-xl bg-navy-950/80 border border-slate-800 hover:border-slate-700 cursor-pointer transition-all flex flex-col justify-between space-y-3 text-left"
          >
            <div className="space-y-2 w-full">
              <div className="flex items-center justify-between">
                <span className="text-2xl p-1.5 rounded-lg bg-navy-900 border border-slate-800">
                  {skill.icon}
                </span>
                <span className="text-[10px] uppercase font-bold text-brand-cyan bg-brand-cyan/10 px-2 py-0.5 rounded border border-brand-cyan/20">
                  {skill.category}
                </span>
              </div>

              <h4 className="text-sm font-bold text-white line-clamp-1">
                {skill.displayName}
              </h4>
              <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                {skill.description}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 w-full">
              <span className="truncate">By {skill.assignedAgent.split(" ")[0]}</span>
              <span className="text-brand-cyan font-semibold flex items-center gap-1">
                Inspect <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Skill Detail Modal */}
      {activeSkillModal && (
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="skill-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/80 backdrop-blur-md animate-fade-in"
        >
          <GlassCard className="max-w-xl w-full p-6 bg-navy-900 border-brand-violet/40 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <span className="text-3xl p-2 rounded-xl bg-navy-950 border border-slate-800">
                  {activeSkillModal.icon}
                </span>
                <div>
                  <h3 id="skill-modal-title" className="text-base font-bold text-white">
                    {activeSkillModal.displayName}
                  </h3>
                  <span className="text-[11px] text-brand-cyan font-mono">
                    Owner: {activeSkillModal.assignedAgent}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close skill modal"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase tracking-wider text-slate-400">
                Capability Description
              </h4>
              <p className="text-slate-300 bg-navy-950 p-3 rounded-xl border border-slate-800 leading-relaxed">
                {activeSkillModal.description}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase tracking-wider text-slate-400">
                Operating Instructions & Rules
              </h4>
              <p className="text-slate-300 bg-navy-950 p-3 rounded-xl border border-slate-800 leading-relaxed font-mono text-[11px]">
                {activeSkillModal.instructions}
              </p>
            </div>

            {/* Execution Error Alert */}
            {executionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{executionError}</span>
              </div>
            )}

            {/* Execution Result Box */}
            {executionResult && (
              <div className="space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Execution Output Artifact</span>
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                      executionResult.mode === "live"
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                    }`}
                  >
                    {executionResult.mode} · {executionResult.provider}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-navy-950 border border-emerald-500/30 space-y-2">
                  <p className="font-semibold text-white">
                    {executionResult.artifact.title}
                  </p>
                  {executionResult.artifact.summary && (
                    <p className="text-slate-300 leading-relaxed">
                      {executionResult.artifact.summary}
                    </p>
                  )}
                  <pre className="text-emerald-300 pt-2 border-t border-slate-800 whitespace-pre-wrap leading-relaxed font-sans text-xs">
                    {executionResult.artifact.content}
                  </pre>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-800">
              <Button
                variant="primary"
                disabled={isExecuting}
                onClick={() => handleExecuteSkill(activeSkillModal)}
                leftIcon={
                  isExecuting ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )
                }
              >
                {isExecuting ? "Executing Skill..." : `Test Skill on ${project.name}`}
              </Button>
              <Button
                variant="outline"
                onClick={closeModal}
              >
                Close
              </Button>
            </div>
          </GlassCard>
        </div>
      )}
    </GlassCard>
  );
};
