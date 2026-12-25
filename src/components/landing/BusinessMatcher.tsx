"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Tilt3DCard, Reveal3D } from "@/components/ui/Spatial3D";

const TOOLS = [
  "Linear",
  "Jira",
  "Figma",
  "Sentry",
  "PostHog",
  "Mixpanel",
  "Supabase",
  "Stripe",
  "HubSpot",
  "Slack",
  "Notion",
  "Salesforce",
  "Gmail",
  "LinkedIn",
  "X",
];

const BUSINESS_CATALOG = [
  { name: "AI Discoverability & Visibility SaaS", category: "Tech", keywords: "ai startup saas software" },
  { name: "B2B Vertical SaaS", category: "Tech", keywords: "b2b saas startup software" },
  { name: "Niche Two-Sided Marketplace", category: "Marketplaces", keywords: "marketplace platform" },
  { name: "Online Cohort & Course Studio", category: "Education & EdTech", keywords: "online course cohort education" },
  { name: "Social Impact & Arts Nonprofit", category: "Nonprofit", keywords: "nonprofit charity impact" },
  { name: "DTC Skincare & Beauty Brand", category: "E-Commerce", keywords: "ecommerce dtc skincare beauty" },
  { name: "AI Transformation Consulting", category: "Service Business", keywords: "ai consulting agency service" },
  { name: "Boutique Hospitality & Food Concept", category: "Food & Hospitality", keywords: "food restaurant hospitality" },
  { name: "FinTech Treasury & Billing Platform", category: "Finance & FinTech", keywords: "fintech finance billing" },
];

const CHIPS = ["AI startup", "marketplace", "online course", "nonprofit"];

export const IntegrationsMarquee: React.FC = () => {
  return (
    <section className="py-12 border-b border-[rgba(201,168,76,0.14)] bg-[#0d0d0b]/60 overflow-hidden">
      <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#928a79] text-center mb-7 px-5 animate-card-enter motion-reduce:animate-none">
        Works with 60+ tools you already use
      </p>
      <div className="mask-edges marquee-pause overflow-hidden">
        <div className="flex w-max animate-marquee-slow motion-reduce:animate-none">
          <div className="flex items-center">
            {TOOLS.map((tool, i) => (
              <div
                key={`primary-${tool}-${i}`}
                className="mx-6 sm:mx-10 flex items-center gap-2.5 text-sm sm:text-base font-sans font-medium text-[#d4cfc4]/75 hover:text-[#e8c97a] transition-colors duration-300 smooth-spring whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#c9a84c]/50" />
                <span>{tool}</span>
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="flex items-center">
            {TOOLS.map((tool, i) => (
              <div
                key={`clone-${tool}-${i}`}
                className="mx-6 sm:mx-10 flex items-center gap-2.5 text-sm sm:text-base font-sans font-medium text-[#d4cfc4]/75 hover:text-[#e8c97a] transition-colors duration-300 smooth-spring whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#c9a84c]/50" />
                <span>{tool}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export const BusinessMatcher: React.FC = () => {
  const [query, setQuery] = useState("AI startup");
  const [stage, setStage] = useState<"starting" | "operating">("starting");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BUSINESS_CATALOG.slice(0, 3);
    const tokens = q.split(/\s+/).filter(Boolean);
    const filtered = BUSINESS_CATALOG.filter((b) => {
      const haystack = `${b.name} ${b.category} ${b.keywords}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
    if (filtered.length > 0) return filtered;
    const partial = BUSINESS_CATALOG.filter((b) => {
      const haystack = `${b.name} ${b.category} ${b.keywords}`.toLowerCase();
      return tokens.some((tok) => haystack.includes(tok));
    });
    return partial.length > 0 ? partial : BUSINESS_CATALOG.slice(0, 3);
  }, [query]);

  const primaryMatch = matches[0];

  return (
    <section className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]">
      <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.78fr)_minmax(0,1.22fr)] gap-10 lg:gap-16 items-start">
        {/* Left Copy */}
        <Reveal3D>
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
            Every kind of business
          </p>
          <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
            Built for <em className="text-[#c9a84c] italic font-normal">yours.</em>
          </h2>
          <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
            From food trucks to fintech, your workspace adapts to the vocabulary, unit economics,
            and launch playbooks of your exact category.
          </p>
        </Reveal3D>

        {/* Right Interactive 3D Matcher */}
        <Reveal3D delayMs={100}>
          <Tilt3DCard intensity={6} lift={6} className="rounded-[2px]">
            <div className="atelier-surface-strong rounded-[2px] p-6 sm:p-8 space-y-6 transition-colors duration-300 smooth-spring hover:border-[rgba(201,168,76,0.42)]">
          <div>
            <label
              htmlFor="business-type-input"
              className="block text-[11px] font-mono uppercase tracking-[0.14em] text-[#c9a84c] mb-2.5"
            >
              What kind of business do you run?
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#928a79] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="business-type-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type your industry or business model..."
                className="w-full bg-[#0d0d0b] border border-[rgba(201,168,76,0.28)] hover:border-[rgba(201,168,76,0.4)] focus:border-[#e8c97a] focus:outline-none rounded-[2px] pl-10 pr-4 py-3 text-sm text-[#fbf7ef] placeholder:text-[#928a79]/60 transition-colors duration-300 smooth-spring"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#928a79] font-mono text-[11px]">Try:</span>
              {CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  aria-pressed={query.trim().toLowerCase() === chip.toLowerCase()}
                  onClick={() => setQuery(chip)}
                  className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-mono transition-all duration-300 smooth-spring active:scale-[0.97] ${
                    query.trim().toLowerCase() === chip.toLowerCase()
                      ? "border-[#c9a84c] bg-[#c9a84c]/15 text-[#e8c97a]"
                      : "border-[rgba(201,168,76,0.16)] bg-[#0d0d0b] text-[#928a79] hover:text-[#f5f0e8] hover:border-[rgba(201,168,76,0.38)]"
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Match Card */}
          <div className="p-5 bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] rounded-[2px] space-y-4 transition-colors duration-300 smooth-spring">
            <div
              key={primaryMatch.name}
              className="space-y-4 animate-card-enter motion-reduce:animate-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#e8c97a]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#c9a84c]" />
                  Yes. Built for this.
                </span>
                <span className="text-[10px] font-mono uppercase tracking-[0.12em] px-2 py-0.5 border border-[rgba(201,168,76,0.28)] text-[#c9a84c]">
                  {primaryMatch.category}
                </span>
              </div>

              <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef]">
                {primaryMatch.name}
              </h3>
            </div>

            <div className="pt-2 border-t border-[rgba(201,168,76,0.12)] space-y-2.5">
              <p className="text-xs text-[#928a79]">
                Is this a new business, or has it been operating a while?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStage("starting")}
                  className={`p-3 text-left rounded-[2px] border transition-all duration-300 smooth-spring active:scale-[0.98] ${
                    stage === "starting"
                      ? "border-[#c9a84c] bg-[#141410]"
                      : "border-[rgba(201,168,76,0.14)] bg-[#0d0d0b] hover:border-[rgba(201,168,76,0.38)]"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#fbf7ef]">Just starting out</p>
                  <p className="text-[11px] text-[#928a79] mt-0.5">
                    Idea, pre-launch, or newly opened
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStage("operating")}
                  className={`p-3 text-left rounded-[2px] border transition-all duration-300 smooth-spring active:scale-[0.98] ${
                    stage === "operating"
                      ? "border-[#c9a84c] bg-[#141410]"
                      : "border-[rgba(201,168,76,0.14)] bg-[#0d0d0b] hover:border-[rgba(201,168,76,0.38)]"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#fbf7ef]">Operating a while</p>
                  <p className="text-[11px] text-[#928a79] mt-0.5">
                    Customers and revenue coming in
                  </p>
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] text-[#928a79]">
                Playbook tuned for{" "}
                <strong
                  key={stage}
                  className="inline-block text-[#d4cfc4] animate-card-enter motion-reduce:animate-none"
                >
                  {stage === "starting" ? "Zero-to-One Validation" : "Scale & Retention"}
                </strong>
              </span>
              <Link href="/onboarding">
                <Button
                  variant="outline"
                  size="sm"
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Calibrate Plan
                </Button>
              </Link>
            </div>
          </div>
            </div>
          </Tilt3DCard>
        </Reveal3D>
      </div>
    </section>
  );
};
