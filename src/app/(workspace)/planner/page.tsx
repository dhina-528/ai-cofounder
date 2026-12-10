import type { Metadata } from "next";
import { RoadmapView } from "@/components/planner/RoadmapView";

export const metadata: Metadata = {
  title: "90-Day Execution Roadmap – AI Co-Founder",
  description:
    "Track 90-day validation, MVP, and launch milestones with interactive deliverables, tasks, and investor-ready exports.",
};

export default function PlannerPage() {
  return <RoadmapView />;
}
