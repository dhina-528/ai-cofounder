"use client";

import React, { useState, useRef } from "react";
import { skillCatalog } from "@/lib/skills";
import { VirtualOffice } from "./VirtualOffice";
import { AgentRoster } from "./AgentRoster";
import { SkillLibrary } from "./SkillLibrary";
import { AgentTerminal } from "./AgentTerminal";
import { DecisionFeed } from "./DecisionFeed";
import { ApprovalQueuePanel } from "./ApprovalQueuePanel";
import { SpecialistTeamPanel } from "./SpecialistTeamPanel";
import { useStartup } from "@/context/StartupContext";
import {
  Users,
  Building2,
  Wrench,
  Terminal,
  Activity,
  Sparkles,
  Bot,
  ShieldAlert,
  Workflow,
} from "lucide-react";

type HubTab =
  | "overview"
  | "roster"
  | "skills"
  | "terminal"
  | "telemetry"
  | "approvals"
  | "specialists";

const TAB_ORDER: HubTab[] = [
  "overview",
  "roster",
  "skills",
  "terminal",
  "telemetry",
  "approvals",
  "specialists",
];

export const AgentsHub: React.FC = () => {
  const { agents, executionLogs, pendingActions = [], project } = useStartup();
  const [activeTab, setActiveTab] = useState<HubTab>("overview");
  const tabRefs = useRef<Record<HubTab, HTMLButtonElement | null>>({
    overview: null,
    roster: null,
    skills: null,
    terminal: null,
    telemetry: null,
    approvals: null,
    specialists: null,
  });

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TAB_ORDER.indexOf(activeTab);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TAB_ORDER.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TAB_ORDER.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = TAB_ORDER[nextIndex];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const totalRoutines = agents.reduce((acc, a) => acc + (a.routines?.length || 0), 0);
  const totalExecutions = executionLogs.length;
  const activeCount = agents.filter((a) => a.enabled).length;
  const pendingApprovalCount = pendingActions.filter(
    (action) => action.status === "pending"
  ).length;

  return (
    <div className="space-y-8 max-w-full">
      {/* Header section with Stats Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[rgba(201,168,76,0.16)]">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.3)] text-[#e8c97a] text-xs font-mono mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Autonomous Standby Roster · 4-Layer Co-Founder Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-medium text-[#fbf7ef] tracking-tight flex items-center gap-3">
            Autonomous Co-Founder Squad
            <span className="text-xs px-2.5 py-0.5 rounded-[2px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
              Live & Active
            </span>
          </h1>
          <p className="text-sm text-[#928a79] mt-1">
            Proactive background agents executing standing jobs for{" "}
            <span className="text-[#fbf7ef] font-medium">{project.name}</span>: market intel, customer discovery, ruthless MVP scope reduction, and growth loops.
          </p>
        </div>

        {/* Quick Stats Pill */}
        <div className="flex items-center gap-3 bg-[#141410]/90 border border-[rgba(201,168,76,0.2)] rounded-[2px] p-2 px-4 text-xs font-mono">
          <div className="text-center px-2 border-r border-[rgba(201,168,76,0.16)]">
            <p className="text-[#928a79] text-[10px] uppercase whitespace-nowrap">Active Agents</p>
            <p className="text-emerald-400 font-bold text-sm whitespace-nowrap">{activeCount} / {agents.length}</p>
          </div>
          <div className="text-center px-2 border-r border-[rgba(201,168,76,0.16)]">
            <p className="text-[#928a79] text-[10px] uppercase">Routines</p>
            <p className="text-[#e8c97a] font-bold text-sm">{totalRoutines}</p>
          </div>
          <div className="text-center px-2 border-r border-[rgba(201,168,76,0.16)]">
            <p className="text-[#928a79] text-[10px] uppercase">Telemetry Runs</p>
            <p className="text-[#f5f0e8] font-bold text-sm">{totalExecutions}</p>
          </div>
          <div className="text-center px-2">
            <p className="text-[#928a79] text-[10px] uppercase">Pending HITL</p>
            <p
              data-testid="header-pending-hitl-count"
              className={`font-bold text-sm ${
                pendingApprovalCount > 0 ? "text-amber-300" : "text-[#928a79]"
              }`}
            >
              {pendingApprovalCount}
            </p>
          </div>
        </div>
      </div>

      {/* Modern Tab Navigation */}
      <div
        role="tablist"
        aria-label="Agents Hub views"
        onKeyDown={handleTabKeyDown}
        className="flex flex-wrap gap-2 border-b border-[rgba(201,168,76,0.16)] pb-3"
      >
        <button
          ref={(el) => {
            tabRefs.current.overview = el;
          }}
          id="agents-tab-overview"
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          aria-controls="agents-panel-overview"
          tabIndex={activeTab === "overview" ? 0 : -1}
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "overview"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Building2 className="w-4 h-4 text-[#c9a84c]" />
          Virtual Office & Telemetry
        </button>

        <button
          ref={(el) => {
            tabRefs.current.roster = el;
          }}
          id="agents-tab-roster"
          type="button"
          role="tab"
          aria-selected={activeTab === "roster"}
          aria-controls="agents-panel-roster"
          tabIndex={activeTab === "roster" ? 0 : -1}
          onClick={() => setActiveTab("roster")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "roster"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Users className="w-4 h-4 text-[#c9a84c]" />
          Standing Routines & Rosters
        </button>

        <button
          ref={(el) => {
            tabRefs.current.skills = el;
          }}
          id="agents-tab-skills"
          type="button"
          role="tab"
          aria-selected={activeTab === "skills"}
          aria-controls="agents-panel-skills"
          tabIndex={activeTab === "skills" ? 0 : -1}
          onClick={() => setActiveTab("skills")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "skills"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Wrench className="w-4 h-4 text-[#c9a84c]" />
          Skill Library ({skillCatalog.length} Tools)
        </button>

        <button
          ref={(el) => {
            tabRefs.current.terminal = el;
          }}
          id="agents-tab-terminal"
          type="button"
          role="tab"
          aria-selected={activeTab === "terminal"}
          aria-controls="agents-panel-terminal"
          tabIndex={activeTab === "terminal" ? 0 : -1}
          onClick={() => setActiveTab("terminal")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "terminal"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Terminal className="w-4 h-4 text-[#c9a84c]" />
          Agent Terminal CLI
        </button>

        <button
          ref={(el) => {
            tabRefs.current.telemetry = el;
          }}
          id="agents-tab-telemetry"
          type="button"
          role="tab"
          aria-selected={activeTab === "telemetry"}
          aria-controls="agents-panel-telemetry"
          tabIndex={activeTab === "telemetry" ? 0 : -1}
          onClick={() => setActiveTab("telemetry")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "telemetry"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Activity className="w-4 h-4 text-[#c9a84c]" />
          <span>Decision Feed</span>
          {pendingApprovalCount > 0 && (
            <span
              data-testid="telemetry-pending-hitl-badge"
              className="ml-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40"
            >
              {pendingApprovalCount}
            </span>
          )}
        </button>

        <button
          ref={(el) => {
            tabRefs.current.approvals = el;
          }}
          id="agents-tab-approvals"
          type="button"
          role="tab"
          aria-selected={activeTab === "approvals"}
          aria-controls="agents-panel-approvals"
          tabIndex={activeTab === "approvals" ? 0 : -1}
          onClick={() => setActiveTab("approvals")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "approvals"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-[#c9a84c]" />
          HITL Approvals & Channels
        </button>

        <button
          ref={(el) => {
            tabRefs.current.specialists = el;
          }}
          id="agents-tab-specialists"
          type="button"
          role="tab"
          aria-selected={activeTab === "specialists"}
          aria-controls="agents-panel-specialists"
          tabIndex={activeTab === "specialists" ? 0 : -1}
          onClick={() => setActiveTab("specialists")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-all duration-300 smooth-spring ${
            activeTab === "specialists"
              ? "bg-[#c9a84c]/18 text-[#e8c97a] border border-[rgba(201,168,76,0.45)]"
              : "text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15] border border-transparent hover:border-[rgba(201,168,76,0.2)]"
          }`}
        >
          <Workflow className="w-4 h-4 text-[#c9a84c]" />
          6 Specialists & Orchestrator
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === "overview" && (
        <div
          role="tabpanel"
          id="agents-panel-overview"
          aria-labelledby="agents-tab-overview"
          className="space-y-8 animate-fade-in motion-reduce:animate-none"
        >
          {/* Virtual Office Workstation Room */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-serif font-medium text-[#fbf7ef] flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#c9a84c]" />
                Virtual Co-Founder Room
              </h2>
              <span className="text-xs text-[#928a79]">
                Click any desk station to interact or trigger routines
              </span>
            </div>
            <VirtualOffice />
          </div>

          {/* Quick Roster Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-serif font-medium text-[#fbf7ef] flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#c9a84c]" />
                Standing Routine Execution Center
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("roster")}
                className="text-xs text-[#c9a84c] hover:text-[#e8c97a] font-mono transition-colors duration-200 smooth-spring"
              >
                View Full Roster & Schedules →
              </button>
            </div>
            <AgentRoster />
          </div>

          {/* Live Decision Feed */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-serif font-medium text-[#fbf7ef] flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-400" />
                Live Telemetry & Decision Stream
              </h2>
              <span className="text-xs text-[#928a79] font-mono">
                Streaming background reasoning
              </span>
            </div>
            <DecisionFeed />
          </div>
        </div>
      )}

      {activeTab === "roster" && (
        <div
          role="tabpanel"
          id="agents-panel-roster"
          aria-labelledby="agents-tab-roster"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <AgentRoster />
        </div>
      )}

      {activeTab === "skills" && (
        <div
          role="tabpanel"
          id="agents-panel-skills"
          aria-labelledby="agents-tab-skills"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <SkillLibrary />
        </div>
      )}

      {activeTab === "terminal" && (
        <div
          role="tabpanel"
          id="agents-panel-terminal"
          aria-labelledby="agents-tab-terminal"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <AgentTerminal />
        </div>
      )}

      {activeTab === "telemetry" && (
        <div
          role="tabpanel"
          id="agents-panel-telemetry"
          aria-labelledby="agents-tab-telemetry"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <DecisionFeed />
        </div>
      )}

      {activeTab === "approvals" && (
        <div
          role="tabpanel"
          id="agents-panel-approvals"
          aria-labelledby="agents-tab-approvals"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <ApprovalQueuePanel />
        </div>
      )}

      {activeTab === "specialists" && (
        <div
          role="tabpanel"
          id="agents-panel-specialists"
          aria-labelledby="agents-tab-specialists"
          className="space-y-6 animate-fade-in motion-reduce:animate-none"
        >
          <SpecialistTeamPanel />
        </div>
      )}
    </div>
  );
};
