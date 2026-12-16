import type { TaskCategory, TaskPriority } from './task';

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
  proposedSolution?: string;
  industry?: string;
  geographicMarket?: string;
  currentTraction?: string;
  teamSize?: number;
  founderBackground?: string;
  founderSkills?: string[];
  availableHoursPerWeek?: number;
  availableBudget?: number;
  supportAreas?: string;
}

export interface TailoredMilestonePlan {
  month: 1 | 2 | 3;
  monthName: string;
  title: string;
  description: string;
  metricTarget: string;
  keyDeliverables: string[];
}

export interface TailoredTaskPlan {
  tempId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: TaskCategory;
  milestoneMonth: 1 | 2 | 3;
  dueDate: string;
  estimatedHours: number;
  dependsOnTempIds: string[];
  aiCoFounderTip: string;
}

export interface TailoredBlockerPlan {
  title: string;
  severity: 'low' | 'medium' | 'high';
  suggestedAction: string;
}

export interface TailoredPricingTier {
  name: string;
  price: string;
  features: string;
}

export interface TailoredOrgKnowledge {
  companyIdentity: string;
  brandVoice: string;
  valueProposition: string;
  targetICP: string;
  elevatorPitch: string;
  pricingTiers: TailoredPricingTier[];
}

export interface TailoredCompetitorHypothesis {
  name: string;
  weakness: string;
  ourAdvantage: string;
}

export interface TailoredStartupAnalysis {
  executiveDiagnosis: string;
  calibratedReadinessScore: number;
  recommendedStageAssessment: string;
  strengths: string[];
  keyRisks: string[];
  unverifiedAssumptions: string[];
  evidenceGaps: string[];
  weeklyGoal: string;
  milestones: TailoredMilestonePlan[];
  tasks: TailoredTaskPlan[];
  blockers: TailoredBlockerPlan[];
  orgKnowledge: TailoredOrgKnowledge;
  competitorHypotheses: TailoredCompetitorHypothesis[];
  mode: 'live' | 'fallback';
  provider: string;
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
