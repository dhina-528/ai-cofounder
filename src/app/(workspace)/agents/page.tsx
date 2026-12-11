import type { Metadata } from "next";
import { AgentsHub } from "@/components/agents/AgentsHub";

export const metadata: Metadata = {
  title: "Autonomous Agents – AI Co-Founder Standing Routines",
  description:
    "Deploy specialized autonomous AI co-founders with standing jobs: customer discovery, competitive triage, MVP scope reduction, and growth engines.",
};

export default function AgentsPage() {
  return <AgentsHub />;
}
