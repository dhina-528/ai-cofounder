"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Reveal3D } from "@/components/ui/Spatial3D";
import { SquadAssignmentStage } from "@/components/agents/SquadAssignmentStage";
import type { AssistantAgentKey } from "@/lib/cofounder-personas";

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
      className="py-16 sm:py-20 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/70 relative z-10"
    >
      <div className="max-w-[1240px] mx-auto space-y-8">
        <Reveal3D>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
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
              className="shrink-0"
            >
              <Button
                variant="primary"
                size="md"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Launch Project With Assigned Team
              </Button>
            </Link>
          </div>
        </Reveal3D>

        <Reveal3D delayMs={80}>
          <SquadAssignmentStage
            projectName="Your New Venture"
            selectedCofounderId={selectedCofounderId}
            onSelectCofounder={setSelectedCofounderId}
            assignedAgentKeys={assignedAgentKeys}
            onChangeAssignedAgents={setAssignedAgentKeys}
          />
        </Reveal3D>
      </div>
    </section>
  );
};
