"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Tilt3DCard, Reveal3D } from "@/components/ui/Spatial3D";
import { GenieWorldPreview } from "@/components/landing/GenieWorldPreview";
import {
  DEFAULT_LAUNCH_FILM_CHAPTERS,
  LAUNCH_FILM_MANIFEST_SRC,
  LAUNCH_FILM_MANIFESTO_PILLARS,
  LAUNCH_FILM_POSTER_SRC,
  LAUNCH_FILM_VIDEO_SRC,
  LAUNCH_FILM_VTT_SRC,
  findActiveChapter,
  formatFilmTimestamp,
  getPrefersReducedMotion,
  normalizeManifestChapters,
  type LaunchFilmChapter,
} from "@/lib/launch-film";
import {
  Play,
  X,
  Plus,
  Target,
  Gauge,
  Palette,
  Hammer,
  FolderOpen,
  ArrowRight,
  Download,
  Film,
  BookOpen,
  Compass,
  Clock,
} from "lucide-react";

interface DeliverableCard {
  id: string;
  title: string;
  badge?: string;
  subtitle: string;
  summary: string;
  agents: string;
}

const DELIVERABLES: DeliverableCard[] = [
  {
    id: "landing-page",
    title: "Landing page",
    subtitle: "Conversion architecture & editorial copy",
    summary:
      "Hero positioning, objection-handling sections, and responsive implementation drafted in your brand voice and ready to ship.",
    agents: "Design Studio + Dev Shop",
  },
  {
    id: "pitch-deck",
    title: "Pitch deck",
    subtitle: "12-slide investor narrative",
    summary:
      "Problem framing, market sizing, traction ledger, and unit-economics slides structured for seed and angel conversations.",
    agents: "Strategy + Finance Specialist",
  },
  {
    id: "next-moves",
    title: "Weekly sprint moves",
    badge: "Playbook",
    subtitle: "Prioritized 7-day action queue",
    summary:
      "Your highest-leverage founder moves ranked by revenue and validation impact — briefed before your morning coffee.",
    agents: "AI CoFounder",
  },
  {
    id: "social-campaign",
    title: "Social media campaign",
    badge: "Playbook",
    subtitle: "Multi-channel launch sequence",
    summary:
      "Hook library, founder story threads, and creative briefs tailored to where your early adopters actually spend attention.",
    agents: "Growth & Media Specialist",
  },
  {
    id: "brand-kit",
    title: "Brand kit",
    subtitle: "Typography, palette & voice",
    summary:
      "Cohesive visual identity tokens, editorial tone guidelines, and reusable UI primitives for every customer touchpoint.",
    agents: "Design Studio",
  },
  {
    id: "one-sheet",
    title: "One-sheet",
    subtitle: "Executive & partner brief",
    summary:
      "A crisp single-page overview for enterprise pilots, accelerators, or strategic distribution partners.",
    agents: "Sales & Ops Specialist",
  },
];

const STAGES = [
  {
    id: "01",
    name: "Conceptualize",
    x: 110,
    y: 255,
    desc: "Validate the idea, define the audience, and find the first demand signal.",
  },
  {
    id: "02",
    name: "Launch",
    x: 235,
    y: 165,
    desc: "Ship the sharpest MVP wedge, onboarding flow, and first customer loop.",
  },
  {
    id: "03",
    name: "Iterate",
    x: 365,
    y: 165,
    desc: "Turn real usage and interview transcripts into high-conviction product bets.",
  },
  {
    id: "04",
    name: "Scale",
    x: 485,
    y: 108,
    desc: "Systematize acquisition channels, pricing tiers, and specialist delegation.",
  },
  {
    id: "05",
    name: "Exit",
    x: 605,
    y: 62,
    desc: "Maintain audit-ready metrics, data rooms, and strategic optionality.",
  },
];

const WORKING_ROOMS = [
  {
    eyebrow: "Focus",
    title: "Founder Focus",
    desc: "The five highest-leverage actions your AI team can execute right now.",
    href: "/dashboard",
    icon: Target,
  },
  {
    eyebrow: "Signal",
    title: "Mission Control",
    desc: "The live business view your cofounder reads before each session.",
    href: "/planner",
    icon: Gauge,
  },
  {
    eyebrow: "Creative",
    title: "Design Studio",
    desc: "Campaign, deck, product, and launch visuals drafted in your brand voice.",
    href: "/agents",
    icon: Palette,
  },
  {
    eyebrow: "Build",
    title: "Dev Shop",
    desc: "Landing pages, portals, internal tools, and product prototypes from plain language.",
    href: "/knowledge",
    icon: Hammer,
  },
  {
    eyebrow: "Memory",
    title: "Artifacts",
    desc: "Every strategy, campaign, model, and build saved as business memory.",
    href: "/artifacts",
    icon: FolderOpen,
  },
];

export interface HowItWorksProps {
  filmModalOpen?: boolean;
  onFilmModalOpenChange?: (open: boolean) => void;
}

type LaunchModalTab = "film" | "story" | "world";

export const HowItWorks: React.FC<HowItWorksProps> = ({
  filmModalOpen: controlledFilmOpen,
  onFilmModalOpenChange,
}) => {
  const [selectedDeliverable, setSelectedDeliverable] = useState<DeliverableCard | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [internalFilmModalOpen, setInternalFilmModalOpen] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<LaunchModalTab>("film");
  const [chapters, setChapters] = useState<LaunchFilmChapter[]>(DEFAULT_LAUNCH_FILM_CHAPTERS);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const openedViaInternalTabRef = useRef(false);
  const pendingSeekRef = useRef<{ timeSec: number; shouldPlay: boolean } | null>(null);

  const filmModalOpen =
    controlledFilmOpen !== undefined ? controlledFilmOpen : internalFilmModalOpen;
  const setFilmModalOpen = (open: boolean) => {
    setInternalFilmModalOpen(open);
    onFilmModalOpenChange?.(open);
  };

  const openFilmModalOnTab = (tab: LaunchModalTab) => {
    openedViaInternalTabRef.current = true;
    setActiveModalTab(tab);
    setFilmModalOpen(true);
  };

  useEffect(() => {
    if (filmModalOpen) {
      if (!openedViaInternalTabRef.current) {
        setActiveModalTab("film");
      }
      openedViaInternalTabRef.current = false;
    }
  }, [filmModalOpen]);

  const activeStage = STAGES[activeStageIdx];
  const activeChapter = findActiveChapter(chapters, currentTimeSec);

  useEffect(() => {
    setReducedMotion(getPrefersReducedMotion());
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (!filmModalOpen) return;
    let cancelled = false;
    setVideoLoadFailed(false);

    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;

    fetch(LAUNCH_FILM_MANIFEST_SRC, {
      signal: controller?.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setChapters(normalizeManifestChapters(data));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChapters(DEFAULT_LAUNCH_FILM_CHAPTERS);
        }
      });

    return () => {
      cancelled = true;
      controller?.abort();
    };
  }, [filmModalOpen]);

  const applySeekToVideo = (
    videoEl: HTMLVideoElement,
    timeSec: number,
    shouldPlay: boolean
  ) => {
    try {
      videoEl.currentTime = timeSec;
    } catch {
      // Ignore seek errors when media metadata is unavailable in headless/test environments
    }
    if (
      shouldPlay &&
      !reducedMotion &&
      !videoLoadFailed &&
      typeof videoEl.play === "function"
    ) {
      void videoEl.play()?.catch?.(() => {});
    }
  };

  const handleJumpToChapter = (chapter: LaunchFilmChapter, switchToFilm = false) => {
    setCurrentTimeSec(chapter.startSec);
    if (switchToFilm) {
      pendingSeekRef.current = { timeSec: chapter.startSec, shouldPlay: true };
      setVideoLoadFailed(false);
      setActiveModalTab("film");
      return;
    }
    const videoEl = videoRef.current;
    if (videoEl) {
      pendingSeekRef.current = { timeSec: chapter.startSec, shouldPlay: true };
      applySeekToVideo(videoEl, chapter.startSec, true);
    }
  };

  useEffect(() => {
    if (!filmModalOpen || activeModalTab !== "film") return;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const pending = pendingSeekRef.current;
    if (pending) {
      if (videoEl.readyState >= 1) {
        pendingSeekRef.current = null;
      }
      applySeekToVideo(videoEl, pending.timeSec, pending.shouldPlay);
    } else if (currentTimeSec > 0) {
      applySeekToVideo(videoEl, currentTimeSec, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmModalOpen, activeModalTab]);

  useEffect(() => {
    if (!filmModalOpen && !selectedDeliverable) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedDeliverable(null);
        setInternalFilmModalOpen(false);
        onFilmModalOpenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filmModalOpen, onFilmModalOpenChange, selectedDeliverable]);

  return (
    <>
      {/* SECTION: THE LAUNCH FILM */}
      <section
        id="launch-film"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] gap-10 lg:gap-16 items-center">
          <div className="animate-card-enter motion-reduce:animate-none">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              The launch film
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              Your AI cofounder{" "}
              <em className="text-[#c9a84c] italic font-normal">is here.</em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
              Five minutes on why we built a partner instead of another dashboard — and what
              changes when solo builders gain an executive team on day one.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => openFilmModalOnTab("story")}
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#e8c97a] hover:text-[#fbf7ef] transition-colors duration-300 smooth-spring"
              >
                <span>Read the launch story</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openFilmModalOnTab("world")}
                className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.14em] text-[#928a79] hover:text-[#e8c97a] transition-colors duration-300 smooth-spring"
              >
                <Compass className="w-3.5 h-3.5 text-[#c9a84c]" />
                <span>Interactive Live World (Genie 4)</span>
              </button>
            </div>
          </div>

          <Reveal3D delayMs={80}>
            <Tilt3DCard intensity={7} lift={8} className="rounded-[2px]">
              <button
                type="button"
                aria-label="Play the 5-minute launch film"
                onClick={() => openFilmModalOnTab("film")}
                className="group relative aspect-video w-full overflow-hidden border border-[rgba(201,168,76,0.3)] bg-[#141410] rounded-[2px] text-left shadow-[0_28px_80px_rgba(0,0,0,0.45)] transition-colors duration-300 smooth-spring hover:border-[#e8c97a]"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[#1f1c12] via-[#141410] to-[#090907]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_40%,rgba(201,168,76,0.18),transparent_55%)] animate-aura-drift motion-reduce:animate-none" />
                <div className="relative z-10 h-full p-7 sm:p-10 flex flex-col justify-center">
                  <p className="font-serif text-3xl sm:text-5xl font-medium text-[#fbf7ef] leading-[0.95] tracking-tight">
                    ZERO
                    <br />
                    EQUITY
                    <br />
                    ZERO
                    <br />
                    DRAMA
                    <br />
                    <span className="text-[#c9a84c]">ALL EXECUTION</span>
                  </p>
                </div>
                <div className="absolute inset-0 flex items-center justify-center z-20">
                  <span className="w-16 h-16 rounded-full border border-[#e8c97a]/70 bg-[#0d0d0b]/85 group-hover:bg-[#c9a84c] text-[#e8c97a] group-hover:text-[#17140c] flex items-center justify-center transition-all duration-300 smooth-spring group-hover:scale-110 shadow-[0_0_32px_rgba(201,168,76,0.3)]">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                </div>
                <span className="absolute right-4 bottom-3 z-20 px-2.5 py-1 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.22)] text-[#d4cfc4] font-mono text-[10px] uppercase tracking-[0.12em]">
                  5 MIN
                </span>
              </button>
            </Tilt3DCard>
          </Reveal3D>
        </div>
      </section>

      {/* SECTION: FINISHED WORK, HANDED BACK */}
      <section className="py-20 sm:py-24 border-b border-[rgba(201,168,76,0.16)] overflow-hidden">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 lg:px-12">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-3">
            The output
          </p>
          <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
            Finished work,{" "}
            <em className="text-[#c9a84c] italic font-normal">handed back.</em>
          </h2>
        </div>

        <div className="mt-11 mask-edges marquee-pause overflow-hidden">
          <div className="flex w-max animate-fw-drift py-2">
            <ul className="flex items-stretch">
              {DELIVERABLES.map((item) => (
                <li
                  key={`primary-${item.id}`}
                  className="w-[290px] sm:w-[390px] mr-5 sm:mr-7 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedDeliverable(item)}
                    aria-label={`${item.title}: see how it gets made`}
                    className="group w-full text-left grid gap-3.5"
                  >
                    <div className="relative aspect-[3/2] w-full overflow-hidden border border-[rgba(201,168,76,0.28)] group-hover:border-[#c9a84c] bg-[#141410] rounded-[2px] p-5 flex flex-col justify-between transition-colors">
                      <div className="absolute inset-0 bg-gradient-to-br from-[#1d1a11] via-[#141410] to-[#0d0d0b]" />
                      <div className="relative z-10 flex items-center justify-between">
                        {item.badge ? (
                          <span className="px-2.5 py-1 bg-[#c9a84c] text-[#17140c] text-[10px] font-sans font-bold uppercase tracking-[0.12em]">
                            {item.badge}
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79]">
                            {item.agents}
                          </span>
                        )}
                      </div>
                      <div className="relative z-10 pr-10">
                        <p className="font-serif text-xl sm:text-2xl text-[#fbf7ef] leading-tight">
                          {item.subtitle}
                        </p>
                        <p className="mt-1.5 text-xs text-[#928a79] line-clamp-2">
                          {item.summary}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute right-3.5 bottom-3.5 z-10 w-9 h-9 rounded-full bg-[#0d0d0b]/85 group-hover:bg-[#c9a84c] border border-[rgba(201,168,76,0.3)] text-[#e8c97a] group-hover:text-[#17140c] flex items-center justify-center transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </span>
                    </div>
                    <span className="font-serif text-xl sm:text-2xl font-medium text-[#fbf7ef]">
                      {item.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <ul aria-hidden="true" className="flex items-stretch">
              {DELIVERABLES.map((item) => (
                <li
                  key={`clone-${item.id}`}
                  className="w-[290px] sm:w-[390px] mr-5 sm:mr-7 shrink-0"
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setSelectedDeliverable(item)}
                    className="group w-full text-left grid gap-3.5"
                  >
                    <div className="relative aspect-[3/2] w-full overflow-hidden border border-[rgba(201,168,76,0.28)] group-hover:border-[#c9a84c] bg-[#141410] rounded-[2px] p-5 flex flex-col justify-between transition-colors">
                      <div className="absolute inset-0 bg-gradient-to-br from-[#1d1a11] via-[#141410] to-[#0d0d0b]" />
                      <div className="relative z-10 flex items-center justify-between">
                        {item.badge ? (
                          <span className="px-2.5 py-1 bg-[#c9a84c] text-[#17140c] text-[10px] font-sans font-bold uppercase tracking-[0.12em]">
                            {item.badge}
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79]">
                            {item.agents}
                          </span>
                        )}
                      </div>
                      <div className="relative z-10 pr-10">
                        <p className="font-serif text-xl sm:text-2xl text-[#fbf7ef] leading-tight">
                          {item.subtitle}
                        </p>
                        <p className="mt-1.5 text-xs text-[#928a79] line-clamp-2">
                          {item.summary}
                        </p>
                      </div>
                      <span
                        className="absolute right-3.5 bottom-3.5 z-10 w-9 h-9 rounded-full bg-[#0d0d0b]/85 group-hover:bg-[#c9a84c] border border-[rgba(201,168,76,0.3)] text-[#e8c97a] group-hover:text-[#17140c] flex items-center justify-center transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </span>
                    </div>
                    <span className="font-serif text-xl sm:text-2xl font-medium text-[#fbf7ef]">
                      {item.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="max-w-[1240px] mx-auto px-5 sm:px-8 lg:px-12 mt-6 text-xs text-[#928a79]">
          Examples of what your AI team produces. Open any deliverable to inspect how it gets made.
        </p>
      </section>

      {/* SECTION: EVERY STAGE S-CURVE */}
      <section className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] gap-10 lg:gap-16 items-center">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              Every stage
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              Useful from{" "}
              <em className="text-[#c9a84c] italic font-normal">idea to exit.</em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[420px]">
              Whether you are testing an idea, launching, iterating, scaling, or preparing for an
              exit, your cofounder adjusts your AI team and next moves to match the stage.
            </p>
          </div>

          <Reveal3D delayMs={80}>
            <Tilt3DCard intensity={5} lift={5} className="rounded-[2px]">
              <div className="atelier-surface-strong rounded-[2px] p-5 sm:p-8">
            <svg viewBox="0 0 720 320" className="w-full h-auto overflow-visible">
              {/* Subtle grid lines */}
              {[80, 160, 240].map((y) => (
                <line
                  key={`h-${y}`}
                  x1="0"
                  y1={y}
                  x2="720"
                  y2={y}
                  stroke="rgba(201,168,76,0.08)"
                  strokeWidth="1"
                />
              ))}
              {[144, 288, 432, 576].map((x) => (
                <line
                  key={`v-${x}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="320"
                  stroke="rgba(201,168,76,0.08)"
                  strokeWidth="1"
                />
              ))}

              {/* Gold S-curve */}
              <path
                d="M 110 255 C 165 215, 190 165, 235 165 L 365 165 C 415 165, 445 128, 485 108 C 530 85, 565 72, 605 62"
                fill="none"
                stroke="#c9a84c"
                strokeWidth="2.5"
              />

              {/* Interactive Stage Nodes */}
              {STAGES.map((st, idx) => {
                const isActive = idx === activeStageIdx;
                return (
                  <g
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${st.id} ${st.name} stage`}
                    aria-pressed={isActive}
                    onClick={() => setActiveStageIdx(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveStageIdx(idx);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {isActive && (
                      <>
                        <circle
                          cx={st.x}
                          cy={st.y}
                          r="22"
                          fill="rgba(232,201,122,0.16)"
                          className="animate-pulse motion-reduce:animate-none"
                        />
                        <circle
                          cx={st.x}
                          cy={st.y}
                          r="12"
                          fill="none"
                          stroke="#e8c97a"
                          strokeWidth="1.5"
                          className="animate-ping origin-center motion-reduce:animate-none"
                          style={{ transformBox: "fill-box" }}
                        />
                      </>
                    )}
                    <rect
                      x={st.x - 7}
                      y={st.y - 7}
                      width="14"
                      height="14"
                      transform={`rotate(45 ${st.x} ${st.y})`}
                      fill={isActive ? "#e8c97a" : "#141410"}
                      stroke="#c9a84c"
                      strokeWidth="2"
                    />
                    <text
                      x={st.x}
                      y={st.y + 24}
                      textAnchor="middle"
                      fill="#c9a84c"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {st.id}
                    </text>
                    <text
                      x={st.x}
                      y={st.y + 44}
                      textAnchor="middle"
                      fill={isActive ? "#e8c97a" : "#fbf7ef"}
                      fontSize="18"
                      fontFamily="Georgia, serif"
                    >
                      {st.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Stage Detail Box */}
            <div className="mt-4 p-4 bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] hover:border-[rgba(201,168,76,0.42)] transition-colors duration-300 smooth-spring rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                key={activeStage.id}
                className="animate-card-enter motion-reduce:animate-none"
              >
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                  {activeStage.id} · {activeStage.name}
                </p>
                <p className="mt-1 text-xs sm:text-sm text-[#d4cfc4] font-light">
                  {activeStage.desc}
                </p>
              </div>
              <Link href="/planner" className="shrink-0">
                <Button variant="outline" size="sm">
                  View Roadmap
                </Button>
              </Link>
            </div>
              </div>
            </Tilt3DCard>
          </Reveal3D>
        </div>
      </section>

      {/* SECTION: PRODUCT SURFACES (WORKING ROOMS) */}
      <section
        id="surfaces"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.68fr)_minmax(0,1.32fr)] gap-10 lg:gap-14 items-start">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              Product surfaces
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.5vw,68px)] leading-[0.98]">
              The relationship has{" "}
              <em className="text-[#c9a84c] italic font-normal">working rooms.</em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[380px]">
              Behind every conversation is a working system for focus, metrics, design, building,
              and business memory.
            </p>
          </div>

          <Reveal3D delayMs={80}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-[rgba(201,168,76,0.2)] bg-[#141410] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(201,168,76,0.16)] perspective-1200">
              {WORKING_ROOMS.map((room, idx) => {
                const Icon = room.icon;
                return (
                  <Link
                    key={room.title}
                    href={room.href}
                    style={{ animationDelay: `${idx * 55}ms` }}
                    className="group p-5 flex flex-col justify-between gap-6 border border-transparent hover:border-[rgba(201,168,76,0.34)] hover:bg-[#1a1a15] transition-all duration-300 smooth-spring hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.45)] animate-card-enter motion-reduce:animate-none"
                  >
                  <div>
                    <div className="w-9 h-9 rounded-[2px] border border-[rgba(201,168,76,0.24)] bg-[#0d0d0b] flex items-center justify-center text-[#c9a84c] group-hover:border-[#e8c97a] transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className="mt-5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                      {room.eyebrow}
                    </p>
                    <h3 className="mt-2 font-serif text-2xl font-medium text-[#fbf7ef] leading-[1.02]">
                      {room.title}
                    </h3>
                  </div>
                  <p className="text-xs text-[#928a79] font-light leading-relaxed">
                    {room.desc}
                  </p>
                </Link>
              );
            })}
            </div>
          </Reveal3D>
        </div>
      </section>

      {/* SECTION: PRICING PROGRESSION */}
      <section
        id="pricing"
        className="py-20 sm:py-24 px-5 sm:px-8 lg:px-12 bg-[#141410]/85 border-b border-[rgba(201,168,76,0.16)]"
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(280px,0.68fr)_minmax(0,1.32fr)] gap-10 lg:gap-16 items-start">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c] mb-4">
              Pricing progression
            </p>
            <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(38px,4.8vw,74px)] leading-[0.95]">
              Start at $39.{" "}
              <em className="text-[#c9a84c] italic font-normal block">
                Grow only when needed.
              </em>
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#928a79] font-light leading-[1.7] max-w-[400px]">
              Every founder starts with Starter: your AI cofounder, AI specialist team, all five
              working rooms, Dev Shop, voice mode, and zero equity.
            </p>
          </div>

          <div>
            <div className="grid grid-cols-1 md:grid-cols-3 border border-[rgba(201,168,76,0.24)] bg-[#0d0d0b] divide-y md:divide-y-0 md:divide-x divide-[rgba(201,168,76,0.16)]">
              {[
                {
                  eyebrow: "Everyone starts here",
                  name: "Starter",
                  price: "$39",
                  unit: "/mo",
                  credits: "3,000 CREDITS/MO",
                  equiv: "Like having an AI cofounder + 6 hourly workers",
                  sub: "Limited hours",
                  highlighted: true,
                  features: [
                    "1 seat",
                    "No human teammate add-ons",
                    "AI cofounder + full AI specialist team",
                    "All 5 working rooms",
                    "Dev Shop standard speed",
                    "Voice mode",
                  ],
                },
                {
                  eyebrow: "Grow when capacity matters",
                  name: "Pro",
                  price: "$99",
                  unit: "/mo + $9/human teammate",
                  credits: "9,000 CREDITS/MO",
                  equiv: "Like having an AI cofounder + 6 part-time employees",
                  sub: "15 hours/week each",
                  highlighted: false,
                  features: [
                    "Up to 10 additional teammates",
                    "Everything in Starter",
                    "3x faster builds",
                    "Team collaboration",
                    "+1 action and +500 credits per teammate",
                    "Priority support",
                  ],
                },
                {
                  eyebrow: "Scale the team to move fast",
                  name: "Max",
                  price: "$399",
                  unit: "/mo + $9/human teammate",
                  credits: "27,000 CREDITS/MO",
                  equiv: "Like having an AI cofounder + 9 full-time employees",
                  sub: "40 hours/week each",
                  highlighted: false,
                  features: [
                    "Unlimited additional teammates",
                    "Everything in Pro",
                    "Instant builds, no queue",
                    "Custom integrations",
                    "Dedicated account manager",
                    "SLA guarantee",
                  ],
                },
              ].map((tier, idx) => (
                <div
                  key={tier.name}
                  style={{ animationDelay: `${idx * 65}ms` }}
                  className={`relative p-6 flex flex-col justify-between gap-6 transition-colors duration-300 smooth-spring animate-card-enter motion-reduce:animate-none ${
                    tier.highlighted
                      ? "bg-[#221e12]/55 hover:bg-[#272215]/70"
                      : "bg-[#0d0d0b] hover:bg-[#141410]"
                  }`}
                >
                  {tier.highlighted && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[#e8c97a] animate-gold-border-pulse motion-reduce:animate-none"
                    />
                  )}
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                      {tier.eyebrow}
                    </p>
                    <h3 className="mt-2 font-serif text-3xl font-medium text-[#fbf7ef]">
                      {tier.name}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="font-serif text-4xl sm:text-[42px] text-[#c9a84c] leading-none">
                        {tier.price}
                      </span>
                      <span className="text-[11px] text-[#928a79]">{tier.unit}</span>
                    </div>

                    <div className="mt-4 p-3.5 border border-[rgba(201,168,76,0.2)] bg-[#141410]/85 rounded-[2px]">
                      <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#e8c97a]">
                        {tier.credits}
                      </p>
                      <p className="mt-2 text-xs text-[#fbf7ef] leading-snug">{tier.equiv}</p>
                      <p className="mt-2 text-[10px] text-[#928a79]">{tier.sub}</p>
                    </div>

                    <ul className="mt-5 space-y-2 text-xs text-[#d4cfc4]">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <span className="text-[#c9a84c] text-[10px] mt-0.5">◆</span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-px p-4 border border-[rgba(201,168,76,0.2)] bg-[#0d0d0b]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <strong className="text-[#fbf7ef] font-semibold">
                All plans include all features.
              </strong>{" "}
              <span className="text-[#928a79]">
                No feature gates. Hosting/custom domains start at $10/mo.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION: FINAL CTA */}
      <section className="py-24 sm:py-32 px-5 sm:px-8 lg:px-12 text-center">
        <div className="max-w-4xl mx-auto">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#c9a84c] mb-5">
            Always-on execution
          </p>
          <h2 className="font-serif font-medium text-[#fbf7ef] text-[clamp(44px,6vw,96px)] leading-[0.92]">
            Build with a cofounder that{" "}
            <em className="text-[#c9a84c] italic font-normal">never sleeps.</em>
          </h2>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link href="/onboarding">
              <Button variant="primary" size="lg">
                Create Your Workspace
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="secondary" size="lg">
                Enter Mission Control
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Deliverable Preview Modal */}
      {selectedDeliverable && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Deliverable preview: ${selectedDeliverable.title}`}
          aria-labelledby="deliverable-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090907]/85 backdrop-blur-md p-4 animate-fade-in motion-reduce:animate-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedDeliverable(null);
          }}
        >
          <div className="relative w-full max-w-lg bg-[#141410] border border-[rgba(201,168,76,0.34)] rounded-[2px] p-6 sm:p-8 text-[#f5f0e8] shadow-[0_34px_120px_rgba(0,0,0,0.65)] animate-card-enter motion-reduce:animate-none">
            <div className="flex items-center justify-between pb-4 border-b border-[rgba(201,168,76,0.16)]">
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                {selectedDeliverable.agents}
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedDeliverable(null)}
                className="p-1.5 text-[#928a79] hover:text-[#fbf7ef] transition-colors duration-200 smooth-spring"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3
              id="deliverable-modal-title"
              className="mt-5 font-serif text-3xl font-medium text-[#fbf7ef]"
            >
              {selectedDeliverable.title}
            </h3>
            <p className="mt-1 text-xs font-mono text-[#e8c97a]">
              {selectedDeliverable.subtitle}
            </p>
            <p className="mt-4 text-sm text-[#d4cfc4] font-light leading-relaxed">
              {selectedDeliverable.summary}
            </p>
            <div className="mt-6 pt-4 border-t border-[rgba(201,168,76,0.14)] flex justify-end">
              <Link href="/artifacts">
                <Button variant="primary" size="sm">
                  Open Deliverables Hub
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Launch Film & Interactive World Modal */}
      {filmModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="The Launch Film & Story — 5 minute overview"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#090907]/85 backdrop-blur-md p-3 sm:p-5 animate-fade-in motion-reduce:animate-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFilmModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#141410] border border-[rgba(201,168,76,0.34)] rounded-[2px] p-5 sm:p-7 text-[#f5f0e8] shadow-[0_34px_120px_rgba(0,0,0,0.75)] animate-card-enter motion-reduce:animate-none">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[rgba(201,168,76,0.16)]">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                  The Launch Film · 5 Min · Zero Equity · All Execution
                </span>
                <h3
                  id="film-modal-title"
                  className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef]"
                >
                  Built for momentum, <em className="text-[#c9a84c] italic">not busywork.</em>
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setFilmModalOpen(false)}
                className="p-1.5 text-[#928a79] hover:text-[#fbf7ef] transition-colors duration-200 smooth-spring self-start"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div
              role="tablist"
              aria-label="Launch film sections"
              className="mt-4 flex flex-wrap items-center gap-2 border-b border-[rgba(201,168,76,0.14)] pb-3"
              onKeyDown={(e) => {
                const order: LaunchModalTab[] = ["film", "story", "world"];
                const currentIdx = order.indexOf(activeModalTab);
                let nextIdx = currentIdx;
                if (e.key === "ArrowRight") {
                  nextIdx = (currentIdx + 1) % order.length;
                } else if (e.key === "ArrowLeft") {
                  nextIdx = (currentIdx - 1 + order.length) % order.length;
                } else if (e.key === "Home") {
                  nextIdx = 0;
                } else if (e.key === "End") {
                  nextIdx = order.length - 1;
                } else {
                  return;
                }
                e.preventDefault();
                const nextTab = order[nextIdx];
                if (nextTab === "film") {
                  setVideoLoadFailed(false);
                }
                setActiveModalTab(nextTab);
                document.getElementById(`launch-tab-${nextTab}`)?.focus();
              }}
            >
              {(
                [
                  { id: "film", label: "Watch Film (5 Min)", icon: Film },
                  { id: "story", label: "Launch Story", icon: BookOpen },
                  { id: "world", label: "Interactive Live World (Genie 4)", icon: Compass },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isSelected = activeModalTab === id;
                return (
                  <button
                    key={id}
                    id={`launch-tab-${id}`}
                    type="button"
                    role="tab"
                    tabIndex={isSelected ? 0 : -1}
                    aria-selected={isSelected}
                    aria-controls={`launch-panel-${id}`}
                    onClick={() => {
                      if (id === "film") {
                        setVideoLoadFailed(false);
                      }
                      setActiveModalTab(id);
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] text-xs font-mono uppercase tracking-[0.1em] border transition-colors ${
                      isSelected
                        ? "border-[#c9a84c] bg-[#c9a84c]/18 text-[#e8c97a]"
                        : "border-[rgba(201,168,76,0.18)] bg-[#0d0d0b] text-[#928a79] hover:text-[#fbf7ef]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: 5-Minute Launch Film Player + 5-Act Chapters */}
            {activeModalTab === "film" && (
              <div
                id="launch-panel-film"
                role="tabpanel"
                aria-labelledby="launch-tab-film"
                className="mt-5 space-y-5"
              >
                {reducedMotion && (
                  <p
                    role="status"
                    className="text-xs text-[#d4cfc4] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] px-3 py-2 rounded-[2px]"
                  >
                    Reduced motion preference is active — video playback stays paused until you
                    explicitly press play.
                  </p>
                )}

                <div className="relative aspect-video w-full overflow-hidden rounded-[2px] border border-[rgba(201,168,76,0.3)] bg-[#090907]">
                  <video
                    ref={videoRef}
                    src={LAUNCH_FILM_VIDEO_SRC}
                    poster={LAUNCH_FILM_POSTER_SRC}
                    controls
                    playsInline
                    preload="metadata"
                    autoPlay={false}
                    aria-label="CoFounder.AI 5-minute launch film"
                    onTimeUpdate={(e) => {
                      setCurrentTimeSec(e.currentTarget.currentTime);
                    }}
                    onLoadedMetadata={(e) => {
                      setVideoLoadFailed(false);
                      const pending = pendingSeekRef.current;
                      if (pending) {
                        pendingSeekRef.current = null;
                        applySeekToVideo(e.currentTarget, pending.timeSec, pending.shouldPlay);
                      }
                    }}
                    onLoadedData={() => setVideoLoadFailed(false)}
                    onError={() => setVideoLoadFailed(true)}
                    className="w-full h-full object-cover"
                  >
                    <track
                      kind="subtitles"
                      src={LAUNCH_FILM_VTT_SRC}
                      srcLang="en"
                      label="English"
                      default
                    />
                  </video>

                  {videoLoadFailed && (
                    <div
                      data-testid="launch-film-fallback"
                      className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#090907]/90"
                    >
                      <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                        ZERO EQUITY · ZERO DRAMA · ALL EXECUTION
                      </p>
                      <p className="mt-2 font-serif text-2xl text-[#fbf7ef]">
                        Launch film stream is preparing
                      </p>
                      <p className="mt-2 max-w-md text-xs text-[#928a79] leading-relaxed">
                        The 5-minute MP4 is still loading or unavailable in this environment. You
                        can explore all five acts below, read the full Launch Story, or enter the
                        Genie 4 Interactive World.
                      </p>
                    </div>
                  )}
                </div>

                {/* Interactive 5-Act Chapter Markers */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                      5-Act Chapter Markers
                    </span>
                    <span className="text-[11px] font-mono text-[#928a79]">
                      Current: {formatFilmTimestamp(currentTimeSec)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {chapters.map((chapter) => {
                      const isCurrent = activeChapter.id === chapter.id;
                      return (
                        <button
                          key={chapter.id}
                          type="button"
                          aria-pressed={isCurrent}
                          onClick={() => handleJumpToChapter(chapter)}
                          className={`p-3 rounded-[2px] border text-left transition-colors ${
                            isCurrent
                              ? "border-[#e8c97a] bg-[#221e12] text-[#fbf7ef]"
                              : "border-[rgba(201,168,76,0.2)] bg-[#0d0d0b] text-[#d4cfc4] hover:border-[#c9a84c]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase tracking-[0.12em] text-[#c9a84c]">
                            <span>{chapter.act}</span>
                            <span>{formatFilmTimestamp(chapter.startSec)}</span>
                          </div>
                          <p className="mt-1.5 text-xs font-medium leading-snug line-clamp-2">
                            {chapter.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Chapter Narration & Transcript Preview */}
                <div className="p-4 rounded-[2px] border border-[rgba(201,168,76,0.22)] bg-[#0d0d0b]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                    <span>
                      {activeChapter.act} · {activeChapter.title}
                    </span>
                    <span className="text-[#928a79]">{activeChapter.voice}</span>
                  </div>
                  <p className="mt-2 text-xs sm:text-sm text-[#d4cfc4] font-light leading-relaxed">
                    {activeChapter.text}
                  </p>
                </div>

                <div className="pt-3 border-t border-[rgba(201,168,76,0.14)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={LAUNCH_FILM_VIDEO_SRC}
                      download="cofounder-ai-launch-film.mp4"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#0d0d0b] hover:border-[#e8c97a] text-xs font-mono uppercase tracking-[0.1em] text-[#e8c97a]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download MP4</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveModalTab("story")}
                      className="text-xs font-mono uppercase tracking-[0.1em] text-[#928a79] hover:text-[#fbf7ef]"
                    >
                      Read Launch Story
                    </button>
                  </div>
                  <Link href="/onboarding">
                    <Button variant="primary" size="sm">
                      Meet Your Cofounder
                    </Button>
                  </Link>
                </div>
              </div>
            )}

            {/* TAB 2: Full Launch Story Narrative */}
            {activeModalTab === "story" && (
              <div
                id="launch-panel-story"
                role="tabpanel"
                aria-labelledby="launch-tab-story"
                className="mt-5 space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LAUNCH_FILM_MANIFESTO_PILLARS.map((pillar) => (
                    <div
                      key={pillar.label}
                      className="p-3.5 rounded-[2px] border border-[rgba(201,168,76,0.22)] bg-[#0d0d0b]"
                    >
                      <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#e8c97a]">
                        {pillar.label}
                      </p>
                      <p className="mt-1 text-xs text-[#928a79]">{pillar.detail}</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  {chapters.map((chapter) => (
                    <article
                      key={chapter.id}
                      className="p-4 rounded-[2px] border border-[rgba(201,168,76,0.18)] bg-[#0d0d0b]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                          <span>{chapter.act}</span>
                          <span className="text-[#928a79]">· {chapter.voice}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJumpToChapter(chapter, true)}
                          className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.12em] text-[#e8c97a] hover:text-[#fbf7ef]"
                        >
                          <Clock className="w-3 h-3" />
                          <span>
                            Jump to {formatFilmTimestamp(chapter.startSec)}
                          </span>
                        </button>
                      </div>
                      <h4 className="mt-1.5 font-serif text-xl text-[#fbf7ef]">
                        {chapter.title}
                      </h4>
                      <p className="mt-2 text-xs sm:text-sm text-[#d4cfc4] font-light leading-relaxed">
                        {chapter.text}
                      </p>
                    </article>
                  ))}
                </div>

                <div className="pt-3 border-t border-[rgba(201,168,76,0.14)] flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveModalTab("world")}
                    leftIcon={<Compass className="w-3.5 h-3.5" />}
                  >
                    Enter Genie 4 Live World
                  </Button>
                  <Link href="/onboarding">
                    <Button variant="primary" size="sm">
                      Meet Your Cofounder
                    </Button>
                  </Link>
                </div>
              </div>
            )}

            {/* TAB 3: Optional Interactive Live World (Genie 4) */}
            {activeModalTab === "world" && (
              <div
                id="launch-panel-world"
                role="tabpanel"
                aria-labelledby="launch-tab-world"
                className="mt-5"
              >
                <GenieWorldPreview />
              </div>
            )}
          </div>
        </div>,
          document.body
        )}
    </>
  );
};
