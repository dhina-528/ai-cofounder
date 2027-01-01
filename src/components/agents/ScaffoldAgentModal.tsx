"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import { AgentDepartment, StandingRoutine } from "@/types/agent";
import { skillCatalog } from "@/lib/skills";
import {
  X,
  Sparkles,
  Clock,
  Wrench,
  CheckCircle2,
} from "lucide-react";

interface ScaffoldAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const COLOR_PRESETS = ["#06B6D4", "#8B5CF6", "#EC4899", "#10B981", "#F59E0B", "#3B82F6"];

export const ScaffoldAgentModal: React.FC<ScaffoldAgentModalProps> = ({ isOpen, onClose }) => {
  const { addCustomAgent, project } = useStartup();

  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState<AgentDepartment>("growth");
  const [avatar, setAvatar] = useState("🤖");
  const [color, setColor] = useState("#06B6D4");
  const [model, setModel] = useState("claude-3-5-sonnet");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["article-writing"]);
  const [routineName, setRoutineName] = useState("");
  const [routineSchedule, setRoutineSchedule] = useState("Daily at 09:00 AM");
  const [routineActionType, setRoutineActionType] =
    useState<StandingRoutine["actionType"]>("triage_briefing");
  const [deploySuccess, setDeploySuccess] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const deployTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetForm = useCallback(() => {
    setDisplayName("");
    setRole("");
    setDepartment("growth");
    setAvatar("🤖");
    setColor("#06B6D4");
    setModel("claude-3-5-sonnet");
    setSystemPrompt("");
    setSelectedSkills(["article-writing"]);
    setRoutineName("");
    setRoutineSchedule("Daily at 09:00 AM");
    setRoutineActionType("triage_briefing");
    setDeploySuccess(null);
  }, []);

  const handleClose = useCallback(() => {
    if (deployTimerRef.current) {
      clearTimeout(deployTimerRef.current);
      deployTimerRef.current = null;
    }
    resetForm();
    onClose();
  }, [resetForm, onClose]);

  useEffect(() => {
    return () => {
      if (deployTimerRef.current) clearTimeout(deployTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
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
        handleClose();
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
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !role.trim()) return;

    const initialRoutine: StandingRoutine = {
      id: `rt-${Date.now()}`,
      agentId: "",
      name: routineName.trim() || `${displayName.trim()} Standing Sweep`,
      description: `Autonomous standing routine for ${project.name}: ${role.trim()}.`,
      schedule: routineSchedule.trim() || "Daily at 09:00 AM",
      status: "ready",
      actionType: routineActionType,
    };

    addCustomAgent({
      displayName: displayName.trim(),
      role: role.trim(),
      department,
      avatar: avatar.trim() || "🤖",
      color,
      model,
      enabled: true,
      schedule: routineSchedule.trim() || "Daily at 09:00 AM",
      skills: selectedSkills,
      systemPrompt:
        systemPrompt.trim() ||
        `You are ${displayName.trim()}, responsible for ${role.trim()} for ${project.name}. Prioritize high-velocity execution and customer validation.`,
      routines: [initialRoutine],
    });

    setDeploySuccess(`${displayName.trim()} deployed to your active roster!`);
    if (deployTimerRef.current) clearTimeout(deployTimerRef.current);
    deployTimerRef.current = setTimeout(() => {
      handleClose();
    }, 900);
  };

  const toggleSkill = (skillName: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillName) ? prev.filter((s) => s !== skillName) : [...prev, skillName]
    );
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scaffold-agent-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0d0d0b]/85 backdrop-blur-md animate-fade-in motion-reduce:animate-none"
    >
      <GlassCard
        variant="elevated"
        className="animate-modal-pop motion-reduce:animate-none max-w-2xl w-full p-6 sm:p-8 bg-[#141410] border-[rgba(201,168,76,0.38)] shadow-2xl relative max-h-[92vh] overflow-y-auto space-y-6"
      >
        <div className="flex items-start justify-between border-b border-[rgba(201,168,76,0.16)] pb-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-[2px] p-[1px]"
              style={{ background: `linear-gradient(135deg, ${color}, #c9a84c)` }}
            >
              <div className="w-full h-full bg-[#141410] rounded-[1px] flex items-center justify-center text-xl">
                {avatar}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[#e8c97a] uppercase tracking-[0.1em]">
                  Engine /scaffold-agent
                </span>
                <span className="text-[10px] font-mono text-[#928a79]">Agent Scaffold v1.0</span>
              </div>
              <h2 id="scaffold-agent-title" className="font-serif text-xl font-medium text-[#fbf7ef]">
                Scaffold New Autonomous Co-Founder
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close scaffold agent modal"
            className="p-1 rounded-[2px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="agent-display-name" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Agent Display Name *
              </label>
              <input
                id="agent-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Argus, Lex, Echo, Vector"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="agent-role" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Specific Role / Specialization *
              </label>
              <input
                id="agent-role"
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Technical SEO Lead, Legal & IP Scout"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="agent-department" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Department
              </label>
              <select
                id="agent-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value as AgentDepartment)}
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a] transition-colors"
              >
                <option value="strategy">Strategy & Triage</option>
                <option value="validation">Customer Discovery</option>
                <option value="growth">Growth & Outbound</option>
                <option value="product">Product Architecture</option>
              </select>
            </div>

            <div>
              <label htmlFor="agent-avatar" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Avatar Emoji
              </label>
              <input
                id="agent-avatar"
                type="text"
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
                className="w-full px-3 py-1.5 text-base rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] text-center focus:outline-none focus:border-[#e8c97a] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="agent-model" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Base Model
              </label>
              <select
                id="agent-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a] transition-colors"
              >
                <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
                <option value="gemini-1-5-flash">Gemini Flash (2.5 / 3.5)</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
                <option value="claude-3-5-haiku">Claude 3.5 Haiku</option>
              </select>
            </div>

            <div>
              <label htmlFor="agent-color" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
                Accent Color
              </label>
              <div className="flex items-center gap-1.5 pt-1">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setColor(preset)}
                    aria-label={`Select color ${preset}`}
                    aria-pressed={color === preset}
                    className={`w-5 h-5 rounded-full border transition-transform ${
                      color === preset ? "scale-110 border-[#fbf7ef] ring-1 ring-[#e8c97a]/60" : "border-[rgba(201,168,76,0.24)]"
                    }`}
                    style={{ backgroundColor: preset }}
                  />
                ))}
                <input
                  id="agent-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="Custom agent accent color"
                  className="w-6 h-6 rounded-[2px] bg-transparent border-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="agent-system-prompt" className="block text-xs font-semibold text-[#d4cfc4] mb-1">
              Agent System Prompt / Mandate
            </label>
            <textarea
              id="agent-system-prompt"
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder={`Define the strict mandate and veto instincts for ${displayName || 'this agent'}...`}
              className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
            />
          </div>

          {/* Assigned Skills */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#d4cfc4]">
              <Wrench className="w-3.5 h-3.5 text-[#c9a84c]" />
              <span>Assign Modular Skills from Library</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {skillCatalog.map((s) => {
                const isSelected = selectedSkills.includes(s.id);
                return (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => toggleSkill(s.id)}
                    className={`p-2 rounded-[2px] text-left border text-xs transition-colors duration-200 smooth-spring flex items-center justify-between ${
                      isSelected
                        ? "bg-[#c9a84c]/18 text-[#e8c97a] border-[rgba(201,168,76,0.45)]"
                        : "bg-[#0d0d0b] text-[#928a79] border-[rgba(201,168,76,0.16)] hover:text-[#f5f0e8] hover:border-[rgba(201,168,76,0.34)]"
                    }`}
                  >
                    <span className="truncate">{s.displayName}</span>
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#e8c97a] ml-1" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Standing Routine */}
          <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-3">
            <span className="text-xs font-bold text-[#fbf7ef] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#c9a84c]" />
              <span>Standing Automated Routine</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="routine-name" className="block text-[11px] text-[#928a79] mb-1">
                  Routine Name
                </label>
                <input
                  id="routine-name"
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  placeholder="e.g. Daily SERP Sweep"
                  className="w-full px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a] transition-colors"
                />
              </div>
              <div>
                <label htmlFor="routine-schedule" className="block text-[11px] text-[#928a79] mb-1">
                  Execution Schedule
                </label>
                <input
                  id="routine-schedule"
                  type="text"
                  value={routineSchedule}
                  onChange={(e) => setRoutineSchedule(e.target.value)}
                  placeholder="e.g. Daily at 08:30 AM"
                  className="w-full px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a] transition-colors"
                />
              </div>
              <div>
                <label htmlFor="routine-action-type" className="block text-[11px] text-[#928a79] mb-1">
                  Action Type
                </label>
                <select
                  id="routine-action-type"
                  value={routineActionType}
                  onChange={(e) =>
                    setRoutineActionType(e.target.value as StandingRoutine["actionType"])
                  }
                  className="w-full px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a] transition-colors"
                >
                  <option value="triage_briefing">Sprint Triage Briefing</option>
                  <option value="interview_generator">Customer Interview Guide</option>
                  <option value="competitive_sweep">Competitive Sweep</option>
                  <option value="outbound_sequence">Outbound Sequence</option>
                  <option value="scope_reduction">MVP Scope Reduction</option>
                  <option value="launch_playbook">Launch Playbook</option>
                </select>
              </div>
            </div>
          </div>

          {deploySuccess && (
            <div
              role="status"
              className="p-3 rounded-[2px] bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{deploySuccess}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[rgba(201,168,76,0.16)]">
            <Button type="button" variant="ghost" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            >
              Deploy Agent to Roster
            </Button>
          </div>
        </form>
      </GlassCard>
    </div>,
    document.body
  );
};
