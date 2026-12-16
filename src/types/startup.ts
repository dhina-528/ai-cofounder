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

export interface ProjectLinks {
  websiteUrl?: string;
  githubRepoUrl?: string;
  demoUrl?: string;
  docsUrl?: string;
  analyticsUrl?: string;
  socialUrl?: string;
  monitoringHealthEndpoint?: string;
  monitoringEnabled?: boolean;
  monitoringCadence?: 'manual' | 'daily' | 'realtime';
  hasGithubAccessToken?: boolean;
  hasMonitoringApiKey?: boolean;
}

export interface ProjectWebsiteCheck {
  url: string;
  reachable: boolean;
  statusCode?: number;
  latencyMs?: number;
  title?: string;
  error?: string;
}

export interface ProjectGithubCheck {
  repo: string;
  reachable: boolean;
  defaultBranch?: string;
  stars?: number;
  openIssues?: number;
  pushedAt?: string;
  latestCommitMessage?: string;
  privateRepo?: boolean;
  error?: string;
}

export interface ProjectHealthEndpointCheck {
  url: string;
  reachable: boolean;
  statusCode?: number;
  latencyMs?: number;
  error?: string;
}

export interface ProjectMonitoringSnapshot {
  checkedAt: string;
  overallStatus: 'healthy' | 'degraded' | 'unconfigured';
  website?: ProjectWebsiteCheck;
  github?: ProjectGithubCheck;
  healthEndpoint?: ProjectHealthEndpointCheck;
  summary: string;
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
  projectLinks?: ProjectLinks;
  monitoringSnapshot?: ProjectMonitoringSnapshot | null;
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
  projectLinks?: ProjectLinks;
  githubAccessToken?: string;
  monitoringApiKey?: string;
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
