"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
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
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  Film,
  Share2,
} from "lucide-react";

export type LaunchExperienceTab = "film" | "story" | "world";

const TAB_ORDER: readonly LaunchExperienceTab[] = ["film", "story", "world"];

const TAB_CONFIG: readonly {
  id: LaunchExperienceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "film", label: "Watch Film (5 Min)", icon: Film },
  { id: "story", label: "Launch Story", icon: BookOpen },
  { id: "world", label: "Interactive Live World (Genie 4)", icon: Compass },
];

function parseTabParam(raw: string | null): LaunchExperienceTab {
  if (raw === "story" || raw === "world" || raw === "film") {
    return raw;
  }
  return "film";
}

function parseActParam(raw: string | null, chapterCount: number): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > chapterCount) {
    return null;
  }
  return parsed;
}

function buildShareUrl(actNumber: number, tab: LaunchExperienceTab): string {
  const params = new URLSearchParams();
  params.set("act", String(actNumber));
  if (tab !== "film") {
    params.set("tab", tab);
  }
  const path = `/launch?${params.toString()}`;
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export const LaunchExperienceView: React.FC = () => {
  const searchParams = useSearchParams();
  const rawTabParam = searchParams.get("tab");
  const rawActParam = searchParams.get("act");

  const initialTab = parseTabParam(rawTabParam);
  const initialAct = parseActParam(rawActParam, DEFAULT_LAUNCH_FILM_CHAPTERS.length);
  const initialChapter = initialAct
    ? DEFAULT_LAUNCH_FILM_CHAPTERS[initialAct - 1]
    : DEFAULT_LAUNCH_FILM_CHAPTERS[0];

  const [activeTab, setActiveTab] = useState<LaunchExperienceTab>(initialTab);
  const [chapters, setChapters] = useState<LaunchFilmChapter[]>(DEFAULT_LAUNCH_FILM_CHAPTERS);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(initialChapter.startSec);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeTabRef = useRef<LaunchExperienceTab>(initialTab);
  activeTabRef.current = activeTab;
  const lastFilmTimeRef = useRef<number>(initialChapter.startSec);
  const pendingSeekRef = useRef<{ timeSec: number; shouldPlay: boolean } | null>(
    initialAct ? { timeSec: initialChapter.startSec, shouldPlay: false } : null
  );
  const hasUserInteractedRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAppliedParamsRef = useRef<string>(`${rawTabParam ?? ""}|${rawActParam ?? ""}`);
  const initialRawActRef = useRef<string | null>(rawActParam);

  const activeChapter = useMemo(
    () => findActiveChapter(chapters, currentTimeSec),
    [chapters, currentTimeSec]
  );

  const activeActNumber = useMemo(() => {
    const idx = chapters.findIndex((chapter) => chapter.id === activeChapter.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [chapters, activeChapter.id]);

  // Track reduced motion preference safely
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

  // Cleanup copy confirmation timeout on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Fetch optional launch film chapter manifest
  useEffect(() => {
    let cancelled = false;
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;

    fetch(LAUNCH_FILM_MANIFEST_SRC, { signal: controller?.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          const normalized = normalizeManifestChapters(data);
          setChapters(normalized);
          const deepLinkAct = parseActParam(initialRawActRef.current, normalized.length);
          if (deepLinkAct && !hasUserInteractedRef.current) {
            const target = normalized[deepLinkAct - 1];
            if (target) {
              lastFilmTimeRef.current = target.startSec;
              setCurrentTimeSec(target.startSec);
              pendingSeekRef.current = { timeSec: target.startSec, shouldPlay: false };
            }
          }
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
  }, []);

  // Sync state if query params change via external navigation (browser back/forward or Link)
  useEffect(() => {
    const paramKey = `${rawTabParam ?? ""}|${rawActParam ?? ""}`;
    if (paramKey === lastAppliedParamsRef.current) {
      return;
    }
    lastAppliedParamsRef.current = paramKey;

    const nextTab = parseTabParam(rawTabParam);
    const prevTab = activeTabRef.current;
    if (prevTab === "film" && nextTab !== "film" && videoRef.current) {
      if (!pendingSeekRef.current && Number.isFinite(videoRef.current.currentTime)) {
        lastFilmTimeRef.current = videoRef.current.currentTime;
        setCurrentTimeSec(videoRef.current.currentTime);
      }
    }
    if (nextTab === "film" && prevTab !== "film") {
      setVideoLoadFailed(false);
      if (lastFilmTimeRef.current > 0 && !pendingSeekRef.current) {
        pendingSeekRef.current = { timeSec: lastFilmTimeRef.current, shouldPlay: false };
      }
    }
    setActiveTab(nextTab);

    const nextAct = parseActParam(rawActParam, chapters.length);
    if (nextAct) {
      const target = chapters[nextAct - 1];
      if (target) {
        lastFilmTimeRef.current = target.startSec;
        setCurrentTimeSec(target.startSec);
        pendingSeekRef.current = { timeSec: target.startSec, shouldPlay: false };
      }
    }
  }, [rawTabParam, rawActParam, chapters]);

  const syncUrlParams = useCallback((actNumber: number, tab: LaunchExperienceTab) => {
    const nextTabParam = tab === "film" ? "" : tab;
    lastAppliedParamsRef.current = `${nextTabParam}|${actNumber}`;
    if (typeof window === "undefined" || !window.history?.replaceState) {
      return;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      params.set("act", String(actNumber));
      if (tab === "film") {
        params.delete("tab");
      } else {
        params.set("tab", tab);
      }
      const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    } catch {
      // Ignore history errors in constrained test environments
    }
  }, []);

  const applySeekToVideo = useCallback(
    (videoEl: HTMLVideoElement, timeSec: number, shouldPlay: boolean) => {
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
    },
    [reducedMotion, videoLoadFailed]
  );

  // Flush any pending seek once the film tab mounts or metadata is already loaded
  useEffect(() => {
    if (activeTab !== "film") return;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const pending = pendingSeekRef.current;
    if (pending) {
      if (videoEl.readyState >= 1) {
        pendingSeekRef.current = null;
      }
      applySeekToVideo(videoEl, pending.timeSec, pending.shouldPlay);
    }
  }, [activeTab, chapters, applySeekToVideo]);

  const handleSelectTab = (nextTab: LaunchExperienceTab) => {
    if (activeTab === "film" && nextTab !== "film" && videoRef.current) {
      if (!pendingSeekRef.current && Number.isFinite(videoRef.current.currentTime)) {
        lastFilmTimeRef.current = videoRef.current.currentTime;
        setCurrentTimeSec(videoRef.current.currentTime);
      }
    }
    if (nextTab === "film") {
      setVideoLoadFailed(false);
      if (activeTab !== "film" && lastFilmTimeRef.current > 0) {
        pendingSeekRef.current = { timeSec: lastFilmTimeRef.current, shouldPlay: false };
      }
    }
    setActiveTab(nextTab);
    syncUrlParams(activeActNumber, nextTab);
  };

  const handleJumpToChapter = (
    chapter: LaunchFilmChapter,
    chapterIndex: number,
    switchToFilm = false
  ) => {
    hasUserInteractedRef.current = true;
    const actNumber = chapterIndex + 1;
    lastFilmTimeRef.current = chapter.startSec;
    setCurrentTimeSec(chapter.startSec);
    syncUrlParams(actNumber, switchToFilm ? "film" : activeTab);

    if (switchToFilm) {
      pendingSeekRef.current = { timeSec: chapter.startSec, shouldPlay: true };
      setVideoLoadFailed(false);
      setActiveTab("film");
      return;
    }

    const videoEl = videoRef.current;
    pendingSeekRef.current = { timeSec: chapter.startSec, shouldPlay: true };
    if (videoEl) {
      applySeekToVideo(videoEl, chapter.startSec, true);
    }
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl(activeActNumber, activeTab);
    let copied = false;

    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } else if (typeof document !== "undefined") {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      }
    } catch {
      copied = false;
    }

    setCopyStatus(copied ? "copied" : "error");
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyStatus("idle");
    }, 2500);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = TAB_ORDER.indexOf(activeTab);
    let nextIdx = currentIdx;
    if (e.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % TAB_ORDER.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = TAB_ORDER.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const nextTab = TAB_ORDER[nextIdx];
    handleSelectTab(nextTab);
    document.getElementById(`launch-page-tab-${nextTab}`)?.focus();
  };

  return (
    <section
      aria-label="CoFounder.AI Launch Cinema"
      className="relative overflow-hidden py-10 sm:py-16 px-5 sm:px-8 lg:px-12"
    >
      {/* Subtle Obsidian-Gold cinema aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[380px] bg-[radial-gradient(circle,rgba(201,168,76,0.14),transparent_65%)] blur-3xl"
      />

      <div className="relative z-10 max-w-[1240px] mx-auto">
        {/* Top Bar & Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[rgba(201,168,76,0.16)]">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#928a79] hover:text-[#e8c97a] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[rgba(201,168,76,0.24)] bg-[#141410] text-[10px] font-mono uppercase tracking-[0.14em] text-[#e8c97a]">
              <Share2 className="w-3 h-3 text-[#c9a84c]" />
              <span>
                {activeChapter.act} · {formatFilmTimestamp(activeChapter.startSec)}
              </span>
            </span>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              aria-label={`Copy shareable link for ${activeChapter.act}`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[2px] border text-xs font-mono uppercase tracking-[0.1em] transition-colors ${
                copyStatus === "copied"
                  ? "border-[#e8c97a] bg-[#c9a84c]/20 text-[#e8c97a]"
                  : copyStatus === "error"
                    ? "border-rose-500/45 bg-rose-950/30 text-rose-200"
                    : "border-[rgba(201,168,76,0.3)] bg-[#141410] text-[#f5f0e8] hover:border-[#e8c97a] hover:text-[#e8c97a]"
              }`}
            >
              {copyStatus === "copied" ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#c9a84c]" />
                  <span>{copyStatus === "error" ? "Copy failed" : "Copy shareable link"}</span>
                </>
              )}
            </button>

            <span role="status" aria-live="polite" className="sr-only">
              {copyStatus === "copied"
                ? `Copied shareable link for ${activeChapter.act}`
                : copyStatus === "error"
                  ? "Unable to copy shareable link"
                  : ""}
            </span>
          </div>
        </div>

        {/* Cinema Header */}
        <header className="mt-8 max-w-3xl">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#c9a84c]">
            The Launch Cinema · 5 Min · Zero Equity · All Execution
          </p>
          <h1 className="mt-3 font-serif font-medium text-[#fbf7ef] text-[clamp(36px,5vw,68px)] leading-[0.98] tracking-tight">
            Built for momentum,{" "}
            <em className="text-[#c9a84c] italic font-normal">not busywork.</em>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#d4cfc4] font-light leading-relaxed max-w-2xl">
            Watch the 5-minute launch film with shareable act deep-links, explore the full
            manifesto, or step inside the Genie 4 interactive live world.
          </p>
        </header>

        {/* Accessible Tablist */}
        <div
          role="tablist"
          aria-label="Launch cinema sections"
          onKeyDown={handleTabKeyDown}
          className="mt-8 flex flex-wrap items-center gap-2 border-b border-[rgba(201,168,76,0.16)] pb-4"
        >
          {TAB_CONFIG.map(({ id, label, icon: Icon }) => {
            const isSelected = activeTab === id;
            return (
              <button
                key={id}
                id={`launch-page-tab-${id}`}
                type="button"
                role="tab"
                tabIndex={isSelected ? 0 : -1}
                aria-selected={isSelected}
                aria-controls={`launch-page-panel-${id}`}
                onClick={() => handleSelectTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-[2px] border text-xs font-mono uppercase tracking-[0.1em] transition-colors duration-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#e8c97a] focus-visible:ring-offset-1 focus-visible:ring-offset-[#0d0d0b] ${
                  isSelected
                    ? "border-[#c9a84c] bg-[#c9a84c]/18 text-[#e8c97a]"
                    : "border-[rgba(201,168,76,0.2)] bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] hover:border-[rgba(201,168,76,0.4)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Panel 1: Film Player + 5-Act Chapters + Active Narration */}
        {activeTab === "film" && (
          <div
            id="launch-page-panel-film"
            role="tabpanel"
            aria-labelledby="launch-page-tab-film"
            className="mt-6 space-y-6"
          >
            {reducedMotion && (
              <p
                role="status"
                className="text-xs text-[#d4cfc4] bg-[#141410] border border-[rgba(201,168,76,0.24)] px-3.5 py-2.5 rounded-[2px]"
              >
                Reduced motion preference is active — deep-linked chapters seek without
                autoplaying until you explicitly press play.
              </p>
            )}

            <div className="relative aspect-video w-full overflow-hidden rounded-[2px] border border-[rgba(201,168,76,0.34)] bg-[#090907] shadow-[0_28px_80px_rgba(0,0,0,0.6)]">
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
                  if (pendingSeekRef.current) {
                    return;
                  }
                  const nextTime = e.currentTarget.currentTime;
                  lastFilmTimeRef.current = nextTime;
                  setCurrentTimeSec(nextTime);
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
                  className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#090907]/92"
                >
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                    ZERO EQUITY · ZERO DRAMA · ALL EXECUTION
                  </p>
                  <p className="mt-2 font-serif text-2xl sm:text-3xl text-[#fbf7ef]">
                    Launch film stream is preparing
                  </p>
                  <p className="mt-2 max-w-md text-xs sm:text-sm text-[#928a79] leading-relaxed">
                    The 5-minute MP4 is still loading or unavailable in this environment. You
                    can explore all five acts below, read the full Launch Story, or enter the
                    Genie 4 Interactive Live World.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleSelectTab("story")}
                    >
                      Read Launch Story
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSelectTab("world")}
                    >
                      Explore Genie 4 World
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 5-Act Chapter Markers */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                  5-Act Chapter Markers
                </span>
                <span className="text-[11px] font-mono text-[#928a79]">
                  Current: {formatFilmTimestamp(currentTimeSec)} · Act {activeActNumber} of{" "}
                  {chapters.length}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {chapters.map((chapter, idx) => {
                  const isCurrent = activeChapter.id === chapter.id;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => handleJumpToChapter(chapter, idx)}
                      className={`p-3.5 rounded-[2px] border text-left transition-colors ${
                        isCurrent
                          ? "border-[#e8c97a] bg-[#221e12] text-[#fbf7ef]"
                          : "border-[rgba(201,168,76,0.2)] bg-[#141410] text-[#d4cfc4] hover:border-[#c9a84c]"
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

            {/* Active Chapter Narration Card */}
            <article
              data-testid="active-chapter-narration"
              className="p-5 sm:p-6 rounded-[2px] border border-[rgba(201,168,76,0.24)] bg-[#141410]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                <span>
                  {activeChapter.act} · {activeChapter.title}
                </span>
                <span className="text-[#928a79]">{activeChapter.voice}</span>
              </div>
              <p className="mt-2.5 text-sm sm:text-base text-[#d4cfc4] font-light leading-relaxed">
                {activeChapter.text}
              </p>
            </article>

            {/* Footer Action Strip */}
            <div className="pt-4 border-t border-[rgba(201,168,76,0.14)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={LAUNCH_FILM_VIDEO_SRC}
                  download="cofounder-ai-launch-film.mp4"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[2px] border border-[rgba(201,168,76,0.3)] bg-[#141410] hover:border-[#e8c97a] text-xs font-mono uppercase tracking-[0.1em] text-[#e8c97a] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download MP4</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleSelectTab("story")}
                  className="text-xs font-mono uppercase tracking-[0.1em] text-[#928a79] hover:text-[#fbf7ef] transition-colors"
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

        {/* Panel 2: Story Manifesto Pillars + 5-Act Transcript */}
        {activeTab === "story" && (
          <div
            id="launch-page-panel-story"
            role="tabpanel"
            aria-labelledby="launch-page-tab-story"
            className="mt-6 space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {LAUNCH_FILM_MANIFESTO_PILLARS.map((pillar) => (
                <div
                  key={pillar.label}
                  className="p-5 rounded-[2px] border border-[rgba(201,168,76,0.26)] bg-[#141410]"
                >
                  <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#e8c97a]">
                    {pillar.label}
                  </p>
                  <p className="mt-2 text-sm text-[#d4cfc4] font-light leading-relaxed">
                    {pillar.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              {chapters.map((chapter, idx) => (
                <article
                  key={chapter.id}
                  className="p-5 sm:p-6 rounded-[2px] border border-[rgba(201,168,76,0.2)] bg-[#141410]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                      <span>{chapter.act}</span>
                      <span className="text-[#928a79]">· {chapter.voice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToChapter(chapter, idx, true)}
                      className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[#e8c97a] hover:text-[#fbf7ef] transition-colors"
                    >
                      <Clock className="w-3 h-3" />
                      <span>Jump to {formatFilmTimestamp(chapter.startSec)}</span>
                    </button>
                  </div>
                  <h2 className="mt-2 font-serif text-2xl text-[#fbf7ef] font-medium">
                    {chapter.title}
                  </h2>
                  <p className="mt-2 text-sm text-[#d4cfc4] font-light leading-relaxed">
                    {chapter.text}
                  </p>
                </article>
              ))}
            </div>

            <div className="pt-4 border-t border-[rgba(201,168,76,0.14)] flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectTab("world")}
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

        {/* Panel 3: Optional Genie 4 Interactive Live World */}
        {activeTab === "world" && (
          <div
            id="launch-page-panel-world"
            role="tabpanel"
            aria-labelledby="launch-page-tab-world"
            className="mt-6 rounded-[2px] border border-[rgba(201,168,76,0.24)] bg-[#141410] p-5 sm:p-7"
          >
            <GenieWorldPreview />
          </div>
        )}
      </div>
    </section>
  );
};
