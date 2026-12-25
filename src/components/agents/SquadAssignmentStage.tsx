"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ASSISTANT_COFOUNDERS,
  COFOUNDER_PERSONAS,
  dispatchAssistantTakeover,
  getCofounderPersona,
  resolveAssistantSpec,
  saveProjectAiAssignment,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";
import { AssistantAvatar3D } from "./AssistantAvatar3D";
import { AssistantTakeoverStage } from "./AssistantTakeoverStage";
import { Tilt3DCard } from "@/components/ui/Spatial3D";
import { Button } from "@/components/ui/Button";
import { CheckCircle2, Play, RotateCw, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SquadAssignmentStageProps {
  projectName?: string;
  selectedCofounderId: string;
  onSelectCofounder?: (id: string) => void;
  assignedAgentKeys: AssistantAgentKey[];
  onChangeAssignedAgents?: (keys: AssistantAgentKey[]) => void;
  /** When true, immediately plays the staggered per-assistant 3D deployment animation. */
  autoAnimateOnMount?: boolean;
  /** Read-only / post-assignment showcase mode (hides picker toggles or keeps compact replay). */
  showAssignmentControls?: boolean;
  /** Optional callback fired when user clicks "Confirm & Animate AI Squad". */
  onConfirmAssignment?: (cofounderId: string, keys: AssistantAgentKey[]) => void;
  className?: string;
}

export const SquadAssignmentStage: React.FC<SquadAssignmentStageProps> = ({
  projectName = "your venture",
  selectedCofounderId,
  onSelectCofounder,
  assignedAgentKeys,
  onChangeAssignedAgents,
  autoAnimateOnMount = false,
  showAssignmentControls = true,
  onConfirmAssignment,
  className,
}) => {
  const persona = useMemo(
    () => getCofounderPersona(selectedCofounderId),
    [selectedCofounderId]
  );

  const [deploymentSeq, setDeploymentSeq] = useState(0);
  const [activatedCount, setActivatedCount] = useState<number>(
    autoAnimateOnMount ? 0 : assignedAgentKeys.length
  );
  const [focusedKey, setFocusedKey] = useState<AssistantAgentKey | null>(null);
  const [takeoverKey, setTakeoverKey] = useState<AssistantAgentKey | null>(null);
  const [hasConfirmed, setHasConfirmed] = useState(autoAnimateOnMount);

  const activateAssistantTakeover = (key: AssistantAgentKey) => {
    setFocusedKey(key);
    setTakeoverKey(key);
    dispatchAssistantTakeover(key);
  };

  const assignedSpecs = useMemo(
    () => ASSISTANT_COFOUNDERS.filter((a) => assignedAgentKeys.includes(a.key)),
    [assignedAgentKeys]
  );

  useEffect(() => {
    if (!hasConfirmed) {
      setActivatedCount(assignedSpecs.length);
      return;
    }

    setActivatedCount(0);
    const timers: ReturnType<typeof setTimeout>[] = [];
    assignedSpecs.forEach((_, idx) => {
      const t = setTimeout(() => {
        setActivatedCount(idx + 1);
      }, 220 + idx * 260);
      timers.push(t);
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [hasConfirmed, deploymentSeq, assignedSpecs]);

  const toggleAgentKey = (key: AssistantAgentKey) => {
    if (!onChangeAssignedAgents) return;
    const exists = assignedAgentKeys.includes(key);
    if (exists && assignedAgentKeys.length <= 1) return; // keep at least 1 specialist assigned
    const next = exists
      ? assignedAgentKeys.filter((k) => k !== key)
      : [...assignedAgentKeys, key];
    onChangeAssignedAgents(next);
  };

  const triggerSquadAnimation = () => {
    saveProjectAiAssignment({
      cofounderId: persona.id,
      assignedAgentKeys,
      projectName,
      assignedAt: new Date().toISOString(),
    });
    setHasConfirmed(true);
    setDeploymentSeq((s) => s + 1);
    onConfirmAssignment?.(persona.id, assignedAgentKeys);
  };

  return (
    <div
      data-testid="squad-assignment-stage"
      className={cn(
        "relative rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#0d0d0b]/90 p-5 sm:p-6 space-y-5 overflow-hidden perspective-1200",
        className
      )}
    >
      {/* Subtle 3D floor grid horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 isometric-floor-grid opacity-35 [transform:perspective(600px)_rotateX(58deg)] origin-bottom"
      />

      {/* Header */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(201,168,76,0.16)] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.16em] text-[#e8c97a]">
            <Sparkles className="w-3.5 h-3.5 text-[#c9a84c]" />
            <span>
              {hasConfirmed
                ? "AI Co-Founder & Assistant Squad Assigned"
                : "Project AI Co-Founder Assignment"}
            </span>
          </div>
          <h3 className="font-serif text-lg sm:text-xl font-medium text-[#fbf7ef]">
            {persona.name} + {assignedSpecs.length} Assistant Co-Founder AIs
          </h3>
          <p className="text-xs text-[#928a79]">
            {hasConfirmed
              ? `Each assigned assistant co-founder AI is animated and calibrated for ${projectName}.`
              : `Choose your lead AI co-founder and assign specialist assistant AIs for ${projectName}.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant={hasConfirmed ? "outline" : "glow"}
            onClick={triggerSquadAnimation}
            className={
              hasConfirmed
                ? "border-[rgba(201,168,76,0.55)] bg-[#141410] text-[#fbf7ef] hover:bg-[#1a1a15] hover:border-[#e8c97a]"
                : undefined
            }
            leftIcon={
              hasConfirmed ? (
                <RotateCw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )
            }
          >
            {hasConfirmed ? "Replay Squad Animation" : "Assign & Animate Squad"}
          </Button>
        </div>
      </div>

      {/* Lead Co-Founder Persona Selector */}
      {showAssignmentControls && onSelectCofounder && (
        <div className="relative z-10 space-y-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#c9a84c] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>Lead AI Co-Founder Partner</span>
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {COFOUNDER_PERSONAS.map((p) => {
              const isSelected = p.id === persona.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    onSelectCofounder(p.id);
                    setHasConfirmed(true);
                    setDeploymentSeq((s) => s + 1);
                    activateAssistantTakeover(p.leadAgentKey);
                  }}
                  className={cn(
                    "p-2.5 rounded-[2px] border text-left transition-all duration-300 smooth-spring",
                    isSelected
                      ? "border-[#e8c97a] bg-[#1a1a15] shadow-[0_0_20px_rgba(201,168,76,0.2)] -translate-y-0.5"
                      : "border-[rgba(201,168,76,0.16)] bg-[#141410]/70 hover:border-[rgba(201,168,76,0.36)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="w-7 h-7 rounded-full border border-[#c9a84c]/50 bg-[#0d0d0b] flex items-center justify-center font-serif text-[11px] text-[#e8c97a]">
                      {p.initials}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#e8c97a] shrink-0" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#fbf7ef] truncate">
                    {p.name}
                  </p>
                  <p className="text-[10px] text-[#928a79] truncate">
                    {resolveAssistantSpec(p.leadAgentKey).displayName} Lead
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Assistant Co-Founder Toggle Chips (if editable) */}
      {showAssignmentControls && onChangeAssignedAgents && (
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#928a79] mr-1">
            Assign Specialists:
          </span>
          {ASSISTANT_COFOUNDERS.map((spec) => {
            const active = assignedAgentKeys.includes(spec.key);
            return (
              <button
                key={spec.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const willEnable = !active;
                  toggleAgentKey(spec.key);
                  setHasConfirmed(true);
                  setDeploymentSeq((s) => s + 1);
                  if (willEnable) {
                    activateAssistantTakeover(spec.key);
                  }
                }}
                className={cn(
                  "px-2.5 py-1 rounded-[2px] border text-[11px] font-mono flex items-center gap-1.5 transition-all duration-300",
                  active
                    ? "border-[#e8c97a]/70 bg-[#c9a84c]/15 text-[#fbf7ef]"
                    : "border-[rgba(201,168,76,0.16)] bg-[#141410] text-[#928a79] hover:text-[#d4cfc4]"
                )}
              >
                <span aria-hidden="true">{spec.emoji}</span>
                <span>{spec.displayName}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Live Selected Assistant Website Takeover Stage */}
      {takeoverKey && (
        <AssistantTakeoverStage
          activeAssistantKey={takeoverKey}
          projectName={projectName}
          onSelectAssistant={activateAssistantTakeover}
          onClose={() => {
            setTakeoverKey(null);
            setFocusedKey(null);
          }}
        />
      )}

      {/* 3D Animated Per-Assistant Co-Founder Cards */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {assignedSpecs.map((spec, idx) => {
          const isDeployed = idx < activatedCount;
          const isFocused = focusedKey === spec.key;
          const isLead = persona.leadAgentKey === spec.key;

          return (
            <Tilt3DCard
              key={`${spec.key}-${deploymentSeq}`}
              intensity={9}
              lift={6}
              glareColor={spec.glowColor}
              role="button"
              tabIndex={0}
              aria-label={`Select ${spec.displayName} assistant`}
              onClick={() => activateAssistantTakeover(spec.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  activateAssistantTakeover(spec.key);
                }
              }}
              className={cn(
                "cursor-pointer rounded-[2px] border p-4 bg-[#141410]/95 transition-all duration-500 smooth-spring",
                isDeployed ? "animate-deploy-pop opacity-100" : "opacity-0",
                isFocused
                  ? "border-[#e8c97a] shadow-[0_0_28px_rgba(201,168,76,0.28)]"
                  : "border-[rgba(201,168,76,0.22)] hover:border-[#c9a84c]/60"
              )}
              style={{
                animationDelay: hasConfirmed ? `${idx * 120}ms` : "0ms",
              }}
            >
              <div className="flex items-start gap-3.5">
                <AssistantAvatar3D
                  agentKeyOrId={spec.key}
                  size="md"
                  state={
                    isFocused
                      ? "running"
                      : isDeployed
                      ? "assigned"
                      : "deploying"
                  }
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[#fbf7ef] tracking-wide">
                        {spec.displayName}
                      </span>
                      {isLead && (
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#c9a84c]/20 border border-[#c9a84c]/40 text-[9px] font-mono uppercase text-[#e8c97a]">
                          Lead
                        </span>
                      )}
                    </div>
                    <span
                      className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-[2px] border"
                      style={{
                        color: spec.color,
                        borderColor: `${spec.color}55`,
                        backgroundColor: `${spec.color}14`,
                      }}
                    >
                      {isDeployed ? "Assigned" : "Syncing"}
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-[#d4cfc4] truncate">
                    {spec.role}
                  </p>
                  <p className="text-[10px] font-mono text-[#928a79]">
                    {spec.animationLabel}
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[rgba(201,168,76,0.12)] flex items-center justify-between gap-2">
                <p className="text-[11px] text-[#928a79] leading-snug line-clamp-2">
                  {spec.projectAssignmentSummary}
                </p>
              </div>
            </Tilt3DCard>
          );
        })}
      </div>
    </div>
  );
};
