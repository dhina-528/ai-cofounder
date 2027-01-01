"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Ambient3DBackdrop } from "@/components/ui/Spatial3D";
import { AiKeyAndImportPanel, type ImportedProjectPayload } from "@/components/ai/AiKeyAndImportPanel";
import { AssistantAvatar3D } from "@/components/agents/AssistantAvatar3D";
import { SquadAssignmentStage } from "@/components/agents/SquadAssignmentStage";
import {
  ASSISTANT_COFOUNDERS,
  getCofounderPersona,
  loadProjectAiAssignment,
  saveProjectAiAssignment,
  type AssistantAgentKey,
} from "@/lib/cofounder-personas";
import type {
  OnboardingFormValues,
  StartupStage,
  TailoredStartupAnalysis,
} from "@/types/startup";
import { useStartup } from "@/context/StartupContext";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Rocket,
  Compass,
  Users2,
  UserCheck,
  AlertTriangle,
  ShieldAlert,
  HelpCircle,
  ListChecks,
  Gauge,
  Brain,
  Clock,
  RefreshCw,
} from "lucide-react";

const STEP_LABELS = [
  "Core Idea & Venture",
  "Market, Stage & Business Model",
  "Founder Profile & 90-Day Goal",
  "AI Analysis & Execution Matrix",
];

interface OnboardingWizardFormState {
  name: string;
  tagline: string;
  description: string;
  proposedSolution: string;
  industry: string;
  geographicMarket: string;
  targetAudience: string;
  currentStage: StartupStage;
  currentTraction: string;
  monetization: string;
  founderBackground: string;
  founderSkillsInput: string;
  availableHoursPerWeekInput: string;
  availableBudgetInput: string;
  teamSizeInput: string;
  primaryGoal90Days: string;
  biggestChallenge: string;
  websiteUrl: string;
  githubRepoUrl: string;
  demoUrl: string;
  docsUrl: string;
  analyticsUrl: string;
  monitoringHealthEndpoint: string;
  monitoringCadence: "manual" | "daily" | "realtime";
  githubAccessToken: string;
}

const INITIAL_FORM_STATE: OnboardingWizardFormState = {
  name: "",
  tagline: "",
  description: "",
  proposedSolution: "",
  industry: "",
  geographicMarket: "",
  targetAudience: "",
  currentStage: "ideation",
  currentTraction: "",
  monetization: "Monthly B2B SaaS Subscription ($99-$299/mo)",
  founderBackground: "",
  founderSkillsInput: "",
  availableHoursPerWeekInput: "",
  availableBudgetInput: "",
  teamSizeInput: "",
  primaryGoal90Days: "Acquire first 5 paid pilot customers and reach $1,000 MRR",
  biggestChallenge: "Securing customer discovery calls with busy decision makers",
  websiteUrl: "",
  githubRepoUrl: "",
  demoUrl: "",
  docsUrl: "",
  analyticsUrl: "",
  monitoringHealthEndpoint: "",
  monitoringCadence: "daily",
  githubAccessToken: "",
};

const INPUT_CLASS =
  "w-full px-4 py-2.5 text-xs sm:text-sm rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#7f7868] focus:outline-none focus:border-[#e8c97a] focus:ring-1 focus:ring-[#e8c97a]/40 transition-colors";

const LABEL_CLASS = "block text-xs font-semibold text-[#d4cfc4] mb-1.5";

function parseOptionalNonNegativeNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

function parseOptionalTeamSize(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return parsed;
}

function OnboardingWizardContent() {
  const searchParams = useSearchParams();
  const isWelcome = searchParams.get("welcome") === "1";
  const initialCofounderParam = searchParams.get("cofounder");

  const {
    analyzeAndCreateProjectFromOnboarding,
    milestones,
    tailoredAnalysis,
    activeWorkspaceId,
    isAuthenticated,
    applyImportedAiProject,
  } = useStartup();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [resultAnalysis, setResultAnalysis] =
    useState<TailoredStartupAnalysis | null>(null);
  const [submittedPayload, setSubmittedPayload] =
    useState<OnboardingFormValues | null>(null);

  const [selectedCofounderId, setSelectedCofounderId] = useState<string>(() => {
    if (initialCofounderParam) {
      return getCofounderPersona(initialCofounderParam).id;
    }
    return "jordan";
  });
  const [assignedAgentKeys, setAssignedAgentKeys] = useState<AssistantAgentKey[]>([
    "ALEX",
    "SCOUT",
    "PULSE",
    "NEXUS",
    "FINN",
    "LEGALIS",
  ]);

  useEffect(() => {
    if (initialCofounderParam) return;
    const saved = loadProjectAiAssignment();
    if (saved) {
      setSelectedCofounderId(saved.cofounderId);
      setAssignedAgentKeys(saved.assignedAgentKeys);
    }
  }, [initialCofounderParam]);

  const [formData, setFormData] =
    useState<OnboardingWizardFormState>(INITIAL_FORM_STATE);

  const activeAnalysis = resultAnalysis ?? tailoredAnalysis;

  const handleImportedAiProject = (payload: ImportedProjectPayload) => {
    const p = payload.project;
    const mappedStage: StartupStage =
      p.currentStage === "idea"
        ? "ideation"
        : p.currentStage === "launched"
        ? "launch"
        : p.currentStage === "revenue"
        ? "growth"
        : p.currentStage;

    setFormData((prev) => ({
      ...prev,
      name: p.name || prev.name,
      tagline: p.tagline || prev.tagline,
      description: p.description || prev.description,
      proposedSolution: p.proposedSolution || prev.proposedSolution,
      industry: p.industry || prev.industry,
      geographicMarket: p.geographicMarket || prev.geographicMarket,
      targetAudience: p.targetAudience || prev.targetAudience,
      currentStage: mappedStage,
      currentTraction: p.currentTraction || prev.currentTraction,
      monetization: p.monetization || prev.monetization,
      founderBackground: p.founderBackground || prev.founderBackground,
      founderSkillsInput:
        p.founderSkills && p.founderSkills.length > 0
          ? p.founderSkills.join(", ")
          : prev.founderSkillsInput,
      availableHoursPerWeekInput: p.availableHoursPerWeek
        ? String(p.availableHoursPerWeek)
        : prev.availableHoursPerWeekInput,
      availableBudgetInput:
        typeof p.availableBudget === "number"
          ? String(p.availableBudget)
          : prev.availableBudgetInput,
      teamSizeInput: p.teamSize ? String(p.teamSize) : prev.teamSizeInput,
      primaryGoal90Days: p.primaryGoal90Days || prev.primaryGoal90Days,
      biggestChallenge: p.biggestChallenge || prev.biggestChallenge,
      websiteUrl: p.projectLinks?.websiteUrl || prev.websiteUrl,
      githubRepoUrl: p.projectLinks?.githubRepoUrl || prev.githubRepoUrl,
      demoUrl: p.projectLinks?.demoUrl || prev.demoUrl,
      docsUrl: p.projectLinks?.docsUrl || prev.docsUrl,
    }));
    applyImportedAiProject(p);
  };

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, value } = e.target;
    setValidationError(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const buildOnboardingPayload = (): OnboardingFormValues => {
    const parsedSkills = formData.founderSkillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const hours = parseOptionalNonNegativeNumber(
      formData.availableHoursPerWeekInput
    );
    const budget = parseOptionalNonNegativeNumber(formData.availableBudgetInput);
    const teamSize = parseOptionalTeamSize(formData.teamSizeInput);

    return {
      name: formData.name.trim(),
      tagline: formData.tagline.trim(),
      description: formData.description.trim(),
      targetAudience: formData.targetAudience.trim(),
      monetization: formData.monetization.trim(),
      currentStage: formData.currentStage,
      primaryGoal90Days: formData.primaryGoal90Days.trim(),
      biggestChallenge: formData.biggestChallenge.trim(),
      ...(formData.proposedSolution.trim()
        ? { proposedSolution: formData.proposedSolution.trim() }
        : {}),
      ...(formData.industry.trim()
        ? { industry: formData.industry.trim() }
        : {}),
      ...(formData.geographicMarket.trim()
        ? { geographicMarket: formData.geographicMarket.trim() }
        : {}),
      ...(formData.currentTraction.trim()
        ? { currentTraction: formData.currentTraction.trim() }
        : {}),
      ...(formData.founderBackground.trim()
        ? { founderBackground: formData.founderBackground.trim() }
        : {}),
      ...(parsedSkills.length > 0 ? { founderSkills: parsedSkills } : {}),
      ...(hours !== undefined ? { availableHoursPerWeek: hours } : {}),
      ...(budget !== undefined ? { availableBudget: budget } : {}),
      ...(teamSize !== undefined ? { teamSize } : {}),
      ...(() => {
        const links = {
          ...(formData.websiteUrl.trim()
            ? { websiteUrl: formData.websiteUrl.trim() }
            : {}),
          ...(formData.githubRepoUrl.trim()
            ? { githubRepoUrl: formData.githubRepoUrl.trim() }
            : {}),
          ...(formData.demoUrl.trim()
            ? { demoUrl: formData.demoUrl.trim() }
            : {}),
          ...(formData.docsUrl.trim()
            ? { docsUrl: formData.docsUrl.trim() }
            : {}),
          ...(formData.analyticsUrl.trim()
            ? { analyticsUrl: formData.analyticsUrl.trim() }
            : {}),
          ...(formData.monitoringHealthEndpoint.trim()
            ? { monitoringHealthEndpoint: formData.monitoringHealthEndpoint.trim() }
            : {}),
          monitoringEnabled: Boolean(
            formData.websiteUrl.trim() ||
              formData.githubRepoUrl.trim() ||
              formData.demoUrl.trim() ||
              formData.monitoringHealthEndpoint.trim()
          ),
          monitoringCadence: formData.monitoringCadence,
        };
        return Object.keys(links).length > 2 ? { projectLinks: links } : {};
      })(),
      ...(formData.githubAccessToken.trim()
        ? { githubAccessToken: formData.githubAccessToken.trim() }
        : {}),
    };
  };

  const runAnalysis = async (payload: OnboardingFormValues) => {
    saveProjectAiAssignment({
      cofounderId: selectedCofounderId,
      assignedAgentKeys,
      projectName: payload.name,
      assignedAt: new Date().toISOString(),
    });
    setSubmittedPayload(payload);
    setCurrentStep(4);
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const result = await analyzeAndCreateProjectFromOnboarding(payload);
      setResultAnalysis(result.analysis);
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : "Unable to complete AI startup analysis. Please try again."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (currentStep === 1) {
      if (!formData.name.trim()) {
        setValidationError("Please enter a startup or project name.");
        return;
      }
      if (!formData.tagline.trim()) {
        setValidationError("Please enter a one-line value proposition.");
        return;
      }
      setCurrentStep(2);
      return;
    }

    if (currentStep === 2) {
      if (!formData.targetAudience.trim()) {
        setValidationError("Please enter your ideal customer profile (ICP).");
        return;
      }
      setCurrentStep(3);
      return;
    }

    if (!formData.primaryGoal90Days.trim()) {
      setValidationError("Please enter your 90-day North Star metric.");
      return;
    }

    const hoursTrimmed = formData.availableHoursPerWeekInput.trim();
    if (hoursTrimmed) {
      const parsedHours = Number(hoursTrimmed);
      if (!Number.isFinite(parsedHours) || parsedHours < 0 || parsedHours > 168) {
        setValidationError(
          "Weekly hours available must be between 0 and 168."
        );
        return;
      }
    }

    const budgetTrimmed = formData.availableBudgetInput.trim();
    if (budgetTrimmed) {
      const parsedBudget = Number(budgetTrimmed);
      if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
        setValidationError("Starting budget must be 0 or greater.");
        return;
      }
    }

    const teamTrimmed = formData.teamSizeInput.trim();
    if (teamTrimmed) {
      const parsedTeam = Number.parseInt(teamTrimmed, 10);
      if (!Number.isFinite(parsedTeam) || parsedTeam < 1) {
        setValidationError("Team size must be at least 1.");
        return;
      }
    }

    const payload = buildOnboardingPayload();
    void runAnalysis(payload);
  };

  const displayMilestones =
    milestones.length > 0
      ? milestones
      : (activeAnalysis?.milestones ?? []).map((m) => ({
          id: `m-${m.month}`,
          month: m.month,
          monthName: m.monthName,
          title: m.title,
          description: m.description,
          targetDate: `Month ${m.month}`,
          status: m.month === 1 ? ("in_progress" as const) : ("planned" as const),
          progressPercent: 0,
          keyDeliverables: m.keyDeliverables,
          metricTarget: m.metricTarget,
        }));

  return (
    <div className="min-h-screen bg-[#0d0d0b] flex flex-col relative">
      <Ambient3DBackdrop className="opacity-55" />
      <Navbar />

      <main className="flex-1 py-10 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full relative z-10">
        {/* Welcome Banner for newly registered founders */}
        {isWelcome && (
          <div
            role="status"
            className="mb-6 p-4 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.38)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_14px_40px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[#c9a84c]/30 shrink-0">
                <Rocket className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#e8c97a]">
                  Welcome to Your Founder Workspace
                </p>
                <p className="text-xs text-[#d4cfc4]">
                  Share your startup details below so our AI Co-Founder can diagnose risks, calibrate readiness, and replace your starter roadmap with a tailored 90-day plan.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard"
              className="text-xs font-medium text-[#928a79] hover:text-[#e8c97a] underline-offset-4 hover:underline whitespace-nowrap self-end sm:self-center"
            >
              Skip for now → Dashboard
            </Link>
          </div>
        )}

        {/* Stepper Header */}
        <div className="mb-8 text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.32)] text-xs text-[#e8c97a] font-semibold uppercase tracking-[0.08em]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>AI Co-Founder Diagnostic &amp; Intake</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#fbf7ef] tracking-tight">
            Structure Your Startup Execution Plan
          </h1>
          <p className="text-xs sm:text-sm text-[#928a79] max-w-xl mx-auto">
            Share your venture thesis, market traction, and founder constraints. Our AI Co-Founder constructs a realistic, dependency-ordered 90-day roadmap.
          </p>

          {/* Step Progress Dots */}
          <nav aria-label="Onboarding steps" className="pt-4">
            <ol className="flex items-center justify-center gap-2 sm:gap-3">
              {[1, 2, 3, 4].map((step) => {
                const isCurrent = currentStep === step;
                const isComplete =
                  currentStep > step ||
                  (currentStep === 4 && !isAnalyzing && Boolean(activeAnalysis) && step === 4);
                return (
                  <li
                    key={step}
                    aria-current={isCurrent ? "step" : undefined}
                    className="flex items-center gap-2 sm:gap-3"
                  >
                    <div
                      aria-label={`Step ${step} of 4: ${STEP_LABELS[step - 1]}${
                        isComplete
                          ? " (completed)"
                          : isCurrent
                          ? " (current)"
                          : ""
                      }`}
                      className={`w-8 h-8 rounded-[2px] flex items-center justify-center text-xs font-bold transition-all ${
                        isCurrent
                          ? "bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] text-[#17140c] shadow-[0_0_24px_rgba(201,168,76,0.3)]"
                          : isComplete
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                          : "bg-[#141410] text-[#928a79] border border-[rgba(201,168,76,0.16)]"
                      }`}
                    >
                      {isComplete ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <span aria-hidden="true">{step}</span>
                      )}
                      <span className="sr-only">
                        Step {step}: {STEP_LABELS[step - 1]}
                      </span>
                    </div>
                    {step < 4 && (
                      <div
                        aria-hidden="true"
                        className={`w-6 sm:w-10 h-0.5 ${
                          currentStep > step
                            ? "bg-[#c9a84c]/60"
                            : "bg-[rgba(201,168,76,0.16)]"
                        }`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        {/* Optional BYOK API Keys + Existing AI Project Importer */}
        {currentStep === 1 && (
          <div className="mb-6">
            <AiKeyAndImportPanel
              workspaceId={activeWorkspaceId}
              isAuthenticated={isAuthenticated}
              defaultOpen={false}
              defaultTab="keys"
              compactHeader
              persistImportedToWorkspace={false}
              title="Have your own AI API key or an existing AI project?"
              subtitle="Optional: Connect Gemini, OpenAI, or Claude to run live AI analysis — or import an existing ChatGPT/AI project to prefill Steps 1–3 automatically."
              onProjectImported={handleImportedAiProject}
            />
          </div>
        )}

        {/* Form Container */}
        <GlassCard
          variant="elevated"
          hasReflection
          glow="subtle"
          className="p-6 sm:p-8"
        >
          {validationError && (
            <div
              role="alert"
              className="mb-5 px-4 py-2.5 rounded-[2px] bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 font-medium"
            >
              {validationError}
            </div>
          )}

          {currentStep === 1 && (
            <form onSubmit={handleNext} noValidate className="space-y-6">
              <div className="space-y-1 border-b border-[rgba(201,168,76,0.14)] pb-4">
                <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
                  <Compass
                    className="w-4 h-4 text-[#e8c97a]"
                    aria-hidden="true"
                  />
                  <span>Step 1: Core Idea &amp; Venture</span>
                </h2>
                <p className="text-xs text-[#928a79]">
                  Define your venture name, value proposition, the painful problem, and market focus.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="startup-name" className={LABEL_CLASS}>
                    Startup or Project Name *
                  </label>
                  <input
                    id="startup-name"
                    type="text"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. LeadPulse AI, DocuFlow, DevAgent"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="startup-tagline" className={LABEL_CLASS}>
                    One-Line Value Proposition *
                  </label>
                  <input
                    id="startup-tagline"
                    type="text"
                    name="tagline"
                    required
                    value={formData.tagline}
                    onChange={handleChange}
                    placeholder="e.g. Automated SOC2 compliance auditing for seed-stage SaaS"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="startup-description" className={LABEL_CLASS}>
                    The Painful Problem You Are Solving
                  </label>
                  <textarea
                    id="startup-description"
                    name="description"
                    rows={3}
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Describe how customers currently handle this and why it causes pain..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="proposed-solution" className={LABEL_CLASS}>
                    Proposed Solution
                  </label>
                  <textarea
                    id="proposed-solution"
                    name="proposedSolution"
                    rows={2}
                    value={formData.proposedSolution}
                    onChange={handleChange}
                    placeholder="Describe your core workflow or product mechanism..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="startup-industry" className={LABEL_CLASS}>
                      Industry / Sector
                    </label>
                    <input
                      id="startup-industry"
                      type="text"
                      name="industry"
                      value={formData.industry}
                      onChange={handleChange}
                      placeholder="e.g. B2B SaaS, DevTools, Healthcare Ops"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="geographic-market" className={LABEL_CLASS}>
                      Target Geographic Market
                    </label>
                    <input
                      id="geographic-market"
                      type="text"
                      name="geographicMarket"
                      value={formData.geographicMarket}
                      onChange={handleChange}
                      placeholder="e.g. North America, EU, Global English-speaking"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between gap-3">
                {isWelcome ? (
                  <Link
                    href="/dashboard"
                    className="text-xs text-[#928a79] hover:text-[#e8c97a] transition-colors"
                  >
                    Skip for now → Dashboard
                  </Link>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  size="md"
                  variant="primary"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Continue to Target Market
                </Button>
              </div>
            </form>
          )}

          {currentStep === 2 && (
            <form onSubmit={handleNext} noValidate className="space-y-6">
              <div className="space-y-1 border-b border-[rgba(201,168,76,0.14)] pb-4">
                <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
                  <Users2
                    className="w-4 h-4 text-[#e8c97a]"
                    aria-hidden="true"
                  />
                  <span>Step 2: Market, Stage &amp; Business Model</span>
                </h2>
                <p className="text-xs text-[#928a79]">
                  Clarify who buys, what traction exists today, and how you plan to monetize.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="target-audience" className={LABEL_CLASS}>
                    Ideal Customer Profile (ICP) *
                  </label>
                  <input
                    id="target-audience"
                    type="text"
                    name="targetAudience"
                    required
                    value={formData.targetAudience}
                    onChange={handleChange}
                    placeholder="e.g. VP of Engineering at Series A B2B software companies (20-100 employees)"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="current-stage" className={LABEL_CLASS}>
                    Current Execution Stage
                  </label>
                  <select
                    id="current-stage"
                    name="currentStage"
                    value={formData.currentStage}
                    onChange={handleChange}
                    className={INPUT_CLASS}
                  >
                    <option value="ideation">
                      Ideation (Unvalidated hypothesis, zero code)
                    </option>
                    <option value="validation">
                      Validation (Talking to users, testing willingness-to-pay)
                    </option>
                    <option value="mvp">
                      MVP Build (Building clickable/functional prototype)
                    </option>
                    <option value="launch">
                      Pre-Launch (Beta ready, building waitlist)
                    </option>
                    <option value="growth">
                      Growth (Live revenue, scaling repeatable acquisition)
                    </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="current-traction" className={LABEL_CLASS}>
                    Current Traction
                  </label>
                  <textarea
                    id="current-traction"
                    name="currentTraction"
                    rows={2}
                    value={formData.currentTraction}
                    onChange={handleChange}
                    placeholder="e.g. 8 discovery interviews completed, 2 pilot LOIs, or None yet"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="monetization-model" className={LABEL_CLASS}>
                    Monetization / Pricing Model
                  </label>
                  <input
                    id="monetization-model"
                    type="text"
                    name="monetization"
                    value={formData.monetization}
                    onChange={handleChange}
                    placeholder="e.g. $199/month subscription or usage-based tier"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setValidationError(null);
                    setCurrentStep(1);
                  }}
                  leftIcon={<ArrowLeft className="w-4 h-4" />}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Continue to Goals
                </Button>
              </div>
            </form>
          )}

          {currentStep === 3 && (
            <form onSubmit={handleNext} noValidate className="space-y-6">
              <div className="space-y-1 border-b border-[rgba(201,168,76,0.14)] pb-4">
                <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
                  <UserCheck
                    className="w-4 h-4 text-[#e8c97a]"
                    aria-hidden="true"
                  />
                  <span>
                    Step 3: Founder Profile, Resources &amp; 90-Day Goal
                  </span>
                </h2>
                <p className="text-xs text-[#928a79]">
                  Calibrate the plan around your background, bandwidth, budget, and 90-day target.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="founder-background" className={LABEL_CLASS}>
                    Founder Background
                  </label>
                  <textarea
                    id="founder-background"
                    name="founderBackground"
                    rows={2}
                    value={formData.founderBackground}
                    onChange={handleChange}
                    placeholder="e.g. Former Staff Engineer in fintech; first-time B2B founder"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="founder-skills" className={LABEL_CLASS}>
                    Core Skills (comma-separated)
                  </label>
                  <input
                    id="founder-skills"
                    type="text"
                    name="founderSkillsInput"
                    value={formData.founderSkillsInput}
                    onChange={handleChange}
                    placeholder="e.g. TypeScript, System Design, Outbound Sales"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="available-hours" className={LABEL_CLASS}>
                      Weekly Hours Available
                    </label>
                    <input
                      id="available-hours"
                      type="number"
                      min={0}
                      max={168}
                      name="availableHoursPerWeekInput"
                      value={formData.availableHoursPerWeekInput}
                      onChange={handleChange}
                      placeholder="e.g. 25"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="available-budget" className={LABEL_CLASS}>
                      Starting Budget (USD)
                    </label>
                    <input
                      id="available-budget"
                      type="number"
                      min={0}
                      name="availableBudgetInput"
                      value={formData.availableBudgetInput}
                      onChange={handleChange}
                      placeholder="e.g. 2500"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="team-size" className={LABEL_CLASS}>
                      Team Size
                    </label>
                    <input
                      id="team-size"
                      type="number"
                      min={1}
                      name="teamSizeInput"
                      value={formData.teamSizeInput}
                      onChange={handleChange}
                      placeholder="e.g. 2"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="primary-goal-90-days" className={LABEL_CLASS}>
                    90-Day North Star Metric *
                  </label>
                  <input
                    id="primary-goal-90-days"
                    type="text"
                    name="primaryGoal90Days"
                    required
                    value={formData.primaryGoal90Days}
                    onChange={handleChange}
                    placeholder="e.g. 5 signed letters of intent with deposit, or 1,000 active users"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="biggest-challenge" className={LABEL_CLASS}>
                    Biggest Known Bottleneck
                  </label>
                  <input
                    id="biggest-challenge"
                    type="text"
                    name="biggestChallenge"
                    value={formData.biggestChallenge}
                    onChange={handleChange}
                    placeholder="e.g. Finding leads to interview, API integration complexity"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Project Links & Monitoring Access */}
                <div className="pt-4 mt-2 border-t border-[rgba(201,168,76,0.16)] space-y-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#e8c97a]">
                      Project Links &amp; Live Monitoring Access (Optional)
                    </h3>
                    <p className="text-[11px] text-[#928a79] mt-0.5">
                      Share your links and optional GitHub read access so AI Co-Founder can monitor uptime, commits, and shipping velocity.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="website-url" className={LABEL_CLASS}>
                        Website / Landing URL
                      </label>
                      <input
                        id="website-url"
                        type="url"
                        name="websiteUrl"
                        value={formData.websiteUrl}
                        onChange={handleChange}
                        placeholder="https://yourstartup.com"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="github-repo-url" className={LABEL_CLASS}>
                        GitHub Repository URL
                      </label>
                      <input
                        id="github-repo-url"
                        type="url"
                        name="githubRepoUrl"
                        value={formData.githubRepoUrl}
                        onChange={handleChange}
                        placeholder="https://github.com/org/repo"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="demo-url" className={LABEL_CLASS}>
                        Product / Demo URL
                      </label>
                      <input
                        id="demo-url"
                        type="url"
                        name="demoUrl"
                        value={formData.demoUrl}
                        onChange={handleChange}
                        placeholder="https://app.yourstartup.com"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="docs-url" className={LABEL_CLASS}>
                        Docs / Pitch Deck URL
                      </label>
                      <input
                        id="docs-url"
                        type="url"
                        name="docsUrl"
                        value={formData.docsUrl}
                        onChange={handleChange}
                        placeholder="https://notion.so/..."
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="health-endpoint-url" className={LABEL_CLASS}>
                        Monitoring Health Endpoint
                      </label>
                      <input
                        id="health-endpoint-url"
                        type="url"
                        name="monitoringHealthEndpoint"
                        value={formData.monitoringHealthEndpoint}
                        onChange={handleChange}
                        placeholder="https://api.yourstartup.com/health"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="github-access-token" className={LABEL_CLASS}>
                        GitHub Access Token (Encrypted)
                      </label>
                      <input
                        id="github-access-token"
                        type="password"
                        name="githubAccessToken"
                        value={formData.githubAccessToken}
                        onChange={handleChange}
                        placeholder="ghp_... (optional for private repo)"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* AI Co-Founder & Assistant Squad Assignment */}
                <div className="pt-4 mt-2 border-t border-[rgba(201,168,76,0.16)] space-y-3">
                  <SquadAssignmentStage
                    projectName={formData.name.trim() || "your venture"}
                    selectedCofounderId={selectedCofounderId}
                    onSelectCofounder={setSelectedCofounderId}
                    assignedAgentKeys={assignedAgentKeys}
                    onChangeAssignedAgents={setAssignedAgentKeys}
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setValidationError(null);
                    setCurrentStep(2);
                  }}
                  leftIcon={<ArrowLeft className="w-4 h-4" />}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="glow"
                  leftIcon={<Sparkles className="w-4 h-4" />}
                  rightIcon={<Rocket className="w-4 h-4" />}
                >
                  Synthesize 90-Day Plan
                </Button>
              </div>
            </form>
          )}

          {currentStep === 4 && isAnalyzing && (
            <div
              role="status"
              aria-live="polite"
              className="py-12 px-4 text-center space-y-6"
            >
              <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#c9a84c]/25 animate-ping" />
                <div className="w-14 h-14 rounded-[2px] bg-[#1a1a15] border border-[#e8c97a]/50 flex items-center justify-center text-[#e8c97a] shadow-[0_0_28px_rgba(201,168,76,0.25)]">
                  <Brain className="w-7 h-7 animate-pulse" aria-hidden="true" />
                </div>
              </div>

              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="text-xl font-extrabold text-[#fbf7ef]">
                  Analyzing your startup with AI Co-Founder...
                </h2>
                <p className="text-xs sm:text-sm text-[#928a79]">
                  Calibrating readiness against traction evidence, surfacing unverified assumptions, and sequencing your 30-60-90 day execution matrix for{" "}
                  <span className="text-[#e8c97a] font-semibold">
                    {formData.name || "your venture"}
                  </span>
                  .
                </p>
              </div>

              <div className="max-w-sm mx-auto grid grid-cols-3 gap-2 text-[11px] text-[#928a79]">
                <div className="p-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] animate-pulse">
                  Diagnosing Risks
                </div>
                <div className="p-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] animate-pulse">
                  Mapping 90 Days
                </div>
                <div className="p-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] animate-pulse">
                  Queueing Tasks
                </div>
              </div>

              {/* Live 3D Per-Assistant Animation while calibrating project */}
              <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                {ASSISTANT_COFOUNDERS.filter((spec) =>
                  assignedAgentKeys.includes(spec.key)
                ).map((spec, idx) => (
                  <div
                    key={spec.key}
                    className="flex flex-col items-center gap-1.5 animate-deploy-pop"
                    style={{ animationDelay: `${idx * 120}ms` }}
                  >
                    <AssistantAvatar3D
                      agentKeyOrId={spec.key}
                      size="md"
                      state="deploying"
                    />
                    <span className="text-[10px] font-mono text-[#e8c97a]">
                      {spec.displayName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {currentStep === 4 && !isAnalyzing && analysisError && (
            <div className="py-8 space-y-5 text-center">
              <div
                role="alert"
                className="max-w-lg mx-auto p-4 rounded-[2px] bg-rose-950/30 border border-rose-500/40 text-xs sm:text-sm text-rose-200 space-y-1"
              >
                <p className="font-bold">AI Startup Analysis Failed</p>
                <p>{analysisError}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setAnalysisError(null);
                    setCurrentStep(3);
                  }}
                  leftIcon={<ArrowLeft className="w-4 h-4" />}
                >
                  Back to Edit Details
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    if (submittedPayload) {
                      void runAnalysis(submittedPayload);
                    }
                  }}
                  leftIcon={<RefreshCw className="w-4 h-4" />}
                >
                  Retry AI Analysis
                </Button>
              </div>
            </div>
          )}

          {currentStep === 4 && !isAnalyzing && !analysisError && activeAnalysis && (
            <div className="space-y-6">
              {/* Completion Header + Provider Badge */}
              <div className="text-center space-y-3 pb-5 border-b border-[rgba(201,168,76,0.18)]">
                <div className="w-12 h-12 rounded-[2px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[10px] font-bold uppercase tracking-[0.1em] border ${
                      activeAnalysis.mode === "live"
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                        : "bg-[#c9a84c]/15 text-[#e8c97a] border-[#c9a84c]/35"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {activeAnalysis.mode === "live"
                        ? `live · Gemini (${activeAnalysis.provider})`
                        : `fallback · ${activeAnalysis.provider}`}
                    </span>
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#fbf7ef]">
                  90-Day Execution Matrix Synthesized!
                </h2>
                <p className="text-xs sm:text-sm text-[#d4cfc4]">
                  Tailored AI diagnostic &amp; roadmap generated for{" "}
                  <strong className="text-[#e8c97a]">
                    {formData.name || "Your Startup"}
                  </strong>
                </p>
              </div>

              {/* Calibrated Readiness Score + Executive Diagnosis */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#e8c97a] flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Calibrated Readiness Score</span>
                    </span>
                    <span className="text-lg font-mono font-bold text-[#fbf7ef]">
                      {activeAnalysis.calibratedReadinessScore}/100
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-[1px] bg-[#1a1a15] overflow-hidden">
                    <div
                      className="h-2 bg-gradient-to-r from-[#7a6330] via-[#c9a84c] to-[#e8c97a]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, activeAnalysis.calibratedReadinessScore)
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#928a79]">
                    <span className="font-semibold text-[#d4cfc4]">
                      Stage Assessment:{" "}
                    </span>
                    {activeAnalysis.recommendedStageAssessment}
                  </p>
                </div>

                <div className="lg:col-span-2 p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#e8c97a]">
                    Executive Diagnosis
                  </span>
                  <p className="text-xs sm:text-sm text-[#f5f0e8] leading-relaxed">
                    {activeAnalysis.executiveDiagnosis}
                  </p>
                  <div className="pt-2 border-t border-[rgba(201,168,76,0.12)] text-xs text-[#d4cfc4]">
                    <span className="font-semibold text-[#e8c97a]">
                      Week 1 Target:{" "}
                    </span>
                    {activeAnalysis.weeklyGoal}
                  </div>
                </div>
              </div>

              {/* Post-Assignment 3D Animation Stage for Each Assigned Assistant Co-Founder AI */}
              <SquadAssignmentStage
                projectName={formData.name.trim() || "Your Startup"}
                selectedCofounderId={selectedCofounderId}
                onSelectCofounder={setSelectedCofounderId}
                assignedAgentKeys={assignedAgentKeys}
                onChangeAssignedAgents={setAssignedAgentKeys}
                autoAnimateOnMount
                showAssignmentControls={false}
              />

              {/* Strengths & Key Risks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-emerald-500/25 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Strengths</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAnalysis.strengths.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-[#d4cfc4] flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 mt-1.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-rose-500/25 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Key Risks</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAnalysis.keyRisks.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-[#d4cfc4] flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0 mt-1.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Unverified Assumptions & Evidence Gaps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-amber-500/25 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-amber-300 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unverified Assumptions</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAnalysis.unverifiedAssumptions.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-[#d4cfc4] flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[#e8c97a] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Evidence Gaps</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAnalysis.evidenceGaps.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-[#d4cfc4] flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#c9a84c] shrink-0 mt-1.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Tailored 30-60-90 Day Milestones */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[#e8c97a]">
                  Tailored 30-60-90 Day Milestones
                </h3>
                <div className="space-y-3">
                  {displayMilestones.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.18)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#e8c97a] uppercase tracking-wider">
                          Month {m.month} · {m.monthName}
                        </span>
                        <span className="text-[10px] text-[#928a79]">
                          Due {m.targetDate}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#fbf7ef]">
                        {m.title}
                      </h4>
                      <p className="text-xs text-[#d4cfc4]">{m.description}</p>
                      {m.metricTarget && (
                        <p className="text-[11px] text-[#e8c97a]">
                          <span className="font-semibold">Target Metric: </span>
                          {m.metricTarget}
                        </p>
                      )}
                      <div className="pt-1.5">
                        <span className="text-[10px] font-semibold text-[#928a79] uppercase block mb-1">
                          Key Deliverables:
                        </span>
                        <ul className="space-y-1">
                          {m.keyDeliverables.map((item) => (
                            <li
                              key={item}
                              className="text-xs text-[#d4cfc4] flex items-center gap-1.5"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-[#c9a84c] shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Initial Action Queue Preview */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[#e8c97a] flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Initial Action Queue ({activeAnalysis.tasks.length} Tasks)</span>
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeAnalysis.tasks.map((task) => (
                    <div
                      key={task.tempId}
                      className="p-3.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[#c9a84c]/25">
                          {task.priority} · {task.category}
                        </span>
                        <span className="text-[10px] text-[#928a79] flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {task.dueDate} · {task.estimatedHours}h
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-[#fbf7ef]">
                        {task.title}
                      </h4>
                      {task.aiCoFounderTip && (
                        <p className="text-[11px] text-[#928a79]">
                          <span className="text-[#e8c97a] font-semibold">
                            Tip:{" "}
                          </span>
                          {task.aiCoFounderTip}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Action CTAs */}
              <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/dashboard"
                  className={buttonVariants({
                    variant: "primary",
                    size: "lg",
                    className: "w-full sm:w-auto",
                  })}
                >
                  Go to Founder Dashboard
                </Link>
                <Link
                  href="/intelligence"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "w-full sm:w-auto",
                  })}
                >
                  Open Intelligence
                </Link>
                <Link
                  href="/chat"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "lg",
                    className: "w-full sm:w-auto",
                  })}
                >
                  Debate Strategy with AI Co-Founder
                </Link>
              </div>
            </div>
          )}
        </GlassCard>
      </main>

      <Footer />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0d0d0b] flex items-center justify-center text-xs text-[#928a79]">
          Loading startup intake...
        </div>
      }
    >
      <OnboardingWizardContent />
    </Suspense>
  );
}
