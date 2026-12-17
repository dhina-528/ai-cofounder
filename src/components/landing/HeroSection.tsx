"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Volume2,
  ArrowRight,
  Sparkles,
  Code2,
} from "lucide-react";

interface CofounderPersona {
  id: string;
  name: string;
  initials: string;
  gender: "women" | "men";
  tagline: string;
  bio: string;
  trait: string;
  accentGradient: string;
}

const PERSONAS: CofounderPersona[] = [
  {
    id: "jordan",
    name: "Jordan Ellis",
    initials: "JE",
    gender: "men",
    tagline: "Fluid, boundary-crossing, and deeply intuitive.",
    bio: "Jordan brings together worlds that don't usually talk — the connective tissue your vision needs.",
    trait: "Deeply technical — so you don't have to be",
    accentGradient: "from-[#e8c97a]/30 via-[#2a2414] to-[#0d0d0b]",
  },
  {
    id: "layla",
    name: "Layla Qur",
    initials: "LQ",
    gender: "women",
    tagline: "Incisive, compassionate, and tireless.",
    bio: "Layla works while you sleep and always has a plan — the relentless execution partner you need.",
    trait: "Turns ambiguity into a 90-day sprint",
    accentGradient: "from-[#c9a84c]/30 via-[#221d12] to-[#0d0d0b]",
  },
  {
    id: "marcus",
    name: "Marcus Vance",
    initials: "MV",
    gender: "men",
    tagline: "Calm under pressure, razor-sharp on unit economics.",
    bio: "Marcus stress-tests pricing, retention, and capital allocation before you spend a dollar.",
    trait: "Former operator instincts on demand",
    accentGradient: "from-[#d4b663]/25 via-[#1f1c14] to-[#0d0d0b]",
  },
  {
    id: "elena",
    name: "Elena Rostova",
    initials: "ER",
    gender: "women",
    tagline: "Editorial taste, zero-fluff GTM precision.",
    bio: "Elena crafts positioning, launch narratives, and high-converting funnels that feel unmistakable.",
    trait: "Brand & distribution strategist",
    accentGradient: "from-[#e8c97a]/25 via-[#262013] to-[#0d0d0b]",
  },
  {
    id: "devon",
    name: "Devon Park",
    initials: "DP",
    gender: "men",
    tagline: "Systems-minded, fast-shipping, allergic to bloat.",
    bio: "Devon cuts scope down to the sharpest wedge and ships working prototypes in days.",
    trait: "Ruthless MVP scope architect",
    accentGradient: "from-[#c9a84c]/25 via-[#1d1a11] to-[#0d0d0b]",
  },
  {
    id: "nadia",
    name: "Nadia Chen",
    initials: "NC",
    gender: "women",
    tagline: "Analytical clarity meets customer empathy.",
    bio: "Nadia synthesizes discovery interviews into clear product bets and repeatable sales loops.",
    trait: "Customer discovery & PMF specialist",
    accentGradient: "from-[#e8c97a]/30 via-[#241e12] to-[#0d0d0b]",
  },
];

const TECH_VERTICALS = [
  "EdTech teams",
  "B2B SaaS founders",
  "AI-native startups",
  "FinTech builders",
  "Marketplace operators",
];

const SMB_VERTICALS = [
  "food trucks",
  "boutique studios",
  "local agencies",
  "hospitality brands",
  "specialty clinics",
];

export interface HeroSectionProps {
  audienceMode?: "tech" | "smb";
  onAudienceChange?: (mode: "tech" | "smb") => void;
  onWatchLaunchFilm?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  audienceMode = "tech",
  onAudienceChange,
  onWatchLaunchFilm,
}) => {
  const [filter, setFilter] = useState<"all" | "women" | "men">("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [verticalIdx, setVerticalIdx] = useState(0);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  const filteredPersonas = PERSONAS.filter((p) =>
    filter === "all" ? true : p.gender === filter
  );
  const activePersona = filteredPersonas[selectedIndex % filteredPersonas.length] || PERSONAS[0];

  const verticals = audienceMode === "tech" ? TECH_VERTICALS : SMB_VERTICALS;

  useEffect(() => {
    const timer = setInterval(() => {
      setVerticalIdx((prev) => (prev + 1) % verticals.length);
    }, 2800);
    return () => clearInterval(timer);
  }, [verticals.length]);

  useEffect(() => {
    if (!isPlayingVoice) return;
    const timeout = setTimeout(() => setIsPlayingVoice(false), 3200);
    return () => clearTimeout(timeout);
  }, [isPlayingVoice]);

  const handleFilterChange = (next: "all" | "women" | "men") => {
    setFilter(next);
    setSelectedIndex(0);
    setIsPlayingVoice(false);
  };

  const handlePrev = () => {
    setSelectedIndex((prev) => (prev - 1 + filteredPersonas.length) % filteredPersonas.length);
    setIsPlayingVoice(false);
  };

  const handleNext = () => {
    setSelectedIndex((prev) => (prev + 1) % filteredPersonas.length);
    setIsPlayingVoice(false);
  };

  return (
    <section className="relative overflow-hidden border-b border-[rgba(201,168,76,0.16)]">
      {/* Subtle warm radial gold atelier aura */}
      <div className="absolute -top-32 left-1/3 w-[720px] h-[480px] bg-hero-glow pointer-events-none blur-3xl opacity-80" />

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pt-10 pb-16 lg:pt-14 lg:pb-24 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] gap-10 xl:gap-20 items-center">
          {/* Left Editorial Column */}
          <div className="max-w-[720px]">
            {/* Audience Switcher */}
            <div className="inline-flex flex-wrap items-center gap-3 mb-7">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#928a79]">
                I’m building a
              </span>
              <div
                role="group"
                aria-label="Audience mode"
                className="inline-flex border border-[rgba(201,168,76,0.28)] bg-[#141410] p-0.5 rounded-[2px]"
              >
                <button
                  type="button"
                  aria-pressed={audienceMode === "tech"}
                  onClick={() => onAudienceChange?.("tech")}
                  className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] rounded-[1px] transition-colors ${
                    audienceMode === "tech"
                      ? "bg-[#c9a84c] text-[#17140c] font-bold"
                      : "text-[#928a79] hover:text-[#f5f0e8]"
                  }`}
                >
                  Tech / Startup
                </button>
                <button
                  type="button"
                  aria-pressed={audienceMode === "smb"}
                  onClick={() => onAudienceChange?.("smb")}
                  className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] rounded-[1px] transition-colors ${
                    audienceMode === "smb"
                      ? "bg-[#c9a84c] text-[#17140c] font-bold"
                      : "text-[#928a79] hover:text-[#f5f0e8]"
                  }`}
                >
                  Small Business
                </button>
              </div>
            </div>

            {/* Eyebrow */}
            <p className="text-[11px] sm:text-xs font-mono font-medium uppercase tracking-[0.18em] text-[#c9a84c] mb-5">
              {audienceMode === "tech"
                ? "An AI cofounder, not another dashboard"
                : "An AI business partner, not another tool"}
            </p>

            {/* Monumental Serif H1 */}
            <h1 className="font-serif font-medium text-[#fbf7ef] text-[clamp(48px,6.4vw,108px)] leading-[0.92] tracking-tight">
              Your dream{" "}
              <em className="text-[#c9a84c] italic font-normal">
                {audienceMode === "tech" ? "cofounder" : "partner"}
              </em>{" "}
              is ready when you are.
            </h1>

            {/* Dynamic Vertical Line */}
            <p className="mt-7 text-base sm:text-lg text-[#d4cfc4] font-light">
              Built for{" "}
              <span className="font-serif italic text-xl sm:text-2xl text-[#e8c97a] transition-opacity duration-300">
                {verticals[verticalIdx]}
              </span>
              , and 230+ other kinds of business.
            </p>

            {/* Subcopy */}
            <p className="mt-4 max-w-[590px] text-[17px] sm:text-[19px] text-[#d4cfc4] font-light leading-[1.6]">
              Talk to a brilliant AI {audienceMode === "tech" ? "cofounder" : "business partner"}{" "}
              who knows your venture, manages your priorities, and sends an AI specialist team to
              execute the work.{" "}
              <strong className="text-[#fbf7ef] font-semibold">$39/month. Zero equity.</strong>
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link href="/onboarding">
                <Button variant="primary" size="lg">
                  Sign Up Online
                </Button>
              </Link>
              {onWatchLaunchFilm ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={onWatchLaunchFilm}
                  rightIcon={<Play className="w-3.5 h-3.5 text-[#c9a84c] fill-[#c9a84c]" />}
                >
                  Watch The Launch Film
                </Button>
              ) : (
                <a href="#launch-film">
                  <Button
                    variant="secondary"
                    size="lg"
                    rightIcon={<Play className="w-3.5 h-3.5 text-[#c9a84c] fill-[#c9a84c]" />}
                  >
                    Watch The Launch Film
                  </Button>
                </a>
              )}
            </div>

            {/* Social Proof */}
            <p className="mt-7 text-[13px] text-[#928a79] leading-relaxed max-w-[540px]">
              <span className="text-[#e8c97a] font-mono font-medium">3,600+ founders</span> are
              building with a cofounder who can answer, decide, brief your AI team, and keep the
              company moving.
            </p>
          </div>

          {/* Right Interactive Cofounder Atelier Card */}
          <aside
            aria-label="Choose your AI cofounder"
            className="relative atelier-surface-strong rounded-[2px] p-6 sm:p-8"
          >
            {/* Brushed brass top specular */}
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#e8c97a]/55 to-transparent" />

            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Choose Your AI Cofounder</span>
              </div>

              {/* Filter Pills */}
              <div className="mt-4 inline-flex items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All ${PERSONAS.length}` },
                    { id: "women", label: "Women" },
                    { id: "men", label: "Men" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleFilterChange(tab.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-sans transition-all border ${
                      filter === tab.id
                        ? "border-[#c9a84c] bg-[#c9a84c]/15 text-[#e8c97a] font-medium"
                        : "border-[rgba(201,168,76,0.18)] text-[#928a79] hover:text-[#f5f0e8]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Portrait Ring with Prev/Next */}
              <div className="mt-6 flex items-center justify-center gap-5 sm:gap-7">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous cofounder"
                  className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.22)] hover:border-[#c9a84c] flex items-center justify-center text-[#928a79] hover:text-[#e8c97a] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="relative">
                  <div
                    className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-b ${activePersona.accentGradient} border border-[#e8c97a]/80 shadow-gold-halo flex items-center justify-center`}
                  >
                    <span className="font-serif text-4xl sm:text-[42px] font-medium text-[#fbf7ef] tracking-wide">
                      {activePersona.initials}
                    </span>
                  </div>
                  <span
                    className="absolute -bottom-1 right-2 w-3.5 h-3.5 rounded-full bg-[#e8c97a] border-2 border-[#141410]"
                    title="Online & ready"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next cofounder"
                  className="w-9 h-9 rounded-full border border-[rgba(201,168,76,0.22)] hover:border-[#c9a84c] flex items-center justify-center text-[#928a79] hover:text-[#e8c97a] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Persona Name & Tagline */}
              <h2 className="mt-5 font-serif text-3xl sm:text-[34px] font-medium text-[#fbf7ef] leading-tight">
                {activePersona.name}
              </h2>
              <p className="mt-1 text-xs sm:text-[13px] text-[#928a79] font-light">
                {activePersona.tagline}
              </p>

              {/* Voice Preview Button */}
              <button
                type="button"
                onClick={() => setIsPlayingVoice((prev) => !prev)}
                className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[rgba(201,168,76,0.28)] bg-[#0d0d0b]/80 hover:border-[#e8c97a] text-xs text-[#f5f0e8] transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#c9a84c]" />
                <span>
                  {isPlayingVoice ? `Listening to ${activePersona.name.split(" ")[0]}...` : `Hear ${activePersona.name.split(" ")[0]}`}
                </span>
                {isPlayingVoice && (
                  <span className="inline-flex items-end gap-0.5 h-3">
                    <span className="w-0.5 h-2 bg-[#e8c97a] animate-pulse" />
                    <span className="w-0.5 h-3 bg-[#c9a84c] animate-pulse" />
                    <span className="w-0.5 h-1.5 bg-[#e8c97a] animate-pulse" />
                  </span>
                )}
              </button>

              {/* Persona Bio */}
              <p className="mt-4 text-xs sm:text-[13px] text-[#d4cfc4] font-light leading-relaxed max-w-[340px]">
                {activePersona.bio}
              </p>

              {/* Trait Pill */}
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[rgba(201,168,76,0.3)] bg-[#1a1a15] text-[11px] text-[#e8c97a]">
                <Code2 className="w-3.5 h-3.5 text-[#c9a84c]" />
                <span>{activePersona.trait}</span>
              </div>

              {/* Filmstrip Avatars */}
              <div className="mt-6 flex items-center justify-center gap-2 flex-wrap">
                {filteredPersonas.map((persona, idx) => {
                  const isActive = idx === selectedIndex % filteredPersonas.length;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => {
                        setSelectedIndex(idx);
                        setIsPlayingVoice(false);
                      }}
                      aria-label={`Select ${persona.name}`}
                      className={`w-8 h-8 rounded-full text-[10px] font-serif font-semibold flex items-center justify-center transition-all border ${
                        isActive
                          ? "border-[#e8c97a] bg-[#c9a84c]/25 text-[#fbf7ef] scale-110 shadow-[0_0_16px_rgba(201,168,76,0.4)]"
                          : "border-[rgba(201,168,76,0.18)] bg-[#0d0d0b] text-[#928a79] hover:text-[#f5f0e8]"
                      }`}
                    >
                      {persona.initials}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 text-[11px] font-mono text-[#928a79]">
                Cofounder {(selectedIndex % filteredPersonas.length) + 1} of {filteredPersonas.length}
                {filter !== "all" ? " · filtered" : ""}
              </p>

              <Link href="/onboarding" className="mt-5 w-full max-w-[230px]">
                <Button
                  variant="primary"
                  size="md"
                  className="w-full rounded-full"
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Choose {activePersona.name.split(" ")[0]}
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};
