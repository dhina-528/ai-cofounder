"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Phone, MessageSquare, FileText, Code2, LayoutGrid, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Tilt3DCard, Reveal3D } from "@/components/ui/Spatial3D";

const ONBOARDING_STEPS = [
  {
    id: 1,
    label: "Business type",
    eyebrow: "STEP 01 · CHOOSE YOUR LANE",
    question: "What are you building right now?",
    options: [
      {
        title: "Tech / Startup",
        desc: "MVPs, SaaS, marketplaces, fundraising, GTM, product-market fit.",
      },
      {
        title: "Small Business",
        desc: "Services, local growth, retail, operations, customer follow-up, margins.",
      },
      {
        title: "I have a website",
        desc: "Let the cofounder read what exists and start with full context.",
      },
      {
        title: "I am starting from scratch",
        desc: "Answer five questions. Meet your cofounder. They take it from there.",
      },
    ],
  },
  {
    id: 2,
    label: "Stage and industry",
    eyebrow: "STEP 02 · CALIBRATE TRACTION",
    question: "Where does your venture stand today?",
    options: [
      { title: "Pre-seed / Thesis", desc: "Validating problem, ICP, and willingness-to-pay." },
      { title: "MVP in Flight", desc: "Shipping core product wedge and onboarding design partners." },
      { title: "Early Revenue", desc: "Turning early traction into repeatable acquisition loops." },
      { title: "Scaling Team", desc: "Delegating GTM, ops, and retention across specialists." },
    ],
  },
  {
    id: 3,
    label: "Founder personality",
    eyebrow: "STEP 03 · COUNTERBALANCE",
    question: "How should your cofounder challenge you?",
    options: [
      { title: "Visionary / Grounding Force", desc: "Turns bold intuition into crisp weekly milestones." },
      { title: "Operator / Provocateur", desc: "Pressure-tests assumptions and cuts scope ruthlessly." },
      { title: "Architect / Accelerator", desc: "Translates strategy into technical & GTM briefs." },
      { title: "Hustler / Strategist", desc: "Keeps pipeline, pricing, and distribution moving daily." },
    ],
  },
  {
    id: 4,
    label: "Meet your cofounder",
    eyebrow: "STEP 04 · PARTNER LOCKED",
    question: "Jordan Ellis is briefed on your context.",
    options: [
      { title: "Voice & Chat Ready", desc: "Same persistent memory across web, voice, and daily briefs." },
      { title: "6 Specialist Agents Armed", desc: "Market Intel, Discovery, Product Scope, Design, Dev, Growth." },
      { title: "90-Day Matrix Drafted", desc: "Month 1 Validation · Month 2 Prototype · Month 3 Launch." },
      { title: "Zero Equity · Full Ownership", desc: "Every artifact, codebase, and strategy stays yours." },
    ],
  },
  {
    id: 5,
    label: "First call prepared",
    eyebrow: "STEP 05 · FIRST FIVE MOVES",
    question: "Your opening sprint is ready to execute.",
    options: [
      { title: "ICP & Positioning Brief", desc: "Sharp one-line wedge and target buyer persona." },
      { title: "15 Discovery Scripts", desc: "Non-leading interview questions to verify demand." },
      { title: "Landing Page Draft", desc: "Editorial copy and conversion layout ready to review." },
      { title: "Day-1 Action Queue", desc: "Top 3 high-leverage tasks queued in Founder Focus." },
    ],
  },
];

export const FeatureSection: React.FC = () => {
  const [activeStep, setActiveStep] = useState(1);
  const [selectedOption, setSelectedOption] = useState(0);
  const currentStep = ONBOARDING_STEPS.find((s) => s.id === activeStep) || ONBOARDING_STEPS[0];

  return (
    <>
      {/* SECTION: HOW IT FEELS */}
      <section
        id="relationship"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] gap-10 lg:gap-16 items-start">
          {/* Left Sticky Editorial */}
          <div className="lg:sticky lg:top-24">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              How it feels
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              A cofounder you can actually{" "}
              <em className="text-[#c9a84c] italic font-normal">work with.</em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
              For startup founders, your partner keeps GTM, product, fundraising, and core metrics
              in focus — then dispatches AI specialists who turn strategy into shipped traction.
            </p>
          </div>

          {/* Right 3 Flush Hairline Columns */}
          <Reveal3D delayMs={80}>
            <Tilt3DCard intensity={5} lift={5} className="rounded-[2px]">
              <div className="grid grid-cols-1 md:grid-cols-3 border border-[rgba(201,168,76,0.2)] hover:border-[rgba(201,168,76,0.38)] transition-colors duration-300 smooth-spring bg-[#141410] divide-y md:divide-y-0 md:divide-x divide-[rgba(201,168,76,0.16)]">
            {/* Column 01 */}
            <div className="group/col p-6 sm:p-7 flex flex-col justify-between gap-8 transition-colors duration-300 smooth-spring hover:bg-[#1a1a15]/55">
              <div>
                <span className="font-mono text-[11px] text-[#c9a84c] tracking-[0.14em]">01</span>
                <div className="mt-5 flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.28)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    <Phone className="w-4 h-4" />
                  </span>
                  <span className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.28)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    <MessageSquare className="w-4 h-4" />
                  </span>
                  <span className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.28)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center font-mono text-[10px] text-[#e8c97a] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    WEB
                  </span>
                </div>
              </div>
              <div>
                <h3 className="font-serif text-[28px] sm:text-[32px] font-medium text-[#fbf7ef] leading-[1.02]">
                  Start anywhere
                </h3>
                <p className="mt-3 text-xs sm:text-[13px] text-[#928a79] font-light leading-relaxed">
                  Sign up online, call, text, or message. Your cofounder keeps the exact same
                  context across every channel.
                </p>
              </div>
            </div>

            {/* Column 02 */}
            <div className="group/col p-6 sm:p-7 flex flex-col justify-between gap-8 transition-colors duration-300 smooth-spring hover:bg-[#1a1a15]/55">
              <div>
                <span className="font-mono text-[11px] text-[#c9a84c] tracking-[0.14em]">02</span>
                <div className="mt-5 flex items-center -space-x-2">
                  {["MK", "DS", "SL", "GR", "NV"].map((init) => (
                    <span
                      key={init}
                      className="w-9 h-9 rounded-full border border-[#c9a84c]/50 group-hover/col:border-[#e8c97a]/75 bg-[#1a1a15] flex items-center justify-center font-serif text-xs text-[#fbf7ef] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5"
                    >
                      {init}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-serif text-[28px] sm:text-[32px] font-medium text-[#fbf7ef] leading-[1.02]">
                  Show the delegation
                </h3>
                <p className="mt-3 text-xs sm:text-[13px] text-[#928a79] font-light leading-relaxed">
                  You talk to one cofounder. They route research, copy, code, and design to the
                  right AI specialists.
                </p>
              </div>
            </div>

            {/* Column 03 */}
            <div className="group/col p-6 sm:p-7 flex flex-col justify-between gap-8 transition-colors duration-300 smooth-spring hover:bg-[#1a1a15]/55">
              <div>
                <span className="font-mono text-[11px] text-[#c9a84c] tracking-[0.14em]">03</span>
                <div className="mt-5 grid grid-cols-4 gap-1.5 w-fit">
                  <span className="w-8 h-8 rounded-[2px] border border-[rgba(201,168,76,0.24)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    <FileText className="w-3.5 h-3.5" />
                  </span>
                  <span className="w-8 h-8 rounded-[2px] border border-[rgba(201,168,76,0.24)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center font-mono text-[9px] text-[#e8c97a] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    PDF
                  </span>
                  <span className="w-8 h-8 rounded-[2px] border border-[rgba(201,168,76,0.24)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    <Code2 className="w-3.5 h-3.5" />
                  </span>
                  <span className="w-8 h-8 rounded-[2px] border border-[rgba(201,168,76,0.24)] group-hover/col:border-[rgba(232,201,122,0.5)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] transition-[border-color,transform] duration-300 smooth-spring group-hover/col:-translate-y-0.5">
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
              <div>
                <h3 className="font-serif text-[28px] sm:text-[32px] font-medium text-[#fbf7ef] leading-[1.02]">
                  End in artifacts
                </h3>
                <p className="mt-3 text-xs sm:text-[13px] text-[#928a79] font-light leading-relaxed">
                  Every session turns into something usable: copy, models, briefs, pages, plans,
                  and campaigns.
                </p>
              </div>
            </div>
              </div>
            </Tilt3DCard>
          </Reveal3D>
        </div>
      </section>

      {/* SECTION: WEB ONBOARDING SIMULATOR */}
      <section
        id="onboarding"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] gap-10 lg:gap-16 items-start">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              Web onboarding
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              Meet your cofounder in{" "}
              <em className="text-[#c9a84c] italic font-normal">minutes.</em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
              Answer a few questions about what you are building, how you work, and where the
              business stands. Your cofounder uses that context to calibrate their style and
              prepare your first actions.
            </p>
            <div className="mt-7">
              <Link href="/onboarding">
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Launch Live Onboarding
                </Button>
              </Link>
            </div>
          </div>

          {/* Interactive 3D Browser Chrome Frame */}
          <Reveal3D delayMs={100}>
            <Tilt3DCard intensity={5} lift={6} className="rounded-[2px]">
              <div className="atelier-surface-strong rounded-[2px] overflow-hidden hover:border-[rgba(201,168,76,0.44)] transition-colors duration-300 smooth-spring">
            {/* Top Chrome Bar */}
            <div className="h-10 px-4 border-b border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/80 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#c9a84c]/70" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#c9a84c]/35" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#c9a84c]/20" />
              </div>
              <span className="text-[11px] font-mono text-[#928a79]">
                cofounder.ai/onboarding
              </span>
            </div>

            {/* Body Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-[216px_1fr] min-h-[380px]">
              {/* Left Rail */}
              <div className="border-b sm:border-b-0 sm:border-r border-[rgba(201,168,76,0.16)] p-4 bg-[#0d0d0b]/45 space-y-2">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c] mb-3 px-1">
                  Cofounder View
                </p>
                {ONBOARDING_STEPS.map((step) => {
                  const isActive = step.id === activeStep;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setActiveStep(step.id);
                        setSelectedOption(0);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2 py-2 text-left text-xs rounded-[2px] border transition-[color,background-color,border-color,transform] duration-200 smooth-spring active:scale-[0.98] ${
                        isActive
                          ? "text-[#fbf7ef] bg-[#1a1a15] border-[rgba(201,168,76,0.32)]"
                          : "text-[#928a79] border-transparent hover:text-[#d4cfc4] hover:border-[rgba(201,168,76,0.18)] hover:bg-[#1a1a15]/40"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-[1px] font-mono text-[10px] flex items-center justify-center shrink-0 ${
                          isActive
                            ? "bg-[#c9a84c] text-[#17140c] font-bold"
                            : "border border-[rgba(201,168,76,0.22)] text-[#928a79]"
                        }`}
                      >
                        {step.id}
                      </span>
                      <span className="leading-snug">{step.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Right Content */}
              <div className="p-6 sm:p-8 flex flex-col justify-between">
                <div
                  key={activeStep}
                  className="animate-card-enter motion-reduce:animate-none"
                >
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                    {currentStep.eyebrow}
                  </p>
                  <h3 className="mt-2 font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef]">
                    {currentStep.question}
                  </h3>

                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentStep.options.map((opt, idx) => {
                      const isChosen = selectedOption === idx;
                      return (
                        <button
                          key={opt.title}
                          type="button"
                          onClick={() => {
                            setSelectedOption(idx);
                            if (activeStep < ONBOARDING_STEPS.length) {
                              setActiveStep((prev) => Math.min(prev + 1, ONBOARDING_STEPS.length));
                              setSelectedOption(0);
                            }
                          }}
                          style={{
                            animationDelay: `${idx * 40}ms`,
                            animationFillMode: "both",
                          }}
                          className={`animate-card-enter motion-reduce:animate-none p-4 text-left rounded-[2px] border transition-[border-color,background-color,transform] duration-200 smooth-spring active:scale-[0.985] ${
                            isChosen
                              ? "border-[#c9a84c] bg-[#1a1a15]"
                              : "border-[rgba(201,168,76,0.14)] bg-[#0d0d0b]/60 hover:border-[rgba(201,168,76,0.38)] hover:bg-[#141410]"
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#fbf7ef]">{opt.title}</p>
                          <p className="mt-1.5 text-[11px] text-[#928a79] leading-relaxed">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
              </div>
            </Tilt3DCard>
          </Reveal3D>
        </div>
      </section>

      {/* SECTION: OPERATING MODEL */}
      <section
        id="execution"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] gap-10 lg:gap-16 items-start">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              Operating model
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              One founder.{" "}
              <em className="text-[#c9a84c] italic font-normal block">One cofounder.</em>{" "}
              One AI team.
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
              You stay in charge. Your AI cofounder manages priorities and context. Your AI
              specialist team executes the work across the business.
            </p>
          </div>

          <div className="space-y-0">
            {[
              {
                layer: "LAYER 01",
                title: "The human founder",
                desc: "Sets direction, makes decisions, approves work, and stays focused on the company only they can build.",
              },
              {
                layer: "LAYER 02",
                title: "The AI cofounder",
                desc: "Knows the founder, counters blind spots, names the next move, and briefs the right AI specialists before momentum fades.",
              },
              {
                layer: "LAYER 03",
                title: "The AI specialist team",
                desc: "Executes across product, growth, finance, design, sales, and operations, then returns finished work through the cofounder.",
              },
            ].map((row, idx) => (
              <Reveal3D key={row.layer} delayMs={idx * 70}>
                <div className="py-7 border-t border-[rgba(201,168,76,0.16)] hover:border-t-[rgba(201,168,76,0.42)] transition-colors duration-300 smooth-spring grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-3 sm:gap-6 items-baseline">
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c9a84c]">
                    {row.layer}
                  </span>
                  <div>
                    <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef]">
                      {row.title}
                    </h3>
                    <p className="mt-2 text-xs sm:text-sm text-[#928a79] font-light leading-relaxed">
                      {row.desc}
                    </p>
                  </div>
                </div>
              </Reveal3D>
            ))}

            {/* Bottom Stat Ledger */}
            <Reveal3D delayMs={210}>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-[150px_150px_1fr] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.44)] transition-colors duration-300 smooth-spring bg-[#141410] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(201,168,76,0.16)]">
              <div className="p-5">
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                  Trained across
                </p>
                <p className="mt-2 font-serif text-4xl font-medium text-[#fbf7ef]">12</p>
                <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#928a79] mt-1">
                  Industries
                </p>
              </div>
              <div className="p-5">
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                  Mapped to
                </p>
                <p className="mt-2 font-serif text-4xl font-medium text-[#fbf7ef]">230+</p>
                <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#928a79] mt-1">
                  Business types
                </p>
              </div>
              <div className="p-5 flex items-center">
                <p className="text-xs text-[#d4cfc4] font-light leading-relaxed">
                  Your cofounder and AI specialist team adapt to the roles, language, metrics,
                  workflows, and stage patterns that matter in your market.
                </p>
              </div>
            </div>
            </Reveal3D>
          </div>
        </div>
      </section>
    </>
  );
};
