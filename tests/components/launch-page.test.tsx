// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const { mockUseSearchParams } = vi.hoisted(() => ({
  mockUseSearchParams: vi.fn(() => new URLSearchParams()),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: mockUseSearchParams,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = {
      connect: vi.fn(),
    };
  },
}));

import { LaunchExperienceView } from "@/components/landing/LaunchExperienceView";

function createMockMatchMedia(matches: boolean) {
  return vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("LaunchExperienceView (/launch cinema page)", () => {
  const originalFetch = global.fetch;
  const originalMatchMedia = window.matchMedia;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.clearAllMocks();
    window.matchMedia = createMockMatchMedia(false);
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    window.history.replaceState(null, "", "/launch");
    global.fetch = vi.fn().mockResolvedValue(
      new Response("Not Found", { status: 404 })
    ) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: originalClipboard,
    });
    cleanup();
  });

  it("renders video src, poster, English VTT track, download link, and all 5 chapters", () => {
    render(<LaunchExperienceView />);

    const video = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    expect(video).toHaveAttribute("src", "/videos/launch-film.mp4");
    expect(video).toHaveAttribute("poster", "/videos/launch-film-poster.png");
    expect(video.autoplay).toBe(false);

    const track = video.querySelector("track");
    expect(track).not.toBeNull();
    expect(track).toHaveAttribute("kind", "subtitles");
    expect(track).toHaveAttribute("src", "/videos/launch-film.vtt");
    expect(track).toHaveAttribute("srcLang", "en");
    expect(track).toHaveAttribute("default");

    const downloadLink = screen.getByRole("link", { name: /download mp4/i });
    expect(downloadLink).toHaveAttribute("href", "/videos/launch-film.mp4");

    expect(
      screen.getByRole("button", { name: /act i.*manifesto & solo builder paradox/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /act ii.*day-one executive partner/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /act iii.*6-agent executive squad/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /act iv.*byok keys & existing ai project importer/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /act v.*governance, telemetry & cta/i })
    ).toBeInTheDocument();

    // Error fallback renders if the MP4 fails to load
    fireEvent.error(video);
    expect(screen.getByTestId("launch-film-fallback")).toBeInTheDocument();
  });

  it("deep-links ?act=3 to Act III, seeks on loadedmetadata without autoplaying, and copies shareable link", async () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams("act=3"));
    window.history.replaceState(null, "", "/launch?act=3");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<LaunchExperienceView />);

    const video = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    const playSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, "play", { configurable: true, value: playSpy });

    expect(screen.getByText(/Current: 02:00 · Act 3 of 5/i)).toBeInTheDocument();
    expect(screen.getByTestId("active-chapter-narration")).toHaveTextContent(
      /Act III.*6-Agent Executive Squad/i
    );

    // Firing loadedmetadata applies the deep-linked seek without triggering play()
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(120);
    expect(playSpy).not.toHaveBeenCalled();

    // Copy shareable link button writes exact /launch?act=3 URL and announces status
    const copyBtn = screen.getByRole("button", {
      name: /copy shareable link for act iii/i,
    });
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/launch?act=3`);
    await waitFor(() => {
      expect(screen.getByText(/link copied/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      /Copied shareable link for Act III/i
    );
  });

  it("supports Story manifesto tab, Genie 4 world tab, chapter jump-to-film, and keyboard tablist navigation", async () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams("act=3"));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<LaunchExperienceView />);

    // Keyboard navigation from Film -> Story -> World -> Story
    const filmTab = screen.getByRole("tab", { name: /watch film/i });
    filmTab.focus();
    fireEvent.keyDown(filmTab, { key: "ArrowRight" });

    const storyTab = screen.getByRole("tab", { name: /launch story/i });
    expect(storyTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-story"
    );
    expect(screen.getByText("Zero Equity")).toBeInTheDocument();
    expect(screen.getByText("Zero Drama")).toBeInTheDocument();
    expect(screen.getByText("All Execution")).toBeInTheDocument();

    // Share link while on Story tab includes &tab=story
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /copy shareable link for act iii/i })
      );
    });
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/launch?act=3&tab=story`
    );

    // ArrowRight moves to Genie 4 Interactive Live World tab
    fireEvent.keyDown(storyTab, { key: "ArrowRight" });
    const worldTab = screen.getByRole("tab", {
      name: /interactive live world/i,
    });
    expect(worldTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-world"
    );
    expect(screen.getByTestId("genie-world-preview")).toBeInTheDocument();

    // ArrowLeft returns to Story, then Jump to 03:00 opens Film tab at 180s
    fireEvent.keyDown(worldTab, { key: "ArrowLeft" });
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-story"
    );

    fireEvent.click(screen.getByRole("button", { name: /jump to 03:00/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-film"
    );
    const video = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    expect(video.currentTime).toBe(180);
  });

  it("shows reduced-motion notice and prevents play() on chapter click when prefers-reduced-motion is active", () => {
    window.matchMedia = createMockMatchMedia(true);

    render(<LaunchExperienceView />);

    expect(
      screen.getByText(/reduced motion preference is active/i)
    ).toBeInTheDocument();

    const video = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    const playSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, "play", { configurable: true, value: playSpy });

    fireEvent.click(
      screen.getByRole("button", { name: /act iv.*byok keys/i })
    );
    expect(video.currentTime).toBe(180);
    expect(playSpy).not.toHaveBeenCalled();
  });

  it("preserves and restores video playback timestamp when switching away from Watch Film and back", () => {
    render(<LaunchExperienceView />);

    const initialVideo = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    const playSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(initialVideo, "play", { configurable: true, value: playSpy });

    // Seek to 142s via timeupdate
    Object.defineProperty(initialVideo, "currentTime", {
      configurable: true,
      writable: true,
      value: 142,
    });
    fireEvent.timeUpdate(initialVideo);
    expect(screen.getByText(/Current: 02:22/i)).toBeInTheDocument();

    // Switch to Launch Story and then Genie 4 tab (unmounting <video>)
    fireEvent.click(screen.getByRole("tab", { name: /launch story/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-story"
    );
    fireEvent.click(screen.getByRole("tab", { name: /interactive live world/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "id",
      "launch-page-panel-world"
    );

    // Return to Watch Film: remounted <video> must seek back to 142s without autoplaying
    fireEvent.click(screen.getByRole("tab", { name: /watch film/i }));
    const remountedVideo = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    const remountPlaySpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(remountedVideo, "play", {
      configurable: true,
      value: remountPlaySpy,
    });

    // Simulate spurious 0 timeupdate before metadata loads — timestamp must not reset
    fireEvent.timeUpdate(remountedVideo);
    expect(screen.getByText(/Current: 02:22/i)).toBeInTheDocument();

    fireEvent.loadedMetadata(remountedVideo);
    expect(remountedVideo.currentTime).toBe(142);
    expect(remountPlaySpy).not.toHaveBeenCalled();
  });
});
