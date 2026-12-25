"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  resolveAssistantSpec,
  type AssistantAnimationArchetype,
} from "@/lib/cofounder-personas";

export interface AssistantAvatar3DProps {
  agentKeyOrId: string;
  size?: "sm" | "md" | "lg";
  state?: "idle" | "assigned" | "deploying" | "running" | "paused";
  colorOverride?: string;
  className?: string;
  testId?: string;
}

const SIZE_MAP = {
  sm: { box: "w-11 h-11", inner: "scale-[0.72]", text: "text-sm" },
  md: { box: "w-16 h-16", inner: "scale-100", text: "text-lg" },
  lg: { box: "w-24 h-24", inner: "scale-[1.35]", text: "text-2xl" },
};

function renderArchetypeSculpture(
  archetype: AssistantAnimationArchetype,
  color: string,
  isPaused: boolean,
  isEnergized: boolean
) {
  const animPause = isPaused ? "[animation-play-state:paused]" : "";
  const speedFast = isEnergized ? "duration-500" : "";

  switch (archetype) {
    case "gyroscope":
      // ALEX: Triple-axis 3D orbital gyroscope rings + spinning diamond core + orbital satellite
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute -inset-0.5 rounded-full border-2 animate-orbit-slow motion-reduce:animate-none",
              animPause,
              speedFast
            )}
            style={{ borderColor: `${color}dd`, boxShadow: `0 0 18px ${color}66` }}
          >
            <span
              className="absolute -top-1 left-1/2 w-2 h-2 rounded-full -translate-x-1/2"
              style={{ backgroundColor: "#fbf7ef", boxShadow: `0 0 8px ${color}` }}
            />
          </div>
          <div
            className={cn(
              "absolute inset-1 rounded-full border border-dashed animate-orbit-reverse motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: "#e8c97add" }}
          />
          <div
            className={cn(
              "absolute inset-2.5 rounded-full border animate-spin-3d-slow motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}88` }}
          />
          <div
            className={cn(
              "w-4 h-4 rotate-45 border border-[#fbf7ef]/90 animate-float-3d motion-reduce:animate-none",
              animPause
            )}
            style={{
              background: `linear-gradient(135deg, ${color}, #e8c97a)`,
              boxShadow: `0 0 22px ${color}cc`,
              transform: "translateZ(12px) rotate(45deg)",
            }}
          />
        </div>
      );

    case "radar":
      // SCOUT: Dual-axis 3D geodesic radar sphere + sweeping sonar cone + pulsing target blips
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute -inset-0.5 rounded-full border animate-orbit-slow motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}bb` }}
          />
          <div
            className={cn(
              "absolute inset-0 rounded-full border border-dashed animate-orbit-reverse motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: "#e8c97a88" }}
          />
          <div
            className="absolute inset-1 rounded-full border overflow-hidden"
            style={{
              borderColor: `${color}cc`,
              background: `radial-gradient(circle, ${color}33 0%, rgba(13,13,11,0.92) 76%)`,
            }}
          >
            <div
              className={cn("w-full h-full animate-radar-sweep motion-reduce:animate-none", animPause)}
              style={{
                background: `conic-gradient(from 0deg, ${color}cc 0deg, ${color}24 65deg, transparent 105deg)`,
              }}
            />
            <span
              className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full animate-ping motion-reduce:animate-none"
              style={{ backgroundColor: "#e8c97a" }}
            />
          </div>
          <span
            className="w-2.5 h-2.5 rounded-full animate-pulse motion-reduce:animate-none"
            style={{
              backgroundColor: "#fbf7ef",
              boxShadow: `0 0 14px ${color}`,
              transform: "translateZ(14px)",
            }}
          />
        </div>
      );

    case "thruster":
      // PULSE: Triple staggered expanding 3D shockwave rings + levitating plasma core
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute inset-0.5 rounded-full border-2 animate-pulse-ring motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}dd` }}
          />
          <div
            className={cn(
              "absolute inset-0.5 rounded-full border animate-pulse-ring motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: "#e8c97abb", animationDelay: "0.9s" }}
          />
          <div
            className={cn(
              "absolute inset-0.5 rounded-full border animate-pulse-ring motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}99`, animationDelay: "1.8s" }}
          />
          <div
            className={cn(
              "w-5 h-5 rounded-full flex items-center justify-center animate-float-3d motion-reduce:animate-none border border-white/60",
              animPause
            )}
            style={{
              background: `radial-gradient(circle at 30% 30%, #fbf7ef, ${color})`,
              boxShadow: `0 0 22px ${color}cc`,
            }}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-[#0d0d0b]" />
          </div>
        </div>
      );

    case "cube":
      // NEXUS: Dual nested 6-face CSS 3D rotating blueprint cube + glowing inner core
      return (
        <div className="relative w-12 h-12 perspective-1200 flex items-center justify-center">
          <div
            className={cn(
              "relative w-7 h-7 preserve-3d animate-cube-spin motion-reduce:animate-none",
              animPause
            )}
          >
            {[
              "translateZ(14px)",
              "rotateY(180deg) translateZ(14px)",
              "rotateY(90deg) translateZ(14px)",
              "rotateY(-90deg) translateZ(14px)",
              "rotateX(90deg) translateZ(14px)",
              "rotateX(-90deg) translateZ(14px)",
            ].map((faceTransform, idx) => (
              <div
                key={idx}
                className="absolute inset-0 border"
                style={{
                  transform: faceTransform,
                  borderColor: idx % 2 === 0 ? `${color}ee` : "#e8c97acc",
                  backgroundColor: `${color}28`,
                  boxShadow: `inset 0 0 10px ${color}55`,
                }}
              />
            ))}
            <div
              className="absolute inset-2 rounded-[2px] animate-glow-breathe motion-reduce:animate-none"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 16px ${color}`,
              }}
            />
          </div>
        </div>
      );

    case "ledger":
      // FINN: 5 kinetic 3D equalizer bars + dual tilted gold runway orbits
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute -inset-0.5 rounded-full border animate-orbit-reverse motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}aa` }}
          />
          <div
            className={cn(
              "absolute inset-1 rounded-full border border-dashed animate-orbit-slow motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: "#e8c97a88" }}
          />
          <div
            className="flex items-end gap-0.5 h-6 preserve-3d"
            style={{ transform: "translateZ(12px)" }}
          >
            {[0, 1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={cn(
                  "w-1 rounded-[1px] origin-bottom animate-bars-eq motion-reduce:animate-none",
                  animPause
                )}
                style={{
                  height: `${12 + ((bar * 5) % 11)}px`,
                  background:
                    bar % 2 === 0
                      ? `linear-gradient(to top, ${color}, #e8c97a)`
                      : "#fbf7ef",
                  animationDelay: `${bar * 0.16}s`,
                  boxShadow: `0 0 10px ${color}88`,
                }}
              />
            ))}
          </div>
        </div>
      );

    case "shield":
      // LEGALIS: Dual rotating crystalline hex-rings + counter-spinning prism core
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute inset-0 rotate-45 border-2 animate-orbit-slow motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}dd`, borderRadius: "6px", boxShadow: `0 0 14px ${color}55` }}
          />
          <div
            className={cn(
              "absolute inset-1.5 border animate-orbit-reverse motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: "#e8c97add", borderRadius: "4px" }}
          />
          <div
            className={cn(
              "w-5 h-5 rounded-[3px] border border-[#fbf7ef]/75 flex items-center justify-center animate-spin-3d-slow motion-reduce:animate-none",
              animPause
            )}
            style={{
              background: `linear-gradient(145deg, ${color}cc, rgba(20,20,16,0.95))`,
              boxShadow: `0 0 18px ${color}aa`,
            }}
          >
            <span className="w-2.5 h-0.5 bg-[#e8c97a] rounded-full" />
          </div>
        </div>
      );

    default:
      return (
        <div className="relative w-12 h-12 preserve-3d flex items-center justify-center">
          <div
            className={cn(
              "absolute inset-0 rounded-full border animate-orbit-slow motion-reduce:animate-none",
              animPause
            )}
            style={{ borderColor: `${color}aa` }}
          />
          <div
            className="w-4 h-4 rounded-full"
            style={{ backgroundColor: color, boxShadow: `0 0 14px ${color}` }}
          />
        </div>
      );
  }
}

export const AssistantAvatar3D: React.FC<AssistantAvatar3DProps> = ({
  agentKeyOrId,
  size = "md",
  state = "idle",
  colorOverride,
  className,
  testId,
}) => {
  const spec = resolveAssistantSpec(agentKeyOrId);
  const color = colorOverride || spec.color;
  const dims = SIZE_MAP[size];
  const isPaused = state === "paused";
  const isEnergized = state === "deploying" || state === "running" || state === "assigned";

  return (
    <div
      data-testid={testId || `assistant-3d-${spec.key.toLowerCase()}`}
      data-archetype={spec.archetype}
      data-state={state}
      className={cn(
        "relative flex items-center justify-center rounded-xl border preserve-3d select-none transition-all duration-500 smooth-spring",
        dims.box,
        isPaused
          ? "bg-[#0d0d0b]/80 border-[rgba(201,168,76,0.14)] opacity-60"
          : isEnergized
          ? "bg-[#141410]/95 border-[#e8c97a]/55 shadow-[0_0_24px_rgba(201,168,76,0.22)]"
          : "bg-[#0d0d0b]/90 border-[rgba(201,168,76,0.28)]",
        className
      )}
      style={{
        boxShadow:
          !isPaused && isEnergized
            ? `0 12px 30px rgba(0,0,0,0.45), 0 0 22px ${color}40`
            : undefined,
      }}
      title={`${spec.displayName} · ${spec.animationLabel}`}
    >
      <div
        aria-hidden="true"
        className={cn(
          "flex items-center justify-center preserve-3d transition-transform duration-500",
          dims.inner
        )}
      >
        {renderArchetypeSculpture(spec.archetype, color, isPaused, isEnergized)}
      </div>

      {/* Subtle corner badge showing role emoji */}
      <span
        aria-hidden="true"
        className="absolute -bottom-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#141410] border border-[rgba(201,168,76,0.45)] flex items-center justify-center text-[10px] shadow-md"
      >
        {spec.emoji}
      </span>
    </div>
  );
};
