"use client";

import { ProgressCard } from "@/components/dashboard/ProgressCard";
import { RunwayCard } from "@/components/dashboard/RunwayCard";
import { MilestoneList } from "@/components/dashboard/MilestoneList";
import { TaskList } from "@/components/dashboard/TaskList";
import { AgentStatusWidget } from "@/components/dashboard/AgentStatusWidget";
import { useStartup } from "@/context/StartupContext";

export function DashboardClient() {
  const { project, milestones } = useStartup();

  return (
    <>
      <ProgressCard project={project} />
      <RunwayCard />
      <AgentStatusWidget />
      <MilestoneList milestones={milestones} />
      <TaskList />
    </>
  );
}

export default DashboardClient;
