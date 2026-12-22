"use client";

import React, { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Tilt3DCard } from "@/components/ui/Spatial3D";
import { AssistantAvatar3D } from "./AssistantAvatar3D";
import { SquadAssignmentStage } from "./SquadAssignmentStage";
import {
  dispatchAssistantTakeover,
  getCofounderPersona,
  loadProjectAiAssignment,
  resolveAssistantSpec,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";
import { useStartup } from "@/context/StartupContext";
import type { Agent, PendingActionItem, RoutineExecutionResult } from "@/types/agent";
import type { StartupProject } from "@/types/startup";
import {
  Building2,
  Clock,
  Play,
  RotateCw,
  Sparkles,
  MessageSquare,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";

interface DerivedDeskInfo {
  statusLabel: string;
  thought: string;
  lastRunLabel: string;
  dotClass: string;
  textClass: string;
}

function deriveAgentDeskInfo(
  agent: Agent,
  executionLogs: RoutineExecutionResult[],
  pendingActions: PendingActionItem[],
  project?: StartupProject
): DerivedDeskInfo {
  const latestLog = executionLogs.find((log) => log.agentId === agent.id);
  const pendingForAgent = pendingActions.filter(
    (action) => action.agentId === agent.id && action.status === "pending"
  );
  const primaryRoutine = agent.routines?.[0];
  const runningRoutine = agent.routines?.find((r) => r.status === "running");
  const latestRoutineRun = agent.routines?.map((r) => r.lastRun).find(Boolean);
  const lastRunLabel =
    latestLog?.executedAt || latestRoutineRun || "No persisted executions yet.";
  const startupLabel = project?.name || "your startup";
  const normalizedWeeklyGoal = project?.currentWeeklyGoal?.trim().replace(/\.+$/, "");
  const weeklyGoalText = normalizedWeeklyGoal
    ? `Goal: ${normalizedWeeklyGoal}`
    : `Supporting ${startupLabel}`;

  if (!agent.enabled) {
    return {
      statusLabel: "paused",
      thought:
        "Agent is currently paused. Re-enable in Roster to resume standing routines.",
      lastRunLabel: latestLog?.executedAt || latestRoutineRun || "Paused",
      dotClass: "bg-slate-500",
      textClass: "text-slate-400",
    };
  }

  if (agent.status === "running" || runningRoutine) {
    return {
      statusLabel: "running",
      thought: runningRoutine
        ? `Executing ${runningRoutine.name} for ${startupLabel}...`
        : `Executing routine aligned with: ${project?.currentWeeklyGoal || startupLabel}`,
      lastRunLabel,
      dotClass: "bg-amber-400 animate-pulse",
      textClass: "text-amber-300",
    };
  }

  if (pendingForAgent.length > 0) {
    return {
      statusLabel: "awaiting approval",
      thought: `HITL review needed: ${pendingForAgent[0].title}`,
      lastRunLabel,
      dotClass: "bg-amber-400 animate-pulse",
      textClass: "text-amber-300",
    };
  }

  if (latestLog) {
    return {
      statusLabel: "active",
      thought: `${latestLog.headline}${
        latestLog.summary ? ` — ${latestLog.summary}` : ""
      }`,
      lastRunLabel,
      dotClass: "bg-emerald-400 animate-pulse",
      textClass: "text-emerald-400",
    };
  }

  if (primaryRoutine) {
    return {
      statusLabel: "ready",
      thought: `Ready for "${primaryRoutine.name.replace(/\.+$/, "")}". ${weeklyGoalText}.`,
      lastRunLabel,
      dotClass: "bg-emerald-400",
      textClass: "text-emerald-400",
    };
  }

  return {
    statusLabel: "idle",
    thought: agent.systemPrompt
      ? agent.systemPrompt.includes("Weekly Goal:")
        ? agent.systemPrompt
        : `${agent.systemPrompt} (${weeklyGoalText})`
      : `Standing by. ${weeklyGoalText}.`,
    lastRunLabel,
    dotClass: "bg-cyan-400",
    textClass: "text-cyan-300",
  };
}

export const VirtualOffice: React.FC = () => {
  const {
    agents = [],
    executionLogs = [],
    pendingActions = [],
    runStandingRoutine,
    project,
  } = useStartup();
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    agents[0]?.id ?? ""
  );
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [officeError, setOfficeError] = useState<string | null>(null);
  const [showAssignmentStage, setShowAssignmentStage] = useState(false);
  const [selectedCofounderId, setSelectedCofounderId] = useState("jordan");
  const [assignedAgentKeys, setAssignedAgentKeys] = useState<AssistantAgentKey[]>([
    "ALEX",
    "SCOUT",
    "PULSE",
    "NEXUS",
    "FINN",
    "LEGALIS",
  ]);

  useEffect(() => {
    const saved = loadProjectAiAssignment();
    if (saved) {
      setSelectedCofounderId(saved.cofounderId);
      setAssignedAgentKeys(saved.assignedAgentKeys);
    }
  }, []);

  const enabledCount = agents.filter((a) => a.enabled).length;

  const handleRunRoutine = async (routineId: string) => {
    try {
      setOfficeError(null);
      setRunningRoutineId(routineId);
      await runStandingRoutine(routineId);
    } catch (e) {
      console.error(e);
      setOfficeError(e instanceof Error ? e.message : "Failed to run routine.");
    } finally {
      setRunningRoutineId(null);
    }
  };

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];
  const activeDeskInfo = activeAgent
    ? deriveAgentDeskInfo(activeAgent, executionLogs, pendingActions, project)
    : null;

  return (
    <GlassCard className="p-6 bg-navy-900/80 border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-brand-violet/20 text-brand-violet">
              <Building2 className="w-4 h-4" />
            </span>
            <h3 className="text-base font-bold text-white">
              Virtual Co-Founder Office & Presence Room
            </h3>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {enabledCount} {enabledCount === 1 ? "Co-Founder" : "Co-Founders"} Online
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Interactive virtual workspace where your autonomous partners coordinate daily execution for{" "}
            <strong className="text-brand-cyan">{project?.name || "your startup"}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <Button
            type="button"
            size="sm"
            variant={showAssignmentStage ? "primary" : "outline"}
            onClick={() => setShowAssignmentStage((v) => !v)}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            {showAssignmentStage ? "Hide AI Assignment" : "Assign AI Co-Founders"}
          </Button>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-navy-950/70 border border-slate-800">
            <Clock className="w-3.5 h-3.5 text-brand-cyan" />
            <span>
              Partner: <strong className="text-[#e8c97a]">{getCofounderPersona(selectedCofounderId).name}</strong> · Stage: {(project?.stage || "validation").toUpperCase()}
            </span>
          </div>
        </div>
      </div>

      {showAssignmentStage && (
        <SquadAssignmentStage
          projectName={project?.name || "your startup"}
          selectedCofounderId={selectedCofounderId}
          onSelectCofounder={setSelectedCofounderId}
          assignedAgentKeys={assignedAgentKeys}
          onChangeAssignedAgents={setAssignedAgentKeys}
          autoAnimateOnMount
        />
      )}

      {officeError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{officeError}</span>
        </div>
      )}

      {/* 3D Isometric Office Floor Grid */}
      <div className="relative rounded-2xl border border-[rgba(201,168,76,0.16)] bg-[#090907]/70 p-4 sm:p-5 overflow-hidden perspective-1600">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 isometric-floor-grid opacity-30 [transform:perspective(900px)_rotateX(52deg)] origin-bottom"
        />
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {agents.map((agent) => {
            const isSelected = agent.id === activeAgent?.id;
            const deskInfo = deriveAgentDeskInfo(
              agent,
              executionLogs,
              pendingActions,
              project
            );
            const spec = resolveAssistantSpec(agent.id);
            const isAssigned = assignedAgentKeys.includes(spec.key);
            const avatarState = !agent.enabled
              ? "paused"
              : agent.status === "running"
              ? "running"
              : isAssigned
              ? "assigned"
              : "idle";

            return (
              <Tilt3DCard
                key={agent.id}
                intensity={8}
                lift={8}
                glareColor={`${agent.color}28`}
                className="rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAgentId(agent.id);
                    dispatchAssistantTakeover(agent.id);
                  }}
                  aria-pressed={isSelected}
                  className={`w-full h-full p-4 rounded-2xl border transition-all duration-300 smooth-spring cursor-pointer relative overflow-hidden flex flex-col justify-between text-left select-none ${
                    isSelected
                      ? "bg-navy-950/95 border-brand-cyan/60 shadow-glass-glow ring-1 ring-brand-cyan/40"
                      : "bg-navy-950/75 border-slate-800 hover:border-[rgba(201,168,76,0.45)]"
                  } ${!agent.enabled ? "opacity-65" : ""}`}
                >
                  {/* Desk Lighting Glow */}
                  <div
                    className="absolute -top-10 -right-10 w-24 h-24 rounded-full blur-2xl pointer-events-none opacity-30"
                    style={{ backgroundColor: agent.color }}
                  />

                  <div className="space-y-3 w-full">
                    {/* Desk Label & Status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase font-bold text-slate-400 px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/60">
                        Station #{agent.department.slice(0, 3).toUpperCase()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${deskInfo.dotClass}`} />
                        <span
                          className={`text-[10px] font-semibold capitalize ${deskInfo.textClass}`}
                        >
                          {deskInfo.statusLabel}
                        </span>
                      </div>
                    </div>

                    {/* 3D Animated Worker Avatar & Name */}
                    <div className="flex items-center gap-3 pt-1">
                      <AssistantAvatar3D
                        agentKeyOrId={agent.id}
                        size="md"
                        state={avatarState}
                        colorOverride={agent.color}
                      />
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-white line-clamp-1">
                          {agent.displayName}
                        </h4>
                        <span className="text-[10px] text-slate-400 block line-clamp-1">
                          {agent.role}
                        </span>
                        {isAssigned && (
                          <span className="text-[9px] font-mono uppercase text-[#e8c97a]">
                            Assigned · {spec.animationLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Live Thought Bubble */}
                    <div className="p-2.5 rounded-xl bg-navy-900/80 border border-slate-800 text-[11px] text-slate-300 relative">
                      <div className="text-[9px] uppercase font-bold text-brand-cyan mb-0.5 flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{agent.enabled ? "Active Focus" : "Standing By (Paused)"}</span>
                      </div>
                      <p className="line-clamp-2 leading-snug">{deskInfo.thought}</p>
                    </div>
                  </div>

                  {/* Last-Run & Schedule Footer */}
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] text-slate-400 w-full">
                    <span>Last Run:</span>
                    <span className="font-semibold text-slate-200 truncate">
                      {deskInfo.lastRunLabel}
                    </span>
                  </div>
                </button>
              </Tilt3DCard>
            );
          })}
        </div>
      </div>

      {/* Selected Agent Workstation Control Panel */}
      {activeAgent && activeDeskInfo && (
        <div className="p-4 rounded-xl bg-navy-950/90 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl p-2 rounded-xl bg-navy-900 border border-slate-800">
              {activeAgent.avatar}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white">
                  {activeAgent.displayName}&rsquo;s Desk Console
                </h4>
                <span className="text-[10px] font-mono text-slate-400">
                  ({activeAgent.model})
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {activeDeskInfo.thought}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeAgent.routines?.[0] && (
              <Button
                size="sm"
                variant="primary"
                disabled={!activeAgent.enabled || runningRoutineId === activeAgent.routines[0].id}
                onClick={() => handleRunRoutine(activeAgent.routines[0].id)}
                leftIcon={
                  runningRoutineId === activeAgent.routines[0].id ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )
                }
              >
                {!activeAgent.enabled
                  ? "Agent Paused"
                  : runningRoutineId === activeAgent.routines[0].id
                  ? "Running Routine..."
                  : `Run ${activeAgent.routines[0].name.split(" ")[0]} Routine`}
              </Button>
            )}

            <Link
              href={`/chat?agent=${encodeURIComponent(activeAgent.id)}`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Talk at Desk</span>
            </Link>
          </div>
        </div>
      )}
    </GlassCard>
  );
};
