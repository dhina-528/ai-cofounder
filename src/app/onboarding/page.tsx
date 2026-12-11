"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Sparkles, AlertCircle } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface QuestionStep {
  id: string;
  aiPrompt: string;
  helper: string;
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: "text" | "textarea" | "number" | "select";
    options?: string[];
    required?: boolean;
  }>;
}

const STEPS: QuestionStep[] = [
  {
    id: "idea",
    aiPrompt: "Let's start with the core spark. What are you building and what problem does it solve?",
    helper: "I'll use this to tailor your 90-day roadmap, market research, and agent instructions.",
    fields: [
      { key: "name", label: "Startup Name", placeholder: "e.g., NovaFlow AI", required: true },
      { key: "tagline", label: "One-line Tagline", placeholder: "e.g., Automated treasury ops for seed startups" },
      {
        key: "idea",
        label: "Startup Idea & Solution",
        placeholder: "Describe what your product does and how it works...",
        type: "textarea",
        required: true,
      },
      {
        key: "problemStatement",
        label: "Core Problem Being Solved",
        placeholder: "What painful bottleneck do customers face today?",
        type: "textarea",
      },
    ],
  },
  {
    id: "market",
    aiPrompt: "Who is your ideal customer and how will you reach and monetize them?",
    helper: "SCOUT and PULSE will calibrate discovery scripts and GTM channels from this.",
    fields: [
      { key: "industry", label: "Industry / Category", placeholder: "e.g., B2B SaaS, FinTech, HealthTech" },
      { key: "targetCustomers", label: "Target Customers", placeholder: "e.g., Seed-stage SaaS founders & CFOs" },
      { key: "geographicMarket", label: "Geographic Market", placeholder: "e.g., North America, EU, Global" },
      { key: "businessModel", label: "Business Model", placeholder: "e.g., B2B SaaS Subscription ($99/mo)" },
      {
        key: "stage",
        label: "Current Stage",
        placeholder: "Select stage",
        type: "select",
        options: ["idea", "discovery", "validation", "pre_mvp", "mvp", "beta", "launch", "growth"],
      },
    ],
  },
  {
    id: "founder",
    aiPrompt: "Tell me about you and your constraints so we plan realistically.",
    helper: "ALEX and FINN will size your weekly sprint load and runway recommendations accordingly.",
    fields: [
      { key: "skills", label: "Founder Skills (comma-separated)", placeholder: "e.g., TypeScript, Product, Sales" },
      { key: "availableHoursPerWeek", label: "Hours Available / Week", placeholder: "e.g., 35", type: "number" },
      { key: "availableBudget", label: "Available Starting Budget (USD)", placeholder: "e.g., 5000", type: "number" },
      { key: "teamSize", label: "Team Size", placeholder: "e.g., 1", type: "number" },
      { key: "revenueGoals", label: "90-Day Goal", placeholder: "e.g., 10 paying design partners" },
      {
        key: "majorChallenges",
        label: "Biggest Challenges & Constraints",
        placeholder: "What is blocking you right now?",
        type: "textarea",
      },
    ],
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { activeWorkspaceId, refreshAuth } = useAuth();
  const [stepIdx, setStepIdx] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({
    stage: "idea",
    teamSize: "1",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const step = STEPS[stepIdx];

  const handleChange = (key: string, val: string) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (stepIdx < STEPS.length - 1) {
      setStepIdx((i) => i + 1);
      return;
    }

    if (!activeWorkspaceId) return;
    setSubmitting(true);
    try {
      const payload = {
        name: values.name,
        tagline: values.tagline || undefined,
        idea: values.idea,
        problemStatement: values.problemStatement || undefined,
        industry: values.industry || undefined,
        targetCustomers: values.targetCustomers || undefined,
        geographicMarket: values.geographicMarket || undefined,
        businessModel: values.businessModel || undefined,
        stage: values.stage || "idea",
        skills: values.skills
          ? values.skills.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
        availableHoursPerWeek: values.availableHoursPerWeek
          ? Number(values.availableHoursPerWeek)
          : undefined,
        availableBudget: values.availableBudget
          ? Number(values.availableBudget)
          : undefined,
        teamSize: values.teamSize ? Math.max(1, Number(values.teamSize)) : 1,
        revenueGoals: values.revenueGoals || undefined,
        majorChallenges: values.majorChallenges || undefined,
      };

      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/onboarding`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save onboarding.");
        setSubmitting(false);
        return;
      }
      await refreshAuth();
      router.push("/dashboard");
    } catch {
      setError("Network error while saving onboarding.");
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceShell
      title="Conversational Founder Onboarding"
      subtitle="Build your persistent Startup Context, Founder Profile, and initial 90-day roadmap."
    >
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-6">
          {STEPS.map((s, i) => (
            <div
              key={s.id}
              className={`flex-1 h-1.5 rounded-full transition-all ${
                i <= stepIdx ? "bg-gradient-to-r from-brand-cyan to-brand-violet" : "bg-slate-800"
              }`}
            />
          ))}
        </div>

        <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-6 md:p-8 shadow-glass">
          <div className="flex items-start gap-3 mb-6 p-4 rounded-xl bg-navy-950/80 border border-brand-cyan/20">
            <div className="w-8 h-8 rounded-lg bg-brand-cyan/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-brand-cyan" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">{step.aiPrompt}</p>
              <p className="text-xs text-slate-400 mt-1">{step.helper}</p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleNext} className="space-y-4">
            {step.fields.map((f) => (
              <div key={f.key}>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {f.label} {f.required && <span className="text-brand-cyan">*</span>}
                </label>
                {f.type === "textarea" ? (
                  <textarea
                    rows={3}
                    required={f.required}
                    value={values[f.key] || ""}
                    onChange={(e) => handleChange(f.key, e.target.value)}
                    placeholder={f.placeholder}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
                  />
                ) : f.type === "select" ? (
                  <select
                    value={values[f.key] || "idea"}
                    onChange={(e) => handleChange(f.key, e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-cyan"
                  >
                    {f.options?.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt.replace("_", " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.type || "text"}
                    required={f.required}
                    value={values[f.key] || ""}
                    onChange={(e) => handleChange(f.key, e.target.value)}
                    placeholder={f.placeholder}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
                  />
                )}
              </div>
            ))}

            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              <button
                type="button"
                disabled={stepIdx === 0 || submitting}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white disabled:opacity-30"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                {stepIdx < STEPS.length - 1 ? (
                  <>
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submitting ? "Generating Roadmap..." : "Complete Setup & Generate Roadmap"}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </WorkspaceShell>
  );
}
