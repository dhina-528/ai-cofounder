"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI, type InteractionWebRTCConnection } from "@google/genai";
import { Button } from "@/components/ui/Button";
import {
  clearStoredByokKey,
  getByokHeaders,
  getStoredByokKeys,
  maskClientKeyHint,
  setStoredByokKey,
} from "@/lib/ai/byok-client";
import { getPrefersReducedMotion } from "@/lib/launch-film";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  KeyRound,
  Loader2,
  Play,
  Send,
  Square,
  AlertTriangle,
} from "lucide-react";

const GENIE_MAX_SECONDS = 120;

const KEY_MAP: Record<string, string> = {
  KeyW: "key_w",
  KeyA: "key_a",
  KeyS: "key_s",
  KeyD: "key_d",
  ArrowUp: "arrow_up",
  ArrowDown: "arrow_down",
  ArrowLeft: "arrow_left",
  ArrowRight: "arrow_right",
};

export interface GenieWorldPreset {
  id: string;
  label: string;
  prompt: string;
}

export const GENIE_WORLD_PRESETS: GenieWorldPreset[] = [
  {
    id: "atelier",
    label: "Founder Atelier",
    prompt:
      "First-person view walking through a warm obsidian-and-brushed-gold startup atelier at dusk, holographic 90-day strategy boards glowing softly above glass tables. Audio: calm footsteps on honed stone, faint parchment rustle, quiet architectural room tone.",
  },
  {
    id: "bridge",
    label: "Mission Control Bridge",
    prompt:
      "First-person view walking along an elevated glass bridge inside a midnight-gold mission control studio overlooking a rain-washed skyline at twilight. Audio: crisp footsteps on glass, subtle brass chime, light rain tapping windowpanes.",
  },
  {
    id: "war-room",
    label: "6-Agent War Room",
    prompt:
      "First-person view stepping into a circular minimalist war room with six illuminated pedestal tables displaying live roadmaps and runway ledgers. Audio: measured footsteps on dark oak, soft paper shuffle, subtle chime.",
  },
];

type GenieStatus = "idle" | "connecting" | "live" | "stopping" | "error";

interface GenieSessionResponse {
  interactionId?: string;
  authToken?: string;
  maxDurationSeconds?: number;
  error?: string;
  code?: string;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export interface GenieWorldPreviewProps {
  onStatusChange?: (status: GenieStatus) => void;
}

export const GenieWorldPreview: React.FC<GenieWorldPreviewProps> = ({
  onStatusChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<InteractionWebRTCConnection | null>(null);
  const interactionIdRef = useRef<string | null>(null);
  const eventLoopRef = useRef<Promise<void> | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);
  const abortLaunchRef = useRef(false);
  const completingRef = useRef(false);
  const launchAttemptIdRef = useRef(0);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    GENIE_WORLD_PRESETS[0].id
  );
  const [worldPrompt, setWorldPrompt] = useState<string>(
    GENIE_WORLD_PRESETS[0].prompt
  );
  const [steeringText, setSteeringText] = useState("");
  const [status, setStatus] = useState<GenieStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(GENIE_MAX_SECONDS);
  const [activeInputs, setActiveInputs] = useState<string[]>([]);
  const [byokInput, setByokInput] = useState("");
  const [hasSessionByokKey, setHasSessionByokKey] = useState<boolean>(false);
  const [byokHint, setByokHint] = useState<string>("");
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    mountedRef.current = true;
    const stored = getStoredByokKeys();
    setHasSessionByokKey(Boolean(stored.google));
    setByokHint(stored.google ? maskClientKeyHint(stored.google) : "");
    setReducedMotion(getPrefersReducedMotion());

    let mq: MediaQueryList | null = null;
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener?.("change", onChange);
    }

    return () => {
      mountedRef.current = false;
      mq?.removeEventListener?.("change", onChange);
    };
  }, []);

  const updateStatus = useCallback(
    (next: GenieStatus) => {
      if (mountedRef.current) {
        setStatus(next);
      }
      onStatusChange?.(next);
    },
    [onStatusChange]
  );

  const releaseAllKeys = useCallback(() => {
    const activeSession = sessionRef.current;
    if (activeSession && heldKeysRef.current.size > 0) {
      for (const input of heldKeysRef.current) {
        void activeSession
          .send({
            event_type: "user_action",
            action: "key_up",
            input,
          })
          .catch(() => {});
      }
    }
    heldKeysRef.current.clear();
    if (mountedRef.current) {
      setActiveInputs([]);
    }
  }, []);

  const cancelServerInteraction = useCallback(async (interactionId: string) => {
    try {
      await fetch("/api/ai/genie-session", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...getByokHeaders(),
        },
        body: JSON.stringify({ interactionId }),
        keepalive: true,
      });
    } catch {
      // Best-effort server cleanup
    }
  }, []);

  const stopSession = useCallback(async () => {
    abortLaunchRef.current = true;
    launchAttemptIdRef.current += 1;
    if (completingRef.current) return;
    completingRef.current = true;

    const activeSession = sessionRef.current;
    const activeId = interactionIdRef.current;
    const activeLoop = eventLoopRef.current;

    if (mountedRef.current && activeSession) {
      updateStatus("stopping");
    }

    releaseAllKeys();

    sessionRef.current = null;
    interactionIdRef.current = null;
    eventLoopRef.current = null;

    if (videoRef.current && "srcObject" in videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore jsdom or read-only media errors
      }
    }

    try {
      if (activeSession) {
        await activeSession.complete();
        if (activeLoop) {
          let timedOut = false;
          await Promise.race([
            activeLoop,
            new Promise<void>((resolve) =>
              setTimeout(() => {
                timedOut = true;
                resolve();
              }, 2500)
            ),
          ]);
          if (timedOut) {
            try {
              activeSession.detach?.();
            } catch {
              // Best-effort local transport detach
            }
            if (activeId) {
              await cancelServerInteraction(activeId);
            }
          }
        }
      } else if (activeId) {
        await cancelServerInteraction(activeId);
      }
    } catch {
      if (activeId) {
        await cancelServerInteraction(activeId);
      }
    } finally {
      completingRef.current = false;
      if (mountedRef.current) {
        setRemainingSec(GENIE_MAX_SECONDS);
        updateStatus("idle");
      }
    }
  }, [cancelServerInteraction, releaseAllKeys, updateStatus]);

  // Attach/detach global keyboard controls only while live
  useEffect(() => {
    if (status !== "live") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
        return;
      }
      const input = KEY_MAP[e.code];
      const activeSession = sessionRef.current;
      if (!input || !activeSession || heldKeysRef.current.has(input)) return;
      e.preventDefault();
      heldKeysRef.current.add(input);
      setActiveInputs(Array.from(heldKeysRef.current));
      void activeSession
        .send({
          event_type: "user_action",
          action: "key_down",
          input,
        })
        .catch(() => {});
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const input = KEY_MAP[e.code];
      const activeSession = sessionRef.current;
      if (!input || !heldKeysRef.current.delete(input)) return;
      e.preventDefault();
      setActiveInputs(Array.from(heldKeysRef.current));
      if (activeSession) {
        void activeSession
          .send({
            event_type: "user_action",
            action: "key_up",
            input,
          })
          .catch(() => {});
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAllKeys);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAllKeys);
      releaseAllKeys();
    };
  }, [releaseAllKeys, status]);

  // Bounded 120-second session timer
  useEffect(() => {
    if (status !== "live") return;

    const interval = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          void stopSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [status, stopSession]);

  // Mandatory unmount + pagehide/beforeunload teardown so billing always stops
  useEffect(() => {
    const heldKeys = heldKeysRef.current;

    const teardownActiveSession = () => {
      abortLaunchRef.current = true;
      launchAttemptIdRef.current += 1;
      const activeSession = sessionRef.current;
      const activeId = interactionIdRef.current;
      sessionRef.current = null;
      interactionIdRef.current = null;
      eventLoopRef.current = null;
      heldKeys.clear();

      if (activeSession) {
        void activeSession.complete().catch(() => {
          if (activeId) {
            void cancelServerInteraction(activeId);
          }
        });
        if (activeId) {
          void cancelServerInteraction(activeId);
        }
      } else if (activeId) {
        void cancelServerInteraction(activeId);
      }
    };

    const onPageExit = () => {
      if (sessionRef.current || interactionIdRef.current) {
        teardownActiveSession();
      }
    };

    window.addEventListener("pagehide", onPageExit);
    window.addEventListener("beforeunload", onPageExit);

    return () => {
      window.removeEventListener("pagehide", onPageExit);
      window.removeEventListener("beforeunload", onPageExit);
      teardownActiveSession();
    };
  }, [cancelServerInteraction]);

  const handleSaveByokKey = () => {
    const clean = byokInput.trim();
    if (clean.length < 8) return;
    setStoredByokKey("google", clean);
    setHasSessionByokKey(true);
    setByokHint(maskClientKeyHint(clean));
    setByokInput("");
  };

  const handleClearByokKey = () => {
    clearStoredByokKey("google");
    setHasSessionByokKey(false);
    setByokHint("");
  };

  const handleStartWorld = async () => {
    if (status === "connecting" || status === "live" || status === "stopping") {
      return;
    }

    const trimmedPrompt = worldPrompt.trim();
    if (!trimmedPrompt) {
      setErrorMsg("Enter a world prompt before launching Genie 4.");
      setErrorCode("EMPTY_PROMPT");
      updateStatus("error");
      return;
    }

    const attemptId = ++launchAttemptIdRef.current;
    abortLaunchRef.current = false;
    setErrorMsg(null);
    setErrorCode(null);
    setRemainingSec(GENIE_MAX_SECONDS);
    updateStatus("connecting");

    const isStaleAttempt = () =>
      attemptId !== launchAttemptIdRef.current ||
      abortLaunchRef.current ||
      !mountedRef.current;

    let mintedInteractionId: string | null = null;

    try {
      const resp = await fetch("/api/ai/genie-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getByokHeaders(),
        },
        body: JSON.stringify({}),
      });

      const payload = (await resp.json().catch(() => ({}))) as GenieSessionResponse;

      if (isStaleAttempt()) {
        if (resp.ok && payload.interactionId) {
          await cancelServerInteraction(payload.interactionId);
        }
        return;
      }

      if (!resp.ok || !payload.interactionId || !payload.authToken) {
        const message =
          payload.error ||
          `Genie 4 session could not be created (HTTP ${resp.status}).`;
        if (mountedRef.current) {
          setErrorMsg(message);
          setErrorCode(payload.code ?? `HTTP_${resp.status}`);
          updateStatus("error");
        }
        return;
      }

      mintedInteractionId = payload.interactionId;
      interactionIdRef.current = mintedInteractionId;

      const clientAi = new GoogleGenAI({
        apiKey: payload.authToken,
        apiVersion: "v1beta",
      });

      const session = await clientAi.interactions.connect(
        mintedInteractionId,
        { transport: "webrtc", api_version: "v1beta" },
        { timeout_ms: 30_000 }
      );

      if (isStaleAttempt()) {
        if (interactionIdRef.current === mintedInteractionId) {
          interactionIdRef.current = null;
        }
        await session.complete().catch(() => cancelServerInteraction(mintedInteractionId!));
        return;
      }

      sessionRef.current = session;

      if (videoRef.current) {
        session.transport.setVideoElement(videoRef.current);
      }

      const failActiveStream = (message: string, code: string) => {
        if (
          attemptId !== launchAttemptIdRef.current ||
          completingRef.current ||
          sessionRef.current !== session
        ) {
          return;
        }
        releaseAllKeys();
        sessionRef.current = null;
        interactionIdRef.current = null;
        eventLoopRef.current = null;
        if (mountedRef.current) {
          setErrorMsg(message);
          setErrorCode(code);
          setRemainingSec(GENIE_MAX_SECONDS);
          updateStatus("error");
        }
        void session.complete().catch(() => {
          if (mintedInteractionId) {
            void cancelServerInteraction(mintedInteractionId);
          }
        });
      };

      const eventLoop = (async () => {
        try {
          for await (const event of session.receive()) {
            const eventType = (event as { event_type?: string }).event_type;
            if (eventType === "error") {
              const errObj = (event as { error?: { message?: string } }).error;
              failActiveStream(
                errObj?.message || "Genie 4 stream encountered an error.",
                "GENIE_STREAM_ERROR"
              );
              break;
            } else if (
              eventType === "interaction.cancelled" ||
              eventType === "interaction.canceled"
            ) {
              failActiveStream(
                "Genie 4 session was cancelled by the server.",
                "GENIE_SESSION_CANCELED"
              );
              break;
            } else if (eventType === "interaction.completed") {
              break;
            }
          }
        } catch (streamErr) {
          const msg =
            streamErr instanceof Error
              ? streamErr.message
              : "Genie 4 WebRTC stream closed unexpectedly.";
          failActiveStream(msg, "GENIE_STREAM_CLOSED");
        }
      })();
      eventLoopRef.current = eventLoop;

      // Mandatory initial world_setup before any user_action or steering
      await session.send({
        event_type: "world_setup",
        world_prompt: { text: trimmedPrompt },
      });

      if (isStaleAttempt()) {
        if (sessionRef.current === session) {
          await stopSession();
        } else {
          await session.complete().catch(() => cancelServerInteraction(mintedInteractionId!));
        }
        return;
      }

      if (typeof payload.maxDurationSeconds === "number" && payload.maxDurationSeconds > 0) {
        setRemainingSec(payload.maxDurationSeconds);
      }
      updateStatus("live");
    } catch (err) {
      if (isStaleAttempt()) {
        if (mintedInteractionId) {
          await cancelServerInteraction(mintedInteractionId);
        }
        return;
      }
      if (sessionRef.current) {
        await sessionRef.current.complete().catch(() => {});
        sessionRef.current = null;
      } else if (mintedInteractionId) {
        await cancelServerInteraction(mintedInteractionId);
      }
      interactionIdRef.current = null;
      eventLoopRef.current = null;

      if (mountedRef.current) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to connect to Genie 4 WebRTC stream.";
        setErrorMsg(message);
        setErrorCode("GENIE_CONNECT_FAILED");
        updateStatus("error");
      }
    }
  };

  const handleSteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeSession = sessionRef.current;
    const text = steeringText.trim();
    if (!activeSession || !text || status !== "live") return;
    setSteeringText("");
    try {
      await activeSession.send(text);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to steer live world."
      );
    }
  };

  const triggerVirtualInput = (input: string, action: "key_down" | "key_up") => {
    const activeSession = sessionRef.current;
    if (!activeSession || status !== "live") return;
    if (action === "key_down") {
      if (heldKeysRef.current.has(input)) return;
      heldKeysRef.current.add(input);
    } else {
      heldKeysRef.current.delete(input);
    }
    setActiveInputs(Array.from(heldKeysRef.current));
    void activeSession
      .send({
        event_type: "user_action",
        action,
        input,
      })
      .catch(() => {});
  };

  return (
    <div
      data-testid="genie-world-preview"
      data-status={status}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            <span>Genie 4 Interactive World · 16:9 WebRTC · 24 FPS</span>
          </p>
          <p className="mt-1 text-xs text-[#928a79]">
            Step inside an interactive 3D founder world powered by{" "}
            <code className="text-[#e8c97a]">models/genie-4</code>. Sessions cap at{" "}
            {GENIE_MAX_SECONDS}s and stop billing immediately on Stop or exit.
          </p>
        </div>

        {status === "live" && (
          <div className="px-3 py-1 rounded-[2px] border border-[#c9a84c]/50 bg-[#1f1c12] text-xs font-mono text-[#e8c97a]">
            LIVE · {remainingSec}s left
          </div>
        )}
      </div>

      {reducedMotion && status === "idle" && (
        <div
          role="status"
          className="p-3 rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#0d0d0b] text-xs text-[#d4cfc4]"
        >
          Reduced motion preference detected: Genie 4 never auto-plays and only streams
          after you click <strong>Launch Live World</strong>.
        </div>
      )}

      {/* Video Viewport */}
      <div className="relative aspect-video w-full overflow-hidden rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#090907]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          aria-label="Genie 4 Interactive World stream"
          className="w-full h-full object-cover"
        />

        {status !== "live" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#090907]/85">
            {status === "connecting" ? (
              <div className="space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#e8c97a] mx-auto" />
                <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#e8c97a]">
                  Minting ephemeral token &amp; opening WebRTC world...
                </p>
              </div>
            ) : status === "stopping" ? (
              <div className="space-y-2">
                <Loader2 className="w-7 h-7 animate-spin text-[#c9a84c] mx-auto" />
                <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#d4cfc4]">
                  Completing Genie 4 session &amp; closing billing...
                </p>
              </div>
            ) : (
              <div className="max-w-md space-y-3">
                <p className="font-serif text-2xl text-[#fbf7ef]">
                  Explore the Obsidian-Gold Atelier
                </p>
                <p className="text-xs text-[#928a79] leading-relaxed">
                  Use <kbd className="px-1.5 py-0.5 bg-[#141410] border border-[rgba(201,168,76,0.25)] text-[#e8c97a]">W</kbd>{" "}
                  <kbd className="px-1.5 py-0.5 bg-[#141410] border border-[rgba(201,168,76,0.25)] text-[#e8c97a]">A</kbd>{" "}
                  <kbd className="px-1.5 py-0.5 bg-[#141410] border border-[rgba(201,168,76,0.25)] text-[#e8c97a]">S</kbd>{" "}
                  <kbd className="px-1.5 py-0.5 bg-[#141410] border border-[rgba(201,168,76,0.25)] text-[#e8c97a]">D</kbd>{" "}
                  or Arrow keys to walk through the generated world and send live steering prompts.
                </p>
              </div>
            )}
          </div>
        )}

        {status === "live" && activeInputs.length > 0 && (
          <div className="absolute left-3 bottom-3 px-2.5 py-1 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.3)] text-[10px] font-mono uppercase text-[#e8c97a]">
            Input: {activeInputs.join(", ")}
          </div>
        )}
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-[2px] border border-rose-500/35 bg-rose-950/30 text-xs text-rose-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-rose-100">{errorMsg}</p>
            {errorCode && (
              <p className="mt-0.5 text-[10px] font-mono uppercase tracking-[0.12em] text-rose-300/80">
                Code: {errorCode}
              </p>
            )}
          </div>
        </div>
      )}

      {/* World Presets & Prompt Controls */}
      <div className="space-y-3 p-4 rounded-[2px] border border-[rgba(201,168,76,0.18)] bg-[#0d0d0b]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79]">
            World Preset:
          </span>
          {GENIE_WORLD_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={status === "live" || status === "connecting"}
              onClick={() => {
                setSelectedPresetId(preset.id);
                setWorldPrompt(preset.prompt);
                if (status === "error") {
                  setErrorMsg(null);
                  setErrorCode(null);
                  updateStatus("idle");
                }
              }}
              className={`px-2.5 py-1 rounded-[2px] text-[11px] font-mono border transition-colors ${
                selectedPresetId === preset.id
                  ? "border-[#c9a84c] bg-[#c9a84c]/15 text-[#e8c97a]"
                  : "border-[rgba(201,168,76,0.2)] text-[#928a79] hover:text-[#fbf7ef]"
              } disabled:opacity-50`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div>
          <label
            htmlFor="genie-world-prompt"
            className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79] mb-1.5"
          >
            World Setup Prompt
          </label>
          <textarea
            id="genie-world-prompt"
            value={worldPrompt}
            onChange={(e) => {
              setWorldPrompt(e.target.value);
              if (status === "error") {
                setErrorMsg(null);
                setErrorCode(null);
                updateStatus("idle");
              }
            }}
            disabled={status === "live" || status === "connecting"}
            rows={2}
            className="w-full rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] px-3 py-2 text-xs text-[#f5f0e8] placeholder-[#928a79] focus:outline-none focus:border-[#c9a84c] disabled:opacity-60"
          />
        </div>

        {/* Optional Session BYOK Gemini Key */}
        <div className="pt-2 border-t border-[rgba(201,168,76,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-[#928a79]">
            <KeyRound className="w-3.5 h-3.5 text-[#c9a84c]" />
            {hasSessionByokKey ? (
              <span>
                Session Gemini BYOK active ({byokHint})
              </span>
            ) : (
              <span>Optional: use your own paid-tier Gemini key (sessionStorage only)</span>
            )}
          </div>
          {hasSessionByokKey ? (
            <button
              type="button"
              onClick={handleClearByokKey}
              className="text-[11px] font-mono uppercase tracking-[0.1em] text-rose-300 hover:text-rose-200 self-start sm:self-auto"
            >
              Clear Session Key
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="password"
                aria-label="Optional Gemini BYOK Key"
                placeholder="AIza..."
                value={byokInput}
                onChange={(e) => setByokInput(e.target.value)}
                className="w-44 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] px-2.5 py-1 text-xs text-[#f5f0e8] focus:outline-none focus:border-[#c9a84c]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveByokKey}
                disabled={byokInput.trim().length < 8}
              >
                Use Key
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {status === "live" || status === "connecting" ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void stopSession()}
              leftIcon={<Square className="w-3.5 h-3.5 fill-current" />}
            >
              Stop World
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void handleStartWorld()}
              isLoading={status === "stopping"}
              leftIcon={<Play className="w-3.5 h-3.5 fill-current" />}
            >
              Launch Live World
            </Button>
          )}
        </div>

        {/* Tactile WASD / Arrow Controls */}
        <div
          role="group"
          aria-label="Interactive world movement controls"
          className="flex items-center gap-1.5"
        >
          {(
            [
              { input: "key_w", label: "Move forward (W)", icon: ArrowUp },
              { input: "key_a", label: "Strafe left (A)", icon: ArrowLeft },
              { input: "key_s", label: "Move backward (S)", icon: ArrowDown },
              { input: "key_d", label: "Strafe right (D)", icon: ArrowRight },
            ] as const
          ).map(({ input, label, icon: Icon }) => (
            <button
              key={input}
              type="button"
              aria-label={label}
              disabled={status !== "live"}
              onMouseDown={() => triggerVirtualInput(input, "key_down")}
              onMouseUp={() => triggerVirtualInput(input, "key_up")}
              onMouseLeave={() => triggerVirtualInput(input, "key_up")}
              onTouchStart={() => triggerVirtualInput(input, "key_down")}
              onTouchEnd={() => triggerVirtualInput(input, "key_up")}
              className={`w-8 h-8 rounded-[2px] border flex items-center justify-center transition-colors ${
                activeInputs.includes(input)
                  ? "border-[#e8c97a] bg-[#c9a84c]/25 text-[#fbf7ef]"
                  : "border-[rgba(201,168,76,0.25)] bg-[#141410] text-[#d4cfc4] hover:border-[#c9a84c]"
              } disabled:opacity-40`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </div>

      {/* Mid-session steering input */}
      <form onSubmit={handleSteerSubmit} className="flex items-center gap-2">
        <input
          type="text"
          aria-label="Steer live world"
          placeholder={
            status === "live"
              ? "Steer the world mid-session (e.g., 'Golden sunlight streams through tall windows')..."
              : "Launch a live world session to send real-time steering prompts..."
          }
          value={steeringText}
          onChange={(e) => setSteeringText(e.target.value)}
          disabled={status !== "live"}
          className="flex-1 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] px-3 py-2 text-xs text-[#f5f0e8] placeholder-[#928a79] focus:outline-none focus:border-[#c9a84c] disabled:opacity-50"
        />
        <Button
          type="submit"
          variant="outline"
          size="sm"
          disabled={status !== "live" || !steeringText.trim()}
          rightIcon={<Send className="w-3.5 h-3.5" />}
        >
          Steer
        </Button>
      </form>
    </div>
  );
};
