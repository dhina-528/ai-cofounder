"use client";

import React, { useEffect, useState } from "react";
import {
  ASSISTANT_COFOUNDERS,
  dispatchAssistantTakeover,
  resolveAssistantSpec,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";
import { AssistantAvatar3D } from "./AssistantAvatar3D";
import { Tilt3DCard } from "@/components/ui/Spatial3D";
import { Sparkles, Volume2, VolumeX, X, Radio, Cpu } from "lucide-react";
import { speakAgentText, stopAllSpeech } from "@/lib/ai/speech-client";
import { cn } from "@/lib/utils";

export interface AssistantTakeoverStageProps {
  activeAssistantKey: AssistantAgentKey;
  projectName?: string;
  onSelectAssistant: (key: AssistantAgentKey) => void;
  onClose?: () => void;
  className?: string;
}

export const AssistantTakeoverStage: React.FC<AssistantTakeoverStageProps> = ({
  activeAssistantKey,
  projectName = "your project",
  onSelectAssistant,
  onClose,
  className,
}) => {
  const spec = resolveAssistantSpec(activeAssistantKey);
  const [typedCount, setTypedCount] = useState(0);
  const [syncedModules, setSyncedModules] = useState(0);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const directiveText = `${spec.takeoverDirective} Target workspace: ${projectName}.`;

  useEffect(() => {
    dispatchAssistantTakeover(spec.key);
  }, [spec.key]);

  useEffect(() => {
    if (!voiceEnabled) {
      stopAllSpeech();
      setVoiceActive(false);
      return;
    }

    void speakAgentText(directiveText, spec.displayName, {
      onStart: () => setVoiceActive(true),
      onEnd: () => setVoiceActive(false),
    });

    return () => {
      stopAllSpeech();
    };
  }, [spec.key, spec.displayName, directiveText, voiceEnabled]);

  useEffect(() => {
    setTypedCount(0);
    setSyncedModules(0);

    const typeInterval = setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= directiveText.length) {
          clearInterval(typeInterval);
          return prev;
        }
        return prev + 3;
      });
    }, 18);

    const moduleTimers = spec.takeoverModules.map((_, idx) =>
      setTimeout(() => {
        setSyncedModules(idx + 1);
      }, 180 + idx * 210)
    );

    return () => {
      clearInterval(typeInterval);
      moduleTimers.forEach((t) => clearTimeout(t));
    };
  }, [spec.key, directiveText, spec.takeoverModules]);

  return (
    <div
      data-testid="assistant-takeover-stage"
      data-active-assistant={spec.key}
      className={cn("relative z-20 animate-deploy-pop", className)}
    >
      <Tilt3DCard
        intensity={5}
        lift={6}
        glareColor={spec.glowColor}
        className="rounded-[2px]"
      >
        <div
          className="relative overflow-hidden rounded-[2px] border bg-[#0d0d0b]/95 p-5 sm:p-7 preserve-3d transition-colors duration-500"
          style={{
            borderColor: `${spec.color}88`,
            boxShadow: `0 28px 90px rgba(0,0,0,0.65), 0 0 42px ${spec.glowColor}`,
          }}
        >
          {/* Sweeping 3D Takeover Energy Beam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 opacity-25 sheen-sweep-3d"
            style={{
              background: `linear-gradient(90deg, transparent, ${spec.color}66, transparent)`,
            }}
          />

          {/* Top Edge Glow Line */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px]"
            style={{
              background: `linear-gradient(90deg, transparent, ${spec.color}, #e8c97a, transparent)`,
            }}
          />

          {/* Header Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[10px] font-mono uppercase tracking-[0.14em] border"
                style={{
                  color: spec.color,
                  borderColor: `${spec.color}66`,
                  backgroundColor: `${spec.color}1a`,
                }}
              >
                <Radio className="w-3 h-3 animate-pulse" />
                <span>AI Takeover Active · {spec.displayName}</span>
              </span>
              <span className="text-[11px] font-mono text-[#928a79] hidden sm:inline">
                {spec.animationLabel}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (voiceActive) {
                    stopAllSpeech();
                    setVoiceEnabled(false);
                    setVoiceActive(false);
                  } else {
                    setVoiceEnabled(true);
                    void speakAgentText(directiveText, spec.displayName, {
                      onStart: () => setVoiceActive(true),
                      onEnd: () => setVoiceActive(false),
                    });
                  }
                }}
                aria-label={voiceActive ? "Mute assistant voice" : "Speak assistant directive"}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[rgba(201,168,76,0.28)] text-[11px] font-mono text-[#e8c97a] hover:border-[#e8c97a] transition-colors"
              >
                {voiceActive ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{voiceActive ? "Voice Playing" : "Speak Voice"}</span>
              </button>

              {onClose && (
                <button
                  type="button"
                  onClick={() => {
                    stopAllSpeech();
                    dispatchAssistantTakeover(null);
                    onClose();
                  }}
                  aria-label="Release site control"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] border border-[rgba(201,168,76,0.22)] text-[11px] font-mono text-[#d4cfc4] hover:text-[#fbf7ef] hover:border-[#e8c97a] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Release Control</span>
                </button>
              )}
            </div>
          </div>

          {/* Center 3D Sculpture + Live Narration */}
          <div className="relative z-10 mt-5 grid grid-cols-1 md:grid-cols-[170px_1fr] gap-6 items-center">
            {/* Giant 3D Orbital Sculpture */}
            <div className="relative flex flex-col items-center justify-center py-3 perspective-1200">
              <div className="relative w-32 h-32 flex items-center justify-center preserve-3d">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 animate-orbit-slow"
                  style={{ borderColor: `${spec.color}88` }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-2 rounded-full border border-dashed animate-orbit-reverse"
                  style={{ borderColor: "#e8c97a88" }}
                />
                <AssistantAvatar3D
                  agentKeyOrId={spec.key}
                  size="lg"
                  state="running"
                  colorOverride={spec.color}
                  testId={`assistant-takeover-avatar-${spec.key.toLowerCase()}`}
                />
              </div>

              {/* Live Speaking Waveform */}
              <div
                aria-hidden="true"
                className="mt-3 flex items-end justify-center gap-1 h-5"
              >
                {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
                  <span
                    key={bar}
                    className="w-1 rounded-full origin-bottom animate-bars-eq"
                    style={{
                      height: `${10 + ((bar * 5) % 12)}px`,
                      backgroundColor: bar % 2 === 0 ? spec.color : "#e8c97a",
                      animationDelay: `${bar * 0.14}s`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Live Site-Takeover Narrative & Module Sync */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef]">
                    {spec.displayName}
                  </h4>
                  <span className="text-xs font-mono uppercase tracking-[0.12em] text-[#e8c97a]">
                    · {spec.role}
                  </span>
                </div>

                <div className="mt-2.5 p-3.5 rounded-[2px] bg-[#141410]/90 border border-white/10 min-h-[68px]">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79] mb-1">
                    <Volume2 className="w-3 h-3" style={{ color: spec.color }} />
                    <span>Live Site Directive</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#f5f0e8] leading-relaxed">
                    {directiveText.slice(0, typedCount)}
                    {typedCount < directiveText.length && (
                      <span
                        className="inline-block w-1.5 h-3.5 ml-0.5 align-middle animate-pulse"
                        style={{ backgroundColor: spec.color }}
                      />
                    )}
                  </p>
                </div>
              </div>

              {/* Syncing Website Modules */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79] flex items-center gap-1.5">
                  <Cpu className="w-3 h-3" style={{ color: spec.color }} />
                  <span>Controlling Website Modules</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {spec.takeoverModules.map((mod, idx) => {
                    const active = idx < syncedModules;
                    return (
                      <div
                        key={mod}
                        className={cn(
                          "px-2.5 py-2 rounded-[2px] border text-[11px] font-mono flex items-center justify-between gap-1.5 transition-all duration-300",
                          active
                            ? "bg-[#1a1a15] text-[#fbf7ef] scale-[1.01]"
                            : "bg-[#0d0d0b] text-[#928a79] border-white/10 opacity-60"
                        )}
                        style={{
                          borderColor: active ? `${spec.color}88` : undefined,
                          boxShadow: active ? `0 0 14px ${spec.color}28` : undefined,
                        }}
                      >
                        <span className="truncate">{mod}</span>
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full shrink-0",
                            active ? "animate-ping" : ""
                          )}
                          style={{
                            backgroundColor: active ? spec.color : "#475569",
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Quick-Switch Bar for All 6 Assistant Co-Founders */}
          <div className="relative z-10 mt-5 pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79] flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#e8c97a]" />
              <span>Switch Assistant Takeover:</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {ASSISTANT_COFOUNDERS.map((a) => {
                const isCurrent = a.key === spec.key;
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => onSelectAssistant(a.key)}
                    className={cn(
                      "px-2.5 py-1 rounded-[2px] text-[10px] font-mono uppercase border transition-all duration-200 flex items-center gap-1",
                      isCurrent
                        ? "text-[#fbf7ef] font-bold"
                        : "border-white/10 bg-[#141410] text-[#928a79] hover:text-[#fbf7ef]"
                    )}
                    style={
                      isCurrent
                        ? {
                            borderColor: a.color,
                            backgroundColor: `${a.color}28`,
                            boxShadow: `0 0 14px ${a.color}44`,
                          }
                        : undefined
                    }
                  >
                    <span aria-hidden="true">{a.emoji}</span>
                    <span>{a.displayName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Tilt3DCard>
    </div>
  );
};
