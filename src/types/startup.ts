export type StartupStage = 'ideation' | 'validation' | 'mvp' | 'launch' | 'growth';

export interface StartupFinancials {
  cashOnHand: number;
  monthlyBurn: number;
  monthlyRevenue: number;
  monthlyGrowthPercent: number;
}

export interface Blocker {
  id: string;
  title: string;
  severity: 'low' | 'medium' | 'high';
  suggestedAction: string;
  resolved?: boolean;
}

export interface StartupProject {
  id: string;
  name: string;
  tagline: string;
  description?: string;
  targetMarket: string;
  stage: StartupStage;
  progressPercent: number;
  readinessScore: number;
  currentWeeklyGoal: string;
  createdAt: string;
  updatedAt: string;
  founder: {
    name: string;
    role: string;
    avatarUrl?: string;
  };
  metrics: {
    interviewsCompleted: number;
    waitlistCount: number;
    mvpProgress: number;
    tasksRemainingThisWeek: number;
  };
  financials?: StartupFinancials;
  blockers: Blocker[];
}

export interface OnboardingFormValues {
  name: string;
  tagline: string;
  description: string;
  targetAudience: string;
  monetization: string;
  currentStage: StartupStage;
  primaryGoal90Days: string;
  biggestChallenge: string;
}

export interface StartupIntelligenceReport {
  swot: {
    strengths: string[];
    weaknesses: string[];
    opportunities: string[];
    threats: string[];
  };
  marketPositioning: string;
  pricingStrategy: string;
  riskOpportunityMatrix: Array<{
    item: string;
    type: "risk" | "opportunity";
    severity: "low" | "medium" | "high";
    mitigationOrAction: string;
  }>;
  generatedAt: string;
  mode: "live" | "fallback";
  provider: string;
}
