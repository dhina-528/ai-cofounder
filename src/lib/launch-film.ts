export interface LaunchFilmChapter {
  id: string;
  act: string;
  title: string;
  voice: string;
  startSec: number;
  endSec: number;
  text: string;
}

export const LAUNCH_FILM_VIDEO_SRC = "/videos/launch-film.mp4";
export const LAUNCH_FILM_VTT_SRC = "/videos/launch-film.vtt";
export const LAUNCH_FILM_MANIFEST_SRC = "/videos/launch-film-manifest.json";
export const LAUNCH_FILM_POSTER_SRC = "/videos/launch-film-poster.png";

export const DEFAULT_LAUNCH_FILM_CHAPTERS: LaunchFilmChapter[] = [
  {
    id: "act-1",
    act: "Act I",
    title: "Manifesto & Solo Builder Paradox",
    voice: "Founder Narrative",
    startSec: 0,
    endSec: 60,
    text: "Solo builders do not stall from a lack of prompts — they stall because every tool still waits on them to decide what happens next. Zero equity. Zero drama. All execution starts when your software stops acting like a passive spreadsheet and starts acting like a partner.",
  },
  {
    id: "act-2",
    act: "Act II",
    title: "Day-One Executive Partner",
    voice: "Jordan Ellis · CoFounder",
    startSec: 60,
    endSec: 120,
    text: "Meet an AI cofounder who holds your venture context from day one — aligning customer discovery, weekly priorities, and 90-day milestones inside five focused working rooms: Focus, Mission Control, Design Studio, Dev Shop, and Business Memory.",
  },
  {
    id: "act-3",
    act: "Act III",
    title: "6-Agent Executive Squad (Anu, Kavin, Yazhini, Arjun, Nila & Tamizh)",
    voice: "Executive Squad",
    startSec: 120,
    endSec: 180,
    text: "Behind your cofounder stands a six-specialist squad ready on command: Anu leads Strategy Core, Kavin runs Discovery Radar, Yazhini drives Growth & Outbound, Arjun architects Product & MVP scope, Nila models Runway & Pricing, and Tamizh guards Legal & Compliance.",
  },
  {
    id: "act-4",
    act: "Act IV",
    title: "BYOK Keys & Existing AI Project Importer",
    voice: "Arjun · Tech Architect",
    startSec: 180,
    endSec: 240,
    text: "Bring your own Gemini, OpenAI, or Anthropic keys in browser session storage or encrypted workspace vaults — and import prior ChatGPT exports, GitHub repos, or project notes in seconds so none of your earlier momentum is left behind.",
  },
  {
    id: "act-5",
    act: "Act V",
    title: "Governance, Telemetry & CTA",
    voice: "Anu · Strategy Core",
    startSec: 240,
    endSec: 300,
    text: "Every outbound action routes through approval gates, live runway telemetry, and persistent artifact memory. Start at $39/month with zero equity and build with a cofounder that never sleeps.",
  },
];

export const LAUNCH_FILM_MANIFESTO_PILLARS = [
  { label: "Zero Equity", detail: "Keep 100% ownership from idea to exit" },
  { label: "Zero Drama", detail: "6 specialists calibrated to your founder clone" },
  { label: "All Execution", detail: "90-day roadmaps, artifacts & approvals in one loop" },
] as const;

export function normalizeManifestChapters(raw: unknown): LaunchFilmChapter[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { chapters?: unknown }).chapters)
      ? (raw as { chapters: unknown[] }).chapters
      : null;

  if (!list || list.length === 0) {
    return DEFAULT_LAUNCH_FILM_CHAPTERS;
  }

  const valid = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => {
      const fallback =
        DEFAULT_LAUNCH_FILM_CHAPTERS[idx] ?? DEFAULT_LAUNCH_FILM_CHAPTERS[0];
      const startSec =
        typeof item.startSec === "number" && Number.isFinite(item.startSec) && item.startSec >= 0
          ? item.startSec
          : fallback.startSec;
      const endSec =
        typeof item.endSec === "number" && Number.isFinite(item.endSec) && item.endSec > startSec
          ? item.endSec
          : Math.max(startSec + 1, fallback.endSec);

      return {
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : `act-${idx + 1}`,
        act: typeof item.act === "string" && item.act.trim() ? item.act.trim() : `Act ${idx + 1}`,
        title:
          typeof item.title === "string" && item.title.trim()
            ? item.title.trim()
            : fallback.title,
        voice:
          typeof item.voice === "string" && item.voice.trim()
            ? item.voice.trim()
            : fallback.voice,
        startSec,
        endSec,
        text:
          typeof item.text === "string" && item.text.trim()
            ? item.text.trim()
            : fallback.text,
      };
    })
    .sort((a, b) => a.startSec - b.startSec);

  return valid.length > 0 ? valid : DEFAULT_LAUNCH_FILM_CHAPTERS;
}

export function findActiveChapter(
  chapters: LaunchFilmChapter[],
  currentTimeSec: number
): LaunchFilmChapter {
  if (chapters.length === 0) {
    return DEFAULT_LAUNCH_FILM_CHAPTERS[0];
  }
  const safeTime = Number.isFinite(currentTimeSec) && currentTimeSec >= 0 ? currentTimeSec : 0;
  const matched = chapters.find(
    (ch) => safeTime >= ch.startSec && safeTime < ch.endSec
  );
  if (matched) return matched;
  if (safeTime >= chapters[chapters.length - 1].endSec) {
    return chapters[chapters.length - 1];
  }
  let latestStarted = chapters[0];
  for (const ch of chapters) {
    if (ch.startSec <= safeTime) {
      latestStarted = ch;
    } else {
      break;
    }
  }
  return latestStarted;
}

export function formatFilmTimestamp(seconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
