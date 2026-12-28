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

const {
  mockClientConnect,
  mockClientCtor,
  mockSessionSend,
  mockSessionComplete,
  mockSessionCancel,
  mockSetVideoElement,
  mockSessionReceive,
} = vi.hoisted(() => ({
  mockClientConnect: vi.fn(),
  mockClientCtor: vi.fn(),
  mockSessionSend: vi.fn(),
  mockSessionComplete: vi.fn(),
  mockSessionCancel: vi.fn(),
  mockSetVideoElement: vi.fn(),
  mockSessionReceive: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = {
      connect: mockClientConnect,
    };
    constructor(opts: unknown) {
      mockClientCtor(opts);
    }
  },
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

import { HowItWorks } from "@/components/landing/HowItWorks";
import { GenieWorldPreview } from "@/components/landing/GenieWorldPreview";
import { setStoredByokKey, clearAllStoredByokKeys } from "@/lib/ai/byok-client";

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

function makeMockGenieSession() {
  async function* emptyEvents() {
    // Keep generator open briefly then terminate when mocked
    yield { event_type: "interaction.completed" };
  }

  mockSessionReceive.mockImplementation(() => emptyEvents());

  return {
    id: "int_mock_1",
    transport: {
      setVideoElement: mockSetVideoElement,
    },
    send: mockSessionSend,
    complete: mockSessionComplete,
    cancel: mockSessionCancel,
    receive: mockSessionReceive,
  };
}

describe("Launch Film Modal & Genie 4 Interactive World Preview", () => {
  const originalFetch = global.fetch;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    clearAllStoredByokKeys();
    window.matchMedia = createMockMatchMedia(false);
    mockSessionSend.mockResolvedValue(undefined);
    mockSessionComplete.mockResolvedValue(undefined);
    mockSessionCancel.mockResolvedValue(undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    window.matchMedia = originalMatchMedia;
    cleanup();
  });

  it("renders Launch Film modal with video, VTT subtitles, fallback 5-act chapters, chapter seeking, and story tab", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response("Not Found", { status: 404 })
    ) as typeof fetch;

    render(<HowItWorks />);

    // Open via the #launch-film video preview button
    fireEvent.click(
      screen.getByRole("button", { name: /play the 5-minute launch film/i })
    );

    const dialog = await screen.findByRole("dialog", {
      name: /the launch film & story/i,
    });
    expect(dialog).toBeInTheDocument();

    const video = screen.getByLabelText("CoFounder.AI 5-minute launch film") as HTMLVideoElement;
    expect(video).toHaveAttribute("src", "/videos/launch-film.mp4");
    expect(video).toHaveAttribute("poster", "/videos/launch-film-poster.png");
    expect(video.autoplay).toBe(false);

    const track = video.querySelector("track");
    expect(track).not.toBeNull();
    expect(track).toHaveAttribute("kind", "subtitles");
    expect(track).toHaveAttribute("src", "/videos/launch-film.vtt");
    expect(track).toHaveAttribute("default");

    const downloadLink = screen.getByRole("link", { name: /download mp4/i });
    expect(downloadLink).toHaveAttribute("href", "/videos/launch-film.mp4");

    // Verify all 5 default acts render even when manifest returns 404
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

    // Clicking Act III jumps video.currentTime to 120s
    const playSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, "play", { configurable: true, value: playSpy });

    fireEvent.click(
      screen.getByRole("button", { name: /act iii.*6-agent executive squad/i })
    );
    expect(video.currentTime).toBe(120);
    expect(screen.getByText(/Current: 02:00/i)).toBeInTheDocument();

    // Simulate missing/unavailable MP4 stream error gracefully
    fireEvent.error(video);
    expect(screen.getByTestId("launch-film-fallback")).toBeInTheDocument();

    // Switch to Launch Story tab
    fireEvent.click(screen.getByRole("tab", { name: /launch story/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "launch-panel-story");
    expect(screen.getByText("Zero Equity")).toBeInTheDocument();
    expect(screen.getByText("All Execution")).toBeInTheDocument();

    // Clicking Jump to 03:00 returns to film tab and seeks video.currentTime to 180s
    fireEvent.click(screen.getByRole("button", { name: /jump to 03:00/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "launch-panel-film");
    const remountedVideo = screen.getByLabelText(
      "CoFounder.AI 5-minute launch film"
    ) as HTMLVideoElement;
    expect(remountedVideo.currentTime).toBe(180);

    // Keyboard ArrowRight / ArrowLeft switches tabs in role="tablist"
    const filmTab = screen.getByRole("tab", { name: /watch film/i });
    filmTab.focus();
    fireEvent.keyDown(filmTab, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: /launch story/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("loads custom chapters from /videos/launch-film-manifest.json and respects prefers-reduced-motion", async () => {
    window.matchMedia = createMockMatchMedia(true);

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: "custom-1",
            act: "Act I",
            title: "Custom Manifesto Chapter",
            voice: "Anu",
            startSec: 0,
            endSec: 45,
            text: "Custom synced manifest line.",
          },
          {
            id: "custom-2",
            act: "Act II",
            title: "Custom Partner Chapter",
            voice: "Kavin",
            startSec: 45,
            endSec: 90,
            text: "Second synced manifest line.",
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as typeof fetch;

    render(<HowItWorks />);

    // Open directly via "Read the launch story"
    fireEvent.click(screen.getByRole("button", { name: /read the launch story/i }));
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "launch-panel-story");

    await waitFor(() => {
      expect(screen.getByText("Custom Manifesto Chapter")).toBeInTheDocument();
    });

    // Switch to Watch Film tab and verify reduced motion prevents auto-playing
    fireEvent.click(screen.getByRole("tab", { name: /watch film/i }));
    const video = screen.getByLabelText("CoFounder.AI 5-minute launch film") as HTMLVideoElement;
    const playSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, "play", { configurable: true, value: playSpy });

    expect(
      screen.getByText(/reduced motion preference is active/i)
    ).toBeInTheDocument();
    expect(video.autoplay).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: /act ii.*custom partner chapter/i })
    );
    expect(video.currentTime).toBe(45);
    expect(playSpy).not.toHaveBeenCalled();
  });

  it("connects Genie 4 via WebRTC, sends world_setup first, wires WASD & steering, and calls session.complete() on Stop and unmount", async () => {
    setStoredByokKey("google", "AIzaSessionByokKey9999");

    const mockSession = makeMockGenieSession();
    mockClientConnect.mockResolvedValue(mockSession);

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/ai/genie-session") {
        return new Response(
          JSON.stringify({
            interactionId: "int_webrtc_99",
            authToken: "auth_tokens/ephemeral_99",
            maxDurationSeconds: 120,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const { unmount } = render(<GenieWorldPreview />);

    // Must never auto-start on mount
    expect(mockClientConnect).not.toHaveBeenCalled();
    expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
      "data-status",
      "idle"
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });

    await waitFor(() => {
      expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
        "data-status",
        "live"
      );
    });

    // Verify BYOK header was sent to mint ephemeral token
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/ai/genie-session",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-byok-gemini-key": "AIzaSessionByokKey9999",
        }),
      })
    );

    // Verify browser client authenticated with ephemeral token and connected over WebRTC
    expect(mockClientCtor).toHaveBeenCalledWith({
      apiKey: "auth_tokens/ephemeral_99",
      apiVersion: "v1beta",
    });
    expect(mockClientConnect).toHaveBeenCalledWith(
      "int_webrtc_99",
      { transport: "webrtc", api_version: "v1beta" },
      { timeout_ms: 30_000 }
    );
    expect(mockSetVideoElement).toHaveBeenCalledTimes(1);

    // Mandatory world_setup must be the first send()
    expect(mockSessionSend.mock.calls[0]?.[0]).toEqual({
      event_type: "world_setup",
      world_prompt: {
        text: expect.stringContaining("obsidian-and-brushed-gold startup atelier"),
      },
    });

    // Keyboard WASD controls (ignoring repeats)
    fireEvent.keyDown(window, { code: "KeyW", repeat: false });
    fireEvent.keyDown(window, { code: "KeyW", repeat: true });
    expect(mockSessionSend).toHaveBeenCalledWith({
      event_type: "user_action",
      action: "key_down",
      input: "key_w",
    });

    // Typing inside the steering input must NOT dispatch WASD user_action
    const steerInput = screen.getByLabelText("Steer live world");
    steerInput.focus();
    fireEvent.keyDown(steerInput, { code: "KeyA", repeat: false });
    expect(mockSessionSend).not.toHaveBeenCalledWith({
      event_type: "user_action",
      action: "key_down",
      input: "key_a",
    });

    // Blur releases held key_w
    fireEvent(window, new Event("blur"));
    expect(mockSessionSend).toHaveBeenCalledWith({
      event_type: "user_action",
      action: "key_up",
      input: "key_w",
    });

    // Mid-session steering text
    fireEvent.change(steerInput, {
      target: { value: "Golden lanterns ignite along the glass bridge." },
    });
    await act(async () => {
      fireEvent.submit(steerInput.closest("form")!);
    });
    expect(mockSessionSend).toHaveBeenCalledWith(
      "Golden lanterns ignite along the glass bridge."
    );

    // Stop button calls await session.complete()
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /stop world/i }));
    });
    expect(mockSessionComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
      "data-status",
      "idle"
    );

    // Relaunch and verify unmount also calls session.complete() to stop billing
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });
    await waitFor(() => {
      expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
        "data-status",
        "live"
      );
    });

    unmount();
    expect(mockSessionComplete).toHaveBeenCalledTimes(2);
  });

  it("displays structured 402/503 errors cleanly and cancels minted interaction if WebRTC connect fails", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error:
            "Genie 4 Live World requires a paid-tier Gemini API key (Tier 1+ with billing enabled).",
          code: "GENIE_PAID_TIER_REQUIRED",
        }),
        { status: 402, headers: { "Content-Type": "application/json" } }
      )
    ) as typeof fetch;

    render(<GenieWorldPreview />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent(/paid-tier Gemini API key/i);
    expect(screen.getByText(/GENIE_PAID_TIER_REQUIRED/i)).toBeInTheDocument();

    // Now simulate POST succeeding then WebRTC connect() failing -> must DELETE cleanup
    mockClientConnect.mockRejectedValueOnce(new Error("WebRTC SDP rejected"));
    global.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(
          JSON.stringify({
            interactionId: "int_orphan_cleanup",
            authToken: "auth_tokens/orphan_tok",
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ cancelled: true }), { status: 200 });
    }) as typeof fetch;

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/ai/genie-session",
        expect.objectContaining({
          method: "DELETE",
          body: JSON.stringify({ interactionId: "int_orphan_cleanup" }),
        })
      );
    });
  });

  it("prevents launch-cancel-relaunch race condition, transitions to error on stream failure, and triggers pagehide cleanup", async () => {
    let resolveFirstConnect: ((val: ReturnType<typeof makeMockGenieSession>) => void) | null = null;
    const firstSession = makeMockGenieSession();
    const firstCompleteSpy = vi.fn().mockResolvedValue(undefined);
    firstSession.complete = firstCompleteSpy;

    const secondSession = makeMockGenieSession();
    const secondCompleteSpy = vi.fn().mockResolvedValue(undefined);
    secondSession.complete = secondCompleteSpy;

    // Simulate stream error on secondSession when triggered later
    let emitStreamError: (() => void) | null = null;
    secondSession.receive = vi.fn(() => {
      async function* streamWithError() {
        await new Promise<void>((resolve) => {
          emitStreamError = resolve;
        });
        yield {
          event_type: "error",
          error: { message: "WebRTC media channel dropped" },
        };
      }
      return streamWithError();
    });

    let postCount = 0;
    global.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        postCount += 1;
        return new Response(
          JSON.stringify({
            interactionId: `int_race_${postCount}`,
            authToken: `auth_tokens/race_${postCount}`,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ cancelled: true }), { status: 200 });
    }) as typeof fetch;

    mockClientConnect
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstConnect = resolve;
          })
      )
      .mockResolvedValueOnce(secondSession);

    render(<GenieWorldPreview />);

    // 1. Start first launch (connect stays pending)
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });
    expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
      "data-status",
      "connecting"
    );

    // 2. Stop while connecting, then immediately start second launch
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /stop world/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });

    await waitFor(() => {
      expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
        "data-status",
        "live"
      );
    });

    // 3. Now stale first connect resolves -> must be completed/discarded without touching secondSession
    await act(async () => {
      resolveFirstConnect?.(firstSession);
      await Promise.resolve();
    });
    expect(firstCompleteSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
      "data-status",
      "live"
    );

    // 4. Mid-stream error transitions UI out of "live" to "error" and completes session
    await act(async () => {
      emitStreamError?.();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
        "data-status",
        "error"
      );
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /WebRTC media channel dropped/i
    );
    expect(secondCompleteSpy).toHaveBeenCalledTimes(1);

    // 5. Relaunch with a clean session and verify pagehide triggers billing cleanup
    const thirdSession = makeMockGenieSession();
    const thirdCompleteSpy = vi.fn().mockResolvedValue(undefined);
    thirdSession.complete = thirdCompleteSpy;
    mockClientConnect.mockResolvedValueOnce(thirdSession);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /launch live world/i }));
    });
    await waitFor(() => {
      expect(screen.getByTestId("genie-world-preview")).toHaveAttribute(
        "data-status",
        "live"
      );
    });

    fireEvent(window, new Event("pagehide"));
    expect(thirdCompleteSpy).toHaveBeenCalledTimes(1);
  });
});
