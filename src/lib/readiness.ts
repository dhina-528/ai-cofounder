import type { Artifact } from "@/types/artifact";
import type { StartupFinancials, StartupProject } from "@/types/startup";
import type { Task } from "@/types/task";

export interface EvidencePillar {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  evidence: string;
}

export interface EvidenceReadinessReport {
  totalScore: number;
  confidenceLabel: "Early Hypothesis" | "Emerging Signal" | "Validated Wedge" | "Investor Ready";
  pillars: EvidencePillar[];
}

export function computeEvidenceReadiness(
  project: StartupProject,
  tasks: Task[],
  artifacts: Artifact[] = []
): EvidenceReadinessReport {
  const interviews = project.metrics.interviewsCompleted || 0;
  const waitlist = project.metrics.waitlistCount || 0;
  const mvpProgress = project.metrics.mvpProgress || 0;
  const mrr = project.financials?.monthlyRevenue ?? 0;

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const taskRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;

  // 1. Customer Discovery Evidence (0-25)
  const discoveryScore = Math.min(25, Math.round((interviews / 15) * 25));
  // 2. MVP Single-Loop Proof (0-25)
  const mvpScore = Math.min(25, Math.round((mvpProgress / 100) * 25));
  // 3. Waitlist & Distribution Signal (0-20)
  const tractionScore = Math.min(20, Math.round((waitlist / 250) * 20));
  // 4. Pilot Revenue & Commercial Proof (0-15)
  const commercialScore =
    mrr >= 1000 ? 15 : mrr > 0 ? Math.min(12, Math.max(6, Math.round((mrr / 1000) * 15))) : Math.min(5, artifacts.length);
  // 5. Sprint Execution Velocity (0-15)
  const velocityScore = Math.min(15, Math.round(taskRatio * 15));

  const totalScore = Math.min(
    100,
    Math.max(10, discoveryScore + mvpScore + tractionScore + commercialScore + velocityScore)
  );

  const confidenceLabel: EvidenceReadinessReport["confidenceLabel"] =
    totalScore >= 80
      ? "Investor Ready"
      : totalScore >= 60
      ? "Validated Wedge"
      : totalScore >= 35
      ? "Emerging Signal"
      : "Early Hypothesis";

  return {
    totalScore,
    confidenceLabel,
    pillars: [
      {
        id: "discovery",
        label: "Mom-Test Discovery",
        score: discoveryScore,
        maxScore: 25,
        evidence: `${interviews}/15 interviews logged`,
      },
      {
        id: "mvp",
        label: "MVP Core Loop",
        score: mvpScore,
        maxScore: 25,
        evidence: `${mvpProgress}% loop readiness`,
      },
      {
        id: "traction",
        label: "Waitlist & Outbound",
        score: tractionScore,
        maxScore: 20,
        evidence: `${waitlist} qualified signups`,
      },
      {
        id: "commercial",
        label: "Revenue / Proof Artifacts",
        score: commercialScore,
        maxScore: 15,
        evidence: mrr > 0 ? `$${mrr.toLocaleString()}/mo MRR` : `${artifacts.length} artifacts verified`,
      },
      {
        id: "velocity",
        label: "Sprint Discipline",
        score: velocityScore,
        maxScore: 15,
        evidence: `${completedTasks}/${totalTasks} tasks shipped`,
      },
    ],
  };
}

export interface RunwayDiagnosis {
  netMonthlyBurn: number;
  runwayMonths: number | null;
  status: "Default Alive" | "Healthy Runway" | "Watch Burn" | "Critical";
  monthsToBreakeven: number | null;
}

export function computeRunwayDiagnosis(financials: StartupFinancials): RunwayDiagnosis {
  const cash = Math.max(0, financials.cashOnHand || 0);
  const burn = Math.max(0, financials.monthlyBurn || 0);
  const rev = Math.max(0, financials.monthlyRevenue || 0);
  const growth = Math.max(0, financials.monthlyGrowthPercent || 0) / 100;

  const netBurn = burn - rev;

  if (netBurn <= 0) {
    return {
      netMonthlyBurn: netBurn,
      runwayMonths: null,
      status: "Default Alive",
      monthsToBreakeven: 0,
    };
  }

  const runwayMonths = Math.round((cash / netBurn) * 10) / 10;

  // Estimate months to breakeven if revenue grows monotonically
  let monthsToBreakeven: number | null = null;
  if (rev > 0 && growth > 0) {
    let simRev = rev;
    let simCash = cash;
    for (let m = 1; m <= 60; m++) {
      simRev = simRev * (1 + growth);
      simCash -= Math.max(0, burn - simRev);
      if (simRev >= burn) {
        monthsToBreakeven = simCash >= 0 ? m : null;
        break;
      }
      if (simCash < 0) break;
    }
  }

  const status: RunwayDiagnosis["status"] =
    monthsToBreakeven !== null
      ? "Default Alive"
      : runwayMonths >= 12
      ? "Healthy Runway"
      : runwayMonths >= 6
      ? "Watch Burn"
      : "Critical";

  return {
    netMonthlyBurn: netBurn,
    runwayMonths,
    status,
    monthsToBreakeven,
  };
}
