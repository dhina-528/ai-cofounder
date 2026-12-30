"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  ParallaxDepthStack,
  Reveal3D,
  SpatialPerspectiveFrame,
} from "@/components/ui/Spatial3D";
import { SquadAssignmentStage } from "@/components/agents/SquadAssignmentStage";
import {
  ASSISTANT_COFOUNDERS,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";

export const CofounderSquad3DSection: React.FC = () => {
  const [selectedCofounderId, setSelectedCofounderId] = useState("jordan");
  const [assignedAgentKeys, setAssignedAgentKeys] = useState<AssistantAgentKey[]>([
    "ALEX",
    "SCOUT",
    "PULSE",
    "NEXUS",
    "FINN",
    "LEGALIS",
  ]);

  return (
    <section
      id="ai-squad-3d"
      className="relative overflow-hidden py-16 sm:py-20 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/70 z-10"
    >
      {/* Ambient GPU-composited radial gold aura & top hairline pulse */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 w-[620px] h-[360px] rounded-full bg-hero-glow blur-3xl opacity-45 animate-aura-drift motion-reduce:animate-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#c9a84c]/45 to-transparent animate-gold-border-pulse motion-reduce:animate-none"
      />

      <div className="relative z-10 max-w-[1240px] mx-auto space-y-8">
        <Reveal3D className="motion-reduce:transition-none">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="animate-card-enter motion-reduce:animate-none">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-3">
                <Layers className="w-3.5 h-3.5" />
                <span>3D AI Assignment &amp; Assistant Squad</span>
              </div>
              <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(34px,4.2vw,60px)] leading-[0.98]">
                Assign your AI team,{" "}
                <em className="text-[#c9a84c] italic font-normal">watch each specialist deploy.</em>
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#928a79] font-light max-w-2xl">
                Choose your lead AI co-founder and assign the specialist assistant AIs for your project. Each assistant activates with its own live 3D telemetry module.
              </p>
            </div>

            <Link
              href={`/onboarding?cofounder=${encodeURIComponent(selectedCofounderId)}`}
              className="group shrink-0 transition-transform duration-300 smooth-spring hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              <Button
                variant="primary"
                size="md"
                rightIcon={
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 smooth-spring group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
                }
              >
                Launch Project With Assigned Team
              </Button>
            </Link>
          </div>
        </Reveal3D>

        <Reveal3D delayMs={80} className="motion-reduce:transition-none">
          <SpatialPerspectiveFrame
            perspective={1500}
            maxTilt={1.8}
            maxShift={10}
            className="animate-card-enter motion-reduce:animate-none"
            style={{ animationDelay: "90ms" }}
          >
            {/* Recessed architectural back plane */}
            <ParallaxDepthStack
              aria-hidden="true"
              depth={-28}
              parallaxStrength={-0.7}
              className="pointer-events-none hidden sm:block absolute -inset-2.5 rounded-[2px] border border-[rgba(201,168,76,0.14)] bg-gradient-to-br from-[#c9a84c]/[0.05] via-transparent to-[#e8c97a]/[0.03]"
            />

            {/* Elevated 6-specialist spatial depth telemetry rail (non-interactive mirror to preserve unique button selectors) */}
            <ParallaxDepthStack
              aria-hidden="true"
              depth={10}
              parallaxStrength={0.45}
              float
              className="pointer-events-none mb-3"
            >
              <div className="preserve-3d-layer grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {ASSISTANT_COFOUNDERS.map((spec, idx) => {
                  const isAssigned = assignedAgentKeys.includes(spec.key);
                  const zTier = 12 + (idx % 3) * 6;
                  return (
                    <div
                      key={spec.key}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] border border-[rgba(201,168,76,0.16)] bg-[#141410]/85 transition-opacity duration-300 smooth-spring motion-reduce:transition-none"
                      style={{
                        opacity: isAssigned ? 0.96 : 0.42,
                        transform: `translate3d(0, 0, ${zTier}px)`,
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: spec.color }}
                        />
                        <span className="text-[10px] font-mono text-[#fbf7ef] truncate">
                          {spec.displayName}
                        </span>
                      </div>
                      <span className="text-[9px] font-mono text-[#928a79] shrink-0">
                        Z+{zTier}
                      </span>
                    </div>
                  );
                })}
              </div>
            </ParallaxDepthStack>

            {/* Primary interactive foreground plane */}
            <ParallaxDepthStack
              depth={0}
              parallaxStrength={0.18}
              className="rounded-[2px] border border-transparent hover:border-[rgba(201,168,76,0.28)] transition-colors duration-300 smooth-spring motion-reduce:transition-none"
            >
              <SquadAssignmentStage
                projectName="Your New Venture"
                selectedCofounderId={selectedCofounderId}
                onSelectCofounder={setSelectedCofounderId}
                assignedAgentKeys={assignedAgentKeys}
                onChangeAssignedAgents={setAssignedAgentKeys}
              />
            </ParallaxDepthStack>
          </SpatialPerspectiveFrame>
        </Reveal3D>
      </div>
    </section>
  );
};
