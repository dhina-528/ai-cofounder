"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ChatMessage, ExtendedChatMessage } from "./ChatMessage";
import { useStartup } from "@/context/StartupContext";
import { Send, Sparkles, AlertCircle, X, Trash2 } from "lucide-react";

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

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0],
    [agents, selectedAgentId]
  );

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

    fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
        const targetId = currentAgent?.id || targetAgentId;
        let suggestedAction: ExtendedChatMessage["suggestedAction"] = undefined;
        if (targetId === "scout-validation") {
          suggestedAction = { label: "Run Scout Discovery Routine", route: "/agents" };
        } else if (targetId === "pulse-growth") {
          suggestedAction = { label: "View Growth Routines", route: "/agents" };
        } else if (targetId === "nexus-product") {
          suggestedAction = { label: "Run Scope Reduction Audit", route: "/agents" };
        } else {
          suggestedAction = { label: "Open Founder Dashboard", route: "/dashboard" };
        }

        const aiMsg: ExtendedChatMessage = {
          id: `ai-msg-${Date.now()}`,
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
    <div className="flex flex-col h-[calc(100vh-8rem)] rounded-2xl bg-navy-900/60 border border-slate-800/80 backdrop-blur-xl overflow-hidden shadow-glass">
      {/* Chat Header */}
      <div className="p-4 border-b border-slate-800 bg-navy-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-inner border border-white/10"
            style={{ backgroundColor: `${activeAgent?.color || "#8b5cf6"}20` }}
          >
            {activeAgent?.avatar || "⚡"}
          </div>
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>{activeAgent?.displayName}</span>
              <span className="text-xs text-slate-400 font-normal">
                ({activeAgent?.role})
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </h2>
            <p className="text-[11px] text-slate-400">
              Active Project: <strong className="text-brand-cyan">{project.name}</strong> ({project.stage.toUpperCase()} Phase • {project.progressPercent}% Completed)
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 self-start sm:self-center">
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
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-slate-800 text-xs text-brand-cyan border border-slate-700/60 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>All Autonomous Agents</span>
          </Link>
        </div>
      </div>

      {/* Agent Switcher Bar */}
      <div className="px-4 py-2 bg-navy-950/60 border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
          Consult With:
        </span>
        {agents.map((agent) => (
          <button
            type="button"
            key={agent.id}
            aria-pressed={selectedAgentId === agent.id}
            onClick={() => setSelectedAgentId(agent.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shrink-0 ${
              selectedAgentId === agent.id
                ? "bg-gradient-to-r from-brand-violet/25 to-brand-cyan/20 text-white border border-brand-cyan/40 shadow-sm"
                : "bg-navy-900/60 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            <span>{agent.avatar}</span>
            <span>{agent.displayName.split(" ")[0]}</span>
          </button>
        ))}
      </div>

      {/* Preset Question Pills */}
      <div className="px-4 py-2 bg-navy-950/40 border-b border-slate-800/60 overflow-x-auto flex items-center gap-2 text-xs no-scrollbar">
        <span className="text-[10px] uppercase font-bold text-slate-500 shrink-0">
          Suggested:
        </span>
        {currentPresets.map((q, i) => (
          <button
            type="button"
            key={i}
            disabled={isTyping}
            onClick={() => handleSend(q)}
            className="px-2.5 py-1 rounded-lg bg-navy-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 shrink-0 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {q}
          </button>
        ))}
      </div>

      {chatError && (
        <div
          role="alert"
          className="mx-4 mt-3 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{chatError}</span>
          </div>
          <button
            type="button"
            onClick={() => setChatError(null)}
            aria-label="Dismiss chat warning"
            className="p-0.5 rounded hover:bg-amber-500/20"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-6">
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-brand-cyan">
            <Sparkles className="w-4 h-4 animate-spin" />
            <span>
              {activeAgent?.displayName || "AI Co-Founder"} is analyzing your startup context...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-slate-800 bg-navy-950/90">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            disabled={isTyping}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Message to AI Co-Founder"
            placeholder="Ask anything: pricing strategy, customer validation, MVP scope, or marketing channels..."
            className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl bg-navy-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan disabled:opacity-60"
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

        <p className="mt-2 text-[10px] text-slate-400 text-center">
          Advice is tailored for early-stage B2B/B2C SaaS validation. Backend LLM connectors configurable via <code className="text-slate-300 font-mono">.env.local</code>.
        </p>
      </div>
    </div>
  );
};
