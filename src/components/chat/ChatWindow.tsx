"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ChatMessage, ExtendedChatMessage } from "./ChatMessage";
import { useStartup } from "@/context/StartupContext";
import { getByokHeaders } from "@/lib/ai/byok-client";
import { getAgentVoiceProfile } from "@/lib/ai/voice";
import {
  Send,
  Sparkles,
  AlertCircle,
  X,
  Trash2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  AudioLines,
} from "lucide-react";

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEMO_CHAT_KEY_PREFIX = "ai_cofounder_demo_chat_v1_";
const CHAT_FETCH_TIMEOUT_MS = 48_000;

function formatMessageTimestamp(rawTimestamp: unknown, rawCreatedAt: unknown): string {
  if (typeof rawTimestamp === "string" && rawTimestamp.trim()) {
    return rawTimestamp;
  }
  if (typeof rawCreatedAt === "string" || rawCreatedAt instanceof Date) {
    const date = new Date(rawCreatedAt);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
  }
  return "";
}

function normalizeMessages(
  rawMessages: unknown,
  fallbackAgent?: { displayName?: string; role?: string; avatar?: string }
): ExtendedChatMessage[] {
  if (!Array.isArray(rawMessages)) return [];
  const normalized: ExtendedChatMessage[] = [];
  for (let i = 0; i < rawMessages.length; i++) {
    const item = rawMessages[i];
    if (!item || typeof item !== "object") continue;
    const msg = item as Record<string, unknown>;
    if ((msg.sender !== "user" && msg.sender !== "ai") || typeof msg.text !== "string") {
      continue;
    }
    normalized.push({
      id: typeof msg.id === "string" && msg.id ? msg.id : `loaded-${i}-${Date.now()}`,
      sender: msg.sender,
      text: msg.text,
      timestamp: formatMessageTimestamp(msg.timestamp, msg.createdAt),
      agentName:
        typeof msg.agentName === "string"
          ? msg.agentName
          : msg.sender === "ai"
          ? fallbackAgent?.displayName
          : undefined,
      agentRole:
        typeof msg.agentRole === "string"
          ? msg.agentRole
          : msg.sender === "ai"
          ? fallbackAgent?.role
          : undefined,
      agentAvatar:
        typeof msg.agentAvatar === "string"
          ? msg.agentAvatar
          : msg.sender === "ai"
          ? fallbackAgent?.avatar
          : undefined,
      mode: typeof msg.mode === "string" ? msg.mode : undefined,
      provider: typeof msg.provider === "string" ? msg.provider : undefined,
      suggestedAction:
        msg.suggestedAction && typeof msg.suggestedAction === "object"
          ? (msg.suggestedAction as ExtendedChatMessage["suggestedAction"])
          : undefined,
    });
  }
  return normalized;
}

function readDemoMessages(agentId: string): ExtendedChatMessage[] | null {
  try {
    const raw = localStorage.getItem(`${DEMO_CHAT_KEY_PREFIX}${agentId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const normalized = normalizeMessages(parsed);
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}

function writeDemoMessages(agentId: string, messages: ExtendedChatMessage[]): void {
  try {
    localStorage.setItem(`${DEMO_CHAT_KEY_PREFIX}${agentId}`, JSON.stringify(messages));
  } catch {
    // ignore storage quota errors
  }
}

class HttpChatError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpChatError";
    this.status = status;
  }
}

function buildGreeting(
  founderName: string,
  projectName: string,
  progressPercent: number,
  weeklyGoal: string,
  agent?: { displayName?: string; role?: string; avatar?: string }
): ExtendedChatMessage {
  return {
    id: "msg-welcome",
    sender: "ai",
    agentName: agent?.displayName || "Alex Vanguard",
    agentRole: agent?.role || "Chief of Staff & Milestone Copilot",
    agentAvatar: agent?.avatar || "⚡",
    text: `Welcome back, ${founderName || "Founder"}. I've synced your workspace context for ${projectName} (${progressPercent}% roadmap progress).\n\nActive weekly target: ${weeklyGoal}\n\nSelect any co-founder above or ask a strategic question to stress-test your next move.`,
    timestamp: "Ready",
    suggestedAction: {
      label: "View Today's Priority Tasks",
      route: "/dashboard",
    },
  };
}

export const ChatWindow: React.FC = () => {
  const {
    project,
    milestones,
    agents,
    aiClone,
    orgKnowledge,
    integrations,
    isHydrated,
    isAuthenticated,
    activeWorkspaceId,
  } = useStartup();
  const searchParams = useSearchParams();

  const [messages, setMessages] = useState<ExtendedChatMessage[]>(() => [
    buildGreeting(
      project.founder.name,
      project.name,
      project.progressPercent,
      project.currentWeeklyGoal
    ),
  ]);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("vanguard-strategy");
  const selectedAgentIdRef = useRef<string>(selectedAgentId);
  selectedAgentIdRef.current = selectedAgentId;
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);
  const autoSpeakRef = useRef<boolean>(autoSpeak);
  autoSpeakRef.current = autoSpeak;
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingVoiceMessageId, setLoadingVoiceMessageId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0],
    [agents, selectedAgentId]
  );
  const activeVoiceProfile = useMemo(
    () => getAgentVoiceProfile(activeAgent?.id || selectedAgentId),
    [activeAgent?.id, selectedAgentId]
  );

  const releaseAudioObjectUrl = () => {
    if (audioObjectUrlRef.current && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
  };

  const stopVoicePlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    releaseAudioObjectUrl();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
    setLoadingVoiceMessageId(null);
  };

  const speakWithBrowserFallback = (
    messageId: string,
    text: string,
    agentId?: string
  ) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceNote("Voice playback is not supported in this browser.");
      setSpeakingMessageId(null);
      return;
    }
    const profile = getAgentVoiceProfile(agentId);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleSpeak = async (message: ExtendedChatMessage) => {
    if (speakingMessageId === message.id || loadingVoiceMessageId === message.id) {
      stopVoicePlayback();
      return;
    }

    stopVoicePlayback();
    setVoiceNote(null);
    setLoadingVoiceMessageId(message.id);

    const targetAgentId = activeAgent?.id || selectedAgentId;
    try {
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getByokHeaders(),
        },
        body: JSON.stringify({
          text: message.text,
          agentId: targetAgentId,
        }),
      });

      if (!res.ok) {
        throw new Error(`TTS HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        mode?: "gemini_tts" | "browser_tts";
        mimeType?: string;
        audioBase64?: string;
        fallbackText?: string;
      };

      setLoadingVoiceMessageId(null);

      if (data.mode === "gemini_tts" && data.audioBase64) {
        const mimeType = data.mimeType || "audio/wav";
        let audioSrc = `data:${mimeType};base64,${data.audioBase64}`;
        if (typeof window !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          const binary = window.atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
          audioObjectUrlRef.current = blobUrl;
          audioSrc = blobUrl;
        }
        const audio = new Audio(audioSrc);
        audioPlayerRef.current = audio;
        setSpeakingMessageId(message.id);
        audio.onended = () => {
          audioPlayerRef.current = null;
          releaseAudioObjectUrl();
          setSpeakingMessageId(null);
        };
        audio.onerror = () => {
          audioPlayerRef.current = null;
          releaseAudioObjectUrl();
          speakWithBrowserFallback(message.id, message.text, targetAgentId);
        };
        await audio.play();
        return;
      }

      speakWithBrowserFallback(
        message.id,
        data.fallbackText || message.text,
        targetAgentId
      );
    } catch {
      setLoadingVoiceMessageId(null);
      speakWithBrowserFallback(message.id, message.text, targetAgentId);
    }
  };

  const handleToggleMic = () => {
    setVoiceNote(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote(
        "Voice microphone input is not available in this browser; please type your question or use Chrome/Edge."
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    const prefixInput = input.trim();

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      const next = prefixInput ? `${prefixInput} ${transcript.trim()}` : transcript.trim();
      setInput(next);
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceNote("Microphone capture stopped or permission was denied.");
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  useEffect(() => {
    const audioRef = audioPlayerRef;
    const objUrlRef = audioObjectUrlRef;
    const recRef = recognitionRef;
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (
        objUrlRef.current &&
        typeof URL !== "undefined" &&
        typeof URL.revokeObjectURL === "function"
      ) {
        URL.revokeObjectURL(objUrlRef.current);
        objUrlRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      recRef.current?.stop();
    };
  }, []);

  // Sync selected agent from ?agent= query param (e.g. from VirtualOffice "Talk at Desk")
  useEffect(() => {
    const requestedAgent = searchParams.get("agent");
    if (requestedAgent && agents.some((a) => a.id === requestedAgent)) {
      setSelectedAgentId(requestedAgent);
    }
  }, [searchParams, agents]);

  // Load persisted messages per agentId (API when authenticated, localStorage in Demo Mode)
  useEffect(() => {
    if (!isHydrated) return;

    let cancelled = false;
    const controller = new AbortController();
    const greeting = buildGreeting(
      aiClone.founderName || project.founder.name,
      project.name,
      project.progressPercent,
      project.currentWeeklyGoal,
      activeAgent
    );

    if (isAuthenticated && activeWorkspaceId) {
      setIsLoadingHistory(true);
      setChatError(null);
      setThreadId(null);

      fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/chat?agentId=${encodeURIComponent(selectedAgentId)}`,
        { signal: controller.signal }
      )
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`Failed to load chat history (HTTP ${res.status})`);
          }
          return res.json();
        })
        .then((data) => {
          if (cancelled) return;
          setThreadId(typeof data?.threadId === "string" ? data.threadId : null);
          const loaded = normalizeMessages(data?.messages, activeAgent);
          if (loaded.length > 0) {
            setMessages(loaded);
            setHasInteracted(true);
          } else {
            setMessages([greeting]);
            setHasInteracted(false);
          }
        })
        .catch((err) => {
          if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
          setMessages([greeting]);
          setHasInteracted(false);
          setChatError(
            err instanceof Error ? err.message : "Unable to load saved chat history."
          );
        })
        .finally(() => {
          if (!cancelled) setIsLoadingHistory(false);
        });

      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    setThreadId(null);
    setIsLoadingHistory(false);
    const saved = readDemoMessages(selectedAgentId);
    if (saved && saved.length > 0) {
      setMessages(saved);
      setHasInteracted(true);
    } else {
      setMessages([greeting]);
      setHasInteracted(false);
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, isAuthenticated, activeWorkspaceId, selectedAgentId]);

  // Resync initial welcome greeting after localStorage hydration / onboarding if user hasn't chatted yet
  useEffect(() => {
    if (!isHydrated || hasInteracted || isLoadingHistory) return;
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "msg-welcome") {
        return [
          buildGreeting(
            aiClone.founderName || project.founder.name,
            project.name,
            project.progressPercent,
            project.currentWeeklyGoal,
            activeAgent
          ),
        ];
      }
      return prev;
    });
  }, [
    isHydrated,
    hasInteracted,
    isLoadingHistory,
    aiClone.founderName,
    project.founder.name,
    project.name,
    project.progressPercent,
    project.currentWeeklyGoal,
    activeAgent,
  ]);

  const presetQuestionsByAgent: Record<string, string[]> = {
    "vanguard-strategy": [
      `Review our 90-day execution milestone velocity.`,
      `What are the top 3 risks to our ${project.stage} phase?`,
      `How should I prioritize today's founder tasks?`,
    ],
    "scout-validation": [
      `Generate 5 Mom Test discovery questions for ${project.targetMarket}.`,
      `How do I test willingness-to-pay without quoting prices?`,
      `Analyze customer workarounds for: "${project.tagline}".`,
    ],
    "pulse-growth": [
      `Write a cold LinkedIn outreach angle for ${project.targetMarket}.`,
      `How do we get our first 200 qualified waitlist signups?`,
      `What hook should we use for our Product Hunt launch?`,
    ],
    "nexus-product": [
      `Which features should we cut from the MVP?`,
      `Design the minimal single-task prototype loop.`,
      `What telemetry events should we track on launch day?`,
    ],
  };

  const currentPresets = presetQuestionsByAgent[selectedAgentId] || [
    `How do we validate willingness-to-pay for ${project.name}?`,
    `What are the best customer discovery questions for ${project.targetMarket}?`,
    `Review our 90-day execution milestone velocity.`,
  ];

  useEffect(() => {
    if (hasInteracted || isTyping) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping, hasInteracted]);

  const handleSend = (textToSend?: string) => {
    const userQuery = (textToSend ?? input).trim();
    if (!userQuery || isTyping) return;

    setChatError(null);
    setHasInteracted(true);

    const userMsg: ExtendedChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text: userQuery,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const historySnapshot = messages.slice(-8).map((m) => ({
      sender: m.sender,
      text: m.text,
    }));

    const currentAgent = activeAgent;
    const targetAgentId = selectedAgentId;
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    if (!isAuthenticated) {
      writeDemoMessages(targetAgentId, nextWithUser);
    }
    if (!textToSend) setInput("");
    setIsTyping(true);

    const requestBody: Record<string, unknown> = {
      message: userQuery,
      threadId: threadId ?? undefined,
      workspaceId: activeWorkspaceId ?? undefined,
      agentId: currentAgent?.id || targetAgentId,
      agentName: currentAgent?.displayName,
      agentRole: currentAgent?.role,
      preferredProvider: integrations.preferredLlmProvider,
      history: historySnapshot,
      projectName: project.name,
      targetMarket: project.targetMarket,
      stage: project.stage,
      stream: true,
    };

    if (!isAuthenticated) {
      requestBody.systemPrompt = currentAgent?.systemPrompt;
      requestBody.aiCloneRules = {
        founderName: aiClone.founderName,
        founderRole: aiClone.founderRole,
        communicationTone: aiClone.communicationTone,
        decisionPrinciples: aiClone.decisionPrinciples,
        vetoRules: aiClone.vetoRules,
        pastMistakes: aiClone.pastMistakes,
      };
      requestBody.orgKnowledge = {
        companyIdentity: orgKnowledge.companyIdentity,
        brandVoice: orgKnowledge.brandVoice,
        valueProposition: orgKnowledge.valueProposition,
        targetAudience: orgKnowledge.targetICP,
        pricingTiers: orgKnowledge.pricingTiers,
        elevatorPitch: orgKnowledge.elevatorPitch,
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_FETCH_TIMEOUT_MS);
    const streamMsgId = `ai-msg-${Date.now()}`;
    let didStreamMessage = false;

    const getSuggestedAction = (targetId: string): ExtendedChatMessage["suggestedAction"] => {
      if (targetId === "scout-validation") {
        return { label: "Run Scout Discovery Routine", route: "/agents" };
      }
      if (targetId === "pulse-growth") {
        return { label: "View Growth Routines", route: "/agents" };
      }
      if (targetId === "nexus-product") {
        return { label: "Run Scope Reduction Audit", route: "/agents" };
      }
      return { label: "Open Founder Dashboard", route: "/dashboard" };
    };

    fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getByokHeaders(),
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          let serverError = "";
          try {
            const errBody = await res.json();
            if (typeof errBody?.error === "string" && errBody.error.trim()) {
              serverError = errBody.error;
            }
          } catch {
            // ignore non-JSON error body
          }

          if (res.status === 401) {
            throw new HttpChatError(
              401,
              serverError ||
                "Your session has expired. Please sign in again to continue chatting."
            );
          }
          if (res.status === 429) {
            throw new HttpChatError(
              429,
              serverError ||
                "Rate limit exceeded. Please wait a moment before sending another message."
            );
          }

          throw new Error(serverError || `API returned HTTP ${res.status}`);
        }

        const responseContentType = (res.headers.get("content-type") || "").toLowerCase();
        if (responseContentType.includes("text/plain") && res.body) {
          const streamThreadId = res.headers.get("x-chat-thread-id");
          if (streamThreadId && selectedAgentIdRef.current === targetAgentId) {
            setThreadId(streamThreadId);
          }
          const streamMode = res.headers.get("x-chat-mode") || "live_llm";
          const streamProvider = res.headers.get("x-chat-provider") || undefined;
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          const suggestedAction = getSuggestedAction(currentAgent?.id || targetAgentId);
          const timestamp = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          let accumulatedText = "";

          didStreamMessage = true;
          if (selectedAgentIdRef.current === targetAgentId) {
            setMessages((prev) => [
              ...prev,
              {
                id: streamMsgId,
                sender: "ai",
                agentName: currentAgent?.displayName,
                agentRole: currentAgent?.role,
                agentAvatar: currentAgent?.avatar,
                mode: streamMode,
                provider: streamProvider,
                text: "",
                timestamp,
                suggestedAction,
              },
            ]);
          }

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              accumulatedText += decoder.decode(value, { stream: true });
              if (selectedAgentIdRef.current === targetAgentId) {
                const nextText = accumulatedText;
                setMessages((prev) =>
                  prev.map((m) => (m.id === streamMsgId ? { ...m, text: nextText } : m))
                );
              }
            }
          }
          accumulatedText += decoder.decode();

          const finalStreamMsg: ExtendedChatMessage = {
            id: streamMsgId,
            sender: "ai",
            agentName: currentAgent?.displayName,
            agentRole: currentAgent?.role,
            agentAvatar: currentAgent?.avatar,
            mode: streamMode,
            provider: streamProvider,
            text: accumulatedText,
            timestamp,
            suggestedAction,
          };

          if (selectedAgentIdRef.current === targetAgentId) {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamMsgId ? finalStreamMsg : m))
            );
            if (!isAuthenticated) {
              writeDemoMessages(targetAgentId, [...nextWithUser, finalStreamMsg]);
            }
            if (autoSpeakRef.current && accumulatedText.trim()) {
              void handleToggleSpeak(finalStreamMsg);
            }
          }
          return null;
        }

        const data = await res.json();
        if (typeof data?.threadId === "string" && selectedAgentIdRef.current === targetAgentId) {
          setThreadId(data.threadId);
        }
        const resolvedName =
          typeof data.agent === "object" && data.agent?.name
            ? (data.agent.name as string)
            : typeof data.agent === "string"
            ? data.agent
            : currentAgent?.displayName;
        const resolvedRole =
          typeof data.agent === "object" && data.agent?.role
            ? (data.agent.role as string)
            : currentAgent?.role;

        return {
          text: data.message as string,
          agentName: resolvedName,
          agentRole: resolvedRole,
          mode: data.mode as string | undefined,
          provider: data.provider as string | undefined,
        };
      })
      .catch((err) => {
        if (didStreamMessage && selectedAgentIdRef.current === targetAgentId) {
          setMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
        }
        if (err instanceof HttpChatError) {
          setChatError(err.message);
          return null;
        }

        const isTimeout = err instanceof Error && err.name === "AbortError";
        setChatError(
          isTimeout
            ? "Chat request timed out after 48 seconds; showing offline co-founder guidance."
            : err instanceof Error
            ? `Chat endpoint unreachable (${err.message}); showing offline co-founder guidance.`
            : "Chat endpoint unreachable; showing offline co-founder guidance."
        );
        const fallbackAgentId = currentAgent?.id || targetAgentId;
        let fallbackText = "";
        if (fallbackAgentId === "scout-validation") {
          fallbackText = `[Scout • Customer Discovery]\n\nWhen speaking with ${project.targetMarket} regarding "${project.tagline}":\n\n1. Never pitch the solution upfront. Say: "We're researching how teams handle this today."\n2. Ask: "When was the last time this problem occurred?"\n3. "What have you already tried or purchased to solve it?"\n\nIf they haven't spent real time or money in the last 60 days, it is a low-urgency pain.`;
        } else if (fallbackAgentId === "pulse-growth") {
          fallbackText = `[Pulse • Growth & Outbound]\n\nFor ${project.name} targeting ${project.targetMarket}:\n\nSubject: Quick question about ${project.targetMarket.split(" ")[0] || "operations"}\n\n"Hey {Name} - noticed you lead {Area} at {Company}. We're building a lightweight framework for ${project.tagline}.\n\nNot pitching anything—just doing 15-min discovery with 5 founders this week to see how you solve this currently. Open to sharing your perspective?"\n\nThis simple zero-pitch angle converts cold leads at 28-34%.`;
        } else if (fallbackAgentId === "nexus-product") {
          fallbackText = `[Nexus • Product & Architecture]\n\nRuthless MVP Rule for ${project.name}:\n\nYour MVP must do ONE thing so well that users tolerate the lack of everything else. Strip custom settings, multi-user permissions, and billing tier toggles.\n\nDeliverable goal: A single happy path where ${project.targetMarket} achieves value in under 3 minutes.`;
        } else {
          fallbackText = `[${currentAgent?.displayName || "Alex Vanguard"} • ${currentAgent?.role || "Chief of Staff"}]\n\nStrategic perspective on "${userQuery}" for ${project.name}:\n\n1. Alignment: Verify this directly satisfies an active Month ${milestones.find((m) => m.status === "in_progress")?.month || 1} deliverable.\n2. Leverage: Don't spend more than 2 hours without external market validation.\n3. Standing Agent dispatch: Check our autonomous agents roster for specialized routines.`;
        }

        return {
          text: fallbackText,
          agentName: currentAgent?.displayName,
          agentRole: currentAgent?.role,
          mode: "offline_fallback",
          provider: undefined,
        };
      })
      .then((reply) => {
        if (!reply) return;
        const suggestedAction = getSuggestedAction(currentAgent?.id || targetAgentId);

        const aiMsg: ExtendedChatMessage = {
          id: streamMsgId,
          sender: "ai",
          agentName: reply.agentName,
          agentRole: reply.agentRole,
          agentAvatar: currentAgent?.avatar,
          mode: reply.mode,
          provider: reply.provider,
          text: reply.text,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          suggestedAction,
        };

        if (!isAuthenticated) {
          writeDemoMessages(targetAgentId, [...nextWithUser, aiMsg]);
        }
        if (selectedAgentIdRef.current === targetAgentId) {
          setMessages((prev) => [...prev, aiMsg]);
          if (autoSpeakRef.current) {
            void handleToggleSpeak(aiMsg);
          }
        }
      })
      .finally(() => {
        clearTimeout(timeoutId);
        setIsTyping(false);
      });
  };

  const handleClearChat = async () => {
    if (isTyping || isClearing) return;
    setChatError(null);
    const greeting = buildGreeting(
      aiClone.founderName || project.founder.name,
      project.name,
      project.progressPercent,
      project.currentWeeklyGoal,
      activeAgent
    );

    if (isAuthenticated && activeWorkspaceId) {
      setIsClearing(true);
      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/chat?agentId=${encodeURIComponent(selectedAgentId)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          throw new Error(`Failed to clear chat (HTTP ${res.status})`);
        }
        setThreadId(null);
        setHasInteracted(false);
        setMessages([greeting]);
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : "Failed to clear chat history."
        );
      } finally {
        setIsClearing(false);
      }
      return;
    }

    try {
      localStorage.removeItem(`${DEMO_CHAT_KEY_PREFIX}${selectedAgentId}`);
    } catch {
      // ignore storage errors
    }
    setThreadId(null);
    setHasInteracted(false);
    setMessages([greeting]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] rounded-[2px] bg-[#141410]/90 border border-[rgba(201,168,76,0.2)] backdrop-blur-xl overflow-hidden shadow-glass">
      {/* Chat Header */}
      <div className="p-4 border-b border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-[2px] flex items-center justify-center text-xl shadow-inner border border-[rgba(201,168,76,0.24)]"
            style={{ backgroundColor: `${activeAgent?.color || "#c9a84c"}20` }}
          >
            {activeAgent?.avatar || "⚡"}
          </div>
          <div>
            <h2 className="font-serif text-base font-medium text-[#fbf7ef] flex items-center gap-2">
              <span>{activeAgent?.displayName}</span>
              <span className="font-sans text-xs text-[#928a79] font-normal">
                ({activeAgent?.role})
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none" />
            </h2>
            <p className="text-[11px] text-[#928a79]">
              Active Project: <strong className="text-[#e8c97a]">{project.name}</strong> ({project.stage.toUpperCase()} Phase • {project.progressPercent}% Completed)
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            aria-pressed={autoSpeak}
            onClick={() => {
              const next = !autoSpeak;
              setAutoSpeak(next);
              if (!next) stopVoicePlayback();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border text-xs font-mono transition-colors ${
              autoSpeak
                ? "bg-[#c9a84c] text-[#17140c] border-[#e8c97a] font-bold"
                : "bg-[#141410] text-[#d4cfc4] border-[rgba(201,168,76,0.22)] hover:border-[#e8c97a]"
            }`}
            title={`Gemini Neural Voice: ${activeVoiceProfile.geminiVoiceName} (${activeVoiceProfile.voiceLabel})`}
          >
            {autoSpeak ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{autoSpeak ? "Auto-Voice ON" : "Auto-Voice"}</span>
          </button>
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.18)] text-[10px] font-mono text-[#e8c97a]">
            <AudioLines className="w-3 h-3" aria-hidden="true" />
            {activeVoiceProfile.geminiVoiceName} · {activeVoiceProfile.voiceLabel}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleClearChat()}
            disabled={isTyping || isClearing || isLoadingHistory}
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            aria-label="Clear chat history"
          >
            {isClearing ? "Clearing..." : "Clear Chat"}
          </Button>
          <Link
            href="/agents"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] text-xs text-[#e8c97a] border border-[rgba(201,168,76,0.24)] hover:border-[rgba(232,201,122,0.5)] transition-colors duration-200 smooth-spring"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>All Autonomous Agents</span>
          </Link>
        </div>
      </div>

      {/* Agent Switcher Bar */}
      <div className="px-4 py-2 bg-[#0d0d0b]/75 border-b border-[rgba(201,168,76,0.16)] flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#928a79] shrink-0">
          Consult With:
        </span>
        {agents.map((agent) => (
          <button
            type="button"
            key={agent.id}
            aria-pressed={selectedAgentId === agent.id}
            onClick={() => setSelectedAgentId(agent.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-xs font-semibold transition-colors duration-200 smooth-spring shrink-0 border ${
              selectedAgentId === agent.id
                ? "bg-[#c9a84c]/20 text-[#fbf7ef] border-[rgba(201,168,76,0.45)]"
                : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border-[rgba(201,168,76,0.14)] hover:border-[rgba(201,168,76,0.34)]"
            }`}
          >
            <span>{agent.avatar}</span>
            <span>{agent.displayName.split(" ")[0]}</span>
          </button>
        ))}
      </div>

      {/* Preset Question Pills */}
      <div className="px-4 py-2 bg-[#0d0d0b]/55 border-b border-[rgba(201,168,76,0.14)] overflow-x-auto flex items-center gap-2 text-xs no-scrollbar">
        <span className="text-[10px] font-mono uppercase font-bold tracking-[0.12em] text-[#928a79] shrink-0">
          Suggested:
        </span>
        {currentPresets.map((q, i) => (
          <button
            type="button"
            key={i}
            disabled={isTyping}
            onClick={() => handleSend(q)}
            className="px-2.5 py-1 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] text-[#d4cfc4] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)] hover:border-[rgba(201,168,76,0.38)] shrink-0 text-xs transition-colors duration-200 smooth-spring disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {q}
          </button>
        ))}
      </div>

      {chatError && (
        <div
          role="alert"
          className="mx-4 mt-3 px-3 py-2 rounded-[2px] bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{chatError}</span>
          </div>
          <button
            type="button"
            onClick={() => setChatError(null)}
            aria-label="Dismiss chat warning"
            className="p-0.5 rounded-[2px] hover:bg-amber-500/20"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-6">
        {messages.map((msg) => (
          <ChatMessage
            key={msg.id}
            message={msg}
            isSpeaking={speakingMessageId === msg.id}
            isLoadingVoice={loadingVoiceMessageId === msg.id}
            onToggleSpeak={(m) => void handleToggleSpeak(m)}
          />
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-[#e8c97a]">
            <Sparkles className="w-4 h-4 animate-spin motion-reduce:animate-none" />
            <span>
              {activeAgent?.displayName || "AI Co-Founder"} is analyzing your startup context...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/95">
        {voiceNote && (
          <div className="mb-2 px-3 py-1.5 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.28)] text-[11px] text-[#e8c97a] flex items-center justify-between gap-2">
            <span>{voiceNote}</span>
            <button
              type="button"
              onClick={() => setVoiceNote(null)}
              aria-label="Dismiss voice note"
              className="p-0.5 hover:text-[#fbf7ef]"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleMic}
            aria-pressed={isListening}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            className={`px-3 py-2.5 rounded-[2px] border transition-colors shrink-0 ${
              isListening
                ? "bg-rose-500/20 border-rose-400 text-rose-300 animate-pulse motion-reduce:animate-none"
                : "bg-[#141410] border-[rgba(201,168,76,0.24)] text-[#e8c97a] hover:border-[#e8c97a]"
            }`}
            title={isListening ? "Stop listening" : "Speak to AI Co-Founder"}
          >
            {isListening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="text"
            value={input}
            disabled={isTyping}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Message to AI Co-Founder"
            placeholder={
              isListening
                ? "Listening... speak your question"
                : "Ask anything or click Mic to speak: pricing, validation, MVP scope..."
            }
            className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] disabled:opacity-60 transition-colors"
          />
          <Button
            type="submit"
            size="md"
            variant="primary"
            disabled={!input.trim() || isTyping}
            rightIcon={<Send className="w-4 h-4" />}
          >
            {isTyping ? "Sending..." : "Send"}
          </Button>
        </form>

        <p className="mt-2 text-[10px] text-[#928a79] text-center">
          Advice is tailored for early-stage B2B/B2C SaaS validation. Backend LLM connectors configurable via <code className="text-[#d4cfc4] font-mono">.env.local</code>.
        </p>
      </div>
    </div>
  );
};
