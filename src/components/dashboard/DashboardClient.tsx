"use client";

import { ProgressCard } from "@/components/dashboard/ProgressCard";
import { ProjectMonitorCard } from "@/components/dashboard/ProjectMonitorCard";
import { RunwayCard } from "@/components/dashboard/RunwayCard";
import { MilestoneList } from "@/components/dashboard/MilestoneList";
import { TaskList } from "@/components/dashboard/TaskList";
import { AgentStatusWidget } from "@/components/dashboard/AgentStatusWidget";
import { useStartup } from "@/context/StartupContext";

export function DashboardClient() {
  const { project, milestones } = useStartup();

  return (
    <>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "0ms", animationFillMode: "both" }}
      >
        <ProgressCard project={project} />
      </div>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "55ms", animationFillMode: "both" }}
      >
        <ProjectMonitorCard />
      </div>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "110ms", animationFillMode: "both" }}
      >
        <RunwayCard />
      </div>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "165ms", animationFillMode: "both" }}
      >
        <AgentStatusWidget />
      </div>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "220ms", animationFillMode: "both" }}
      >
        <MilestoneList milestones={milestones} />
      </div>
      <div
        className="animate-fade-in motion-reduce:animate-none"
        style={{ animationDelay: "275ms", animationFillMode: "both" }}
      >
        <TaskList />
      </div>
    </>
  );
}

export default DashboardClient;
