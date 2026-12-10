import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { RoadmapView } from "@/components/planner/RoadmapView";

export const metadata: Metadata = {
  title: "90-Day Execution Roadmap – AI Co-Founder",
  description:
    "Track 90-day validation, MVP, and launch milestones with interactive deliverables, tasks, and investor-ready exports.",
};

export default function PlannerPage() {
  return (
    <div className="min-h-screen bg-navy-950 flex flex-col">
      <Navbar />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Sidebar */}
        <DashboardSidebar />

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-8 overflow-y-auto max-w-full">
          <RoadmapView />
        </main>
      </div>

      <Footer />
    </div>
  );
}
