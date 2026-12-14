"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { ChatMessage } from "./ChatMessage";
import { initialChatMessages, MockChatMessage } from "@/lib/mock-data";
import { useStartup } from "@/context/StartupContext";
import {
  Send,
  Sparkles,
  Globe,
  RotateCcw,
  Users,
} from "lucide-react";

const CHAT_STORAGE_KEY = "ai_cofounder_chat_v1";

function getSuggestedAction(agentId: string): MockChatMessage["suggestedAction"] {
  if (agentId === "scout-validation") {
    return { label: "Run Scout Discovery Routine", route: "/agents" };
  }
  if (agentId === "pulse-growth") {
    return { label: "View Growth Routines", route: "/agents" };
  }
  if (agentId === "nexus-product") {
    return { label: "Run Scope Reduction Audit", route: "/agents" };
  }
  return { label: "Open Founder Dashboard", route: "/dashboard" };
}

export const ChatWindow: React.FC = () => {
  const { project, milestones, tasks, agents, aiClone, orgKnowledge, integrations, isHydrated } =
    useStartup();
  const [messages, setMessages] = useState<MockChatMessage[]>(initialChatMessages);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("vanguard-strategy");
  const [useSearch, setUseSearch] = useState<boolean>(false);
  const [councilMode, setCouncilMode] = useState<boolean>(false);
  const [interactionIdsByAgent, setInteractionIdsByAgent] = useState<Record<string, string>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore invalid stored chat history
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, isHydrated]);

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
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const handleResetChat = () => {
    setMessages(initialChatMessages);
    setInteractionIdsByAgent({});
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleSend = async (textToSend?: string) => {
    const userQuery = (textToSend || input).trim();
    if (!userQuery || isTyping) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: MockChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text: userQuery,
      timestamp: nowTime,
    };

    const historySnapshot = messages.slice(-10).map((m) => ({
      role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
      text: m.text,
    }));

    const aiMsgId = `ai-msg-${Date.now() + 1}`;
    const shouldStream = !councilMode && integrations.preferredLlmProvider === "gemini";

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setIsTyping(true);

    const requestBody = {
      message: userQuery,
      agentId: selectedAgentId,
      agentDisplayName: activeAgent?.displayName,
      agentRole: activeAgent?.role,
      systemPrompt: activeAgent?.systemPrompt,
      project,
      projectName: project.name,
      targetMarket: project.targetMarket,
      stage: project.stage,
      aiClone,
      orgKnowledge,
      milestones,
      tasks,
      history: historySnapshot,
      previousInteractionId: interactionIdsByAgent[selectedAgentId],
      preferredProvider: integrations.preferredLlmProvider,
      useSearch: useSearch || selectedAgentId === "scout-validation",
      stream: shouldStream,
      council: councilMode,
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) throw new Error("API call returned non-200");

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        const placeholderMsg: MockChatMessage = {
          id: aiMsgId,
          sender: "ai",
          text: "",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          agentName: activeAgent?.displayName || "AI Co-Founder",
          suggestedAction: getSuggestedAction(selectedAgentId),
        };
        setMessages((prev) => [...prev, placeholderMsg]);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const lines = block.split("\n");
            let eventName = "message";
            let dataStr = "";
            for (const line of lines) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              if (line.startsWith("data:")) dataStr += line.slice(5).trim();
            }
            if (!dataStr) continue;

            try {
              const payload = JSON.parse(dataStr) as Record<string, unknown>;
              if (eventName === "delta" && typeof payload.delta === "string") {
                const deltaText = payload.delta;
                setMessages((prev) =>
                  prev.map((m) => (m.id === aiMsgId ? { ...m, text: m.text + deltaText } : m))
                );
              } else if (eventName === "thought" && typeof payload.delta === "string") {
                const thoughtDelta = payload.delta;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMsgId
                      ? { ...m, thoughtSummary: (m.thoughtSummary || "") + thoughtDelta }
                      : m
                  )
                );
              } else if (eventName === "sources" && Array.isArray(payload.sources)) {
                const sources = payload.sources as Array<{ title: string; url: string }>;
                setMessages((prev) =>
                  prev.map((m) => (m.id === aiMsgId ? { ...m, sources } : m))
                );
              } else if (eventName === "done") {
                const model = typeof payload.model === "string" ? payload.model : undefined;
                const interactionId =
                  typeof payload.interactionId === "string" ? payload.interactionId : undefined;
                if (interactionId) {
                  setInteractionIdsByAgent((prev) => ({
                    ...prev,
                    [selectedAgentId]: interactionId,
                  }));
                }
                if (model) {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === aiMsgId ? { ...m, model } : m))
                  );
                }
              }
            } catch {
              // Ignore malformed SSE chunk
            }
          }
        }
      } else {
        const data = (await res.json()) as {
          message: string;
          model?: string;
          agent?: string;
          interactionId?: string;
          thoughtSummary?: string;
          sources?: Array<{ title: string; url: string }>;
        };

        if (data.interactionId) {
          setInteractionIdsByAgent((prev) => ({
            ...prev,
            [selectedAgentId]: data.interactionId!,
          }));
        }

        const aiMsg: MockChatMessage = {
          id: aiMsgId,
          sender: "ai",
          text: data.message,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          agentName: data.agent || activeAgent?.displayName,
          model: data.model,
          thoughtSummary: data.thoughtSummary,
          sources: data.sources,
          suggestedAction: getSuggestedAction(selectedAgentId),
        };
        setMessages((prev) => [...prev, aiMsg]);
      }
    } catch {
      const fallbackMsg: MockChatMessage = {
        id: aiMsgId,
        sender: "ai",
        text: `[${activeAgent?.displayName || "Alex Vanguard"}] Could not reach /api/chat. Verify your server is running and try again.`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        agentName: activeAgent?.displayName,
        model: "offline-fallback",
        suggestedAction: getSuggestedAction(selectedAgentId),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsTyping(false);
    }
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

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setCouncilMode((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
              councilMode
                ? "bg-brand-violet/20 text-brand-violet border-brand-violet/40"
                : "bg-navy-900 text-slate-400 hover:text-white border-slate-700/60"
            }`}
            title="Run Alex Vanguard, Scout, and Nexus simultaneously on one decision"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Council {councilMode ? "On" : "Off"}</span>
          </button>

          <button
            type="button"
            onClick={() => setUseSearch((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
              useSearch
                ? "bg-brand-cyan/15 text-brand-cyan border-brand-cyan/40"
                : "bg-navy-900 text-slate-400 hover:text-white border-slate-700/60"
            }`}
            title="Enable Google Search Grounding for live market & competitor facts"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Web Grounding {useSearch ? "On" : "Off"}</span>
          </button>

          <button
            type="button"
            onClick={handleResetChat}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-900 hover:bg-slate-800 text-xs text-slate-400 hover:text-white border border-slate-700/60 transition-colors"
            title="Reset conversation thread"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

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
            key={agent.id}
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
            key={i}
            onClick={() => handleSend(q)}
            className="px-2.5 py-1 rounded-lg bg-navy-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 shrink-0 text-xs transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Message Stream */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-6">
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-brand-cyan">
            <Sparkles className="w-4 h-4 animate-spin" />
            <span>{activeAgent?.displayName || "AI Co-Founder"} is synthesizing with your KB & AI-Clone rules...</span>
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
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything: pricing strategy, customer validation, MVP scope, or marketing channels..."
            className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl bg-navy-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
          />
          <Button
            type="submit"
            size="md"
            variant="primary"
            disabled={!input.trim() || isTyping}
            rightIcon={<Send className="w-4 h-4" />}
          >
            Send
          </Button>
        </form>

        <p className="mt-2 text-[10px] text-slate-400 text-center">
          Grounded in your Org KB, Founder AI-Clone rules, and active 90-day milestones. Provider:{" "}
          <code className="text-slate-300 font-mono">{integrations.preferredLlmProvider}</code>.
        </p>
      </div>
    </div>
  );
};
