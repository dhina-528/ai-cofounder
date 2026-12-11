import type { Metadata } from "next";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const metadata: Metadata = {
  title: "Founder Execution Dashboard – AI Co-Founder",
  description:
    "Track startup readiness, customer discovery metrics, active blockers, autonomous agent routines, and weekly sprint tasks.",
};

export default function DashboardPage() {
  return <DashboardClient />;
}
