import { Milestone } from "@/types/milestone";
import { OnboardingFormValues } from "@/types/startup";

export function generateRoadmapFromOnboarding(values: OnboardingFormValues): Milestone[] {
  const startupName = values.name.trim() || "My New Startup";
  const targetAudience = values.targetAudience.trim() || "target buyers";
  const biggestChallenge = values.biggestChallenge.trim() || "primary operational bottleneck";
  const tagline = values.tagline.trim() || "core value proposition";
  const now = Date.now();

  return [
    {
      id: "m-1",
      month: 1,
      monthName: "Month 1: Problem & Customer Validation",
      title: `Validate Problem Space for ${startupName}`,
      description: `Conduct 15 customer discovery interviews with ${targetAudience} and confirm willingness-to-pay.`,
      targetDate: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      status: "in_progress",
      progressPercent: 0,
      metricTarget: "15 customer interviews completed, 100+ qualified waitlist signups",
      keyDeliverables: [
        `Buyer persona & pain point teardown for ${targetAudience}`,
        `Landing page with waitlist funnel testing: "${tagline}"`,
        `Customer interview synthesis ledger addressing: ${biggestChallenge}`,
      ],
    },
    {
      id: "m-2",
      month: 2,
      monthName: "Month 2: Interactive MVP & Closed Beta",
      title: `Deploy Functional MVP to 5 Pilot Users`,
      description: `Deliver core solution addressing: ${biggestChallenge}.`,
      targetDate: new Date(now + 60 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      status: "planned",
      progressPercent: 0,
      metricTarget: "5 active beta pilot teams providing weekly usage data",
      keyDeliverables: [
        "Interactive core workflow prototype solving primary user task",
        "Usage telemetry & automated feedback capture",
        "Weekly founder-led user walkthrough sessions",
      ],
    },
    {
      id: "m-3",
      month: 3,
      monthName: "Month 3: Commercial Validation & Public Launch",
      title: `Commercial Rollout & Target: ${values.primaryGoal90Days.trim() || "Paid Customers"}`,
      description: `Implement monetization through ${values.monetization.trim() || "subscription model"} and drive public launch.`,
      targetDate: new Date(now + 90 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      status: "planned",
      progressPercent: 0,
      metricTarget: values.primaryGoal90Days.trim() || "Convert initial paid design partners",
      keyDeliverables: [
        "Billing infrastructure & self-serve checkout flow",
        "Public launch distribution (Product Hunt, LinkedIn, Communities)",
        "Customer retention & referral tracking system",
      ],
    },
  ];
}
