"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Send, Bot, Plus, AlertTriangle, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface ChatMsg {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  agentKey?: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  agentKey: string;
  updatedAt: string;
}

const AGENTS = [
  { key: "ALEX", label: "ALEX • Strategy & Ops" },
  { key: "SCOUT", label: "SCOUT • Research & Discovery" },
  { key: "PULSE", label: "PULSE • Marketing & Growth" },
  { key: "NEXUS", label: "NEXUS • Product & Tech" },
  { key: "FINN", label: "FINN • Finance & Business" },
  { key: "LEGALIS", label: "LEGALIS • Legal Research" },
];

export default function ChatPage() {
  const { activeWorkspaceId } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [agentKey, setAgentKey] = useState("ALEX");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerConfigured, setProviderConfigured] = useState<boolean>(true);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d) => setProviderConfigured(Boolean(d.anyConfigured)))
      .catch(() => {});
  }, []);

  const loadConversations = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/conversations`);
    if (res.ok) {
      const data = await res.json();
      setConversations(data.conversations || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const selectConversation = async (id: string) => {
    if (!activeWorkspaceId) return;
    setActiveConvId(id);
    const res = await fetch(
      `/api/workspaces/${activeWorkspaceId}/conversations?conversationId=${id}`
    );
    if (res.ok) {
      const data = await res.json();
      setMessages(data.conversation?.messages || []);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !input.trim() || streaming) return;

    const userText = input.trim();
    setInput("");
    setError(null);
    setStreaming(true);

    const tempUser: ChatMsg = { id: `u-${Date.now()}`, role: "USER", content: userText };
    const tempAssistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      tempUser,
      { id: tempAssistantId, role: "ASSISTANT", content: "", agentKey },
    ]);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          conversationId: activeConvId,
          agentKey,
          message: userText,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || "Failed to get AI response.");
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
        setStreaming(false);
        return;
      }

      const convIdHeader = res.headers.get("X-Conversation-Id");
      if (convIdHeader && !activeConvId) {
        setActiveConvId(convIdHeader);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: accumulated } : m
            )
          );
        }
      }
      await loadConversations();
    } catch {
      setError("Network error during AI streaming.");
    } finally {
      setStreaming(false);
    }
  };

  return (
    <WorkspaceShell
      title="AI Co-Founder Chat"
      subtitle="Streaming, workspace-aware strategic partner with persistent memory & tool calling."
      actions={
        <button
          onClick={() => {
            setActiveConvId(undefined);
            setMessages([]);
          }}
          className="px-3.5 py-2 rounded-xl bg-navy-800 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          New Thread
        </button>
      }
    >
      {!providerConfigured && (
        <div className="mb-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            No AI provider API key is configured on the server (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`). Responses will not be simulated.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[calc(100vh-14rem)]">
        {/* Conversation History */}
        <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-4 overflow-y-auto space-y-2 hidden lg:block">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Conversation History
          </div>
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500">No conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => selectConversation(c.id)}
                className={`w-full text-left p-2.5 rounded-xl text-xs transition ${
                  activeConvId === c.id
                    ? "bg-brand-cyan/15 border border-brand-cyan/30 text-white"
                    : "text-slate-300 hover:bg-navy-800"
                }`}
              >
                <div className="font-medium truncate">{c.title}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{c.agentKey}</div>
              </button>
            ))
          )}
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-3 rounded-2xl bg-navy-900/80 border border-slate-800 flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-brand-cyan" />
              <span className="text-xs font-semibold text-white">Active Co-Founder:</span>
              <select
                value={agentKey}
                onChange={(e) => setAgentKey(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-navy-950 border border-slate-700 text-xs text-white"
              >
                {AGENTS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-4">
            {messages.length === 0 && (
              <div className="text-center py-12 max-w-md mx-auto">
                <Sparkles className="w-8 h-8 text-brand-cyan mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-white mb-1">
                  Start a strategic conversation
                </h3>
                <p className="text-xs text-slate-400">
                  I have full context on your startup profile, milestones, tasks, and past decisions. Ask me to prioritize today, review pricing, or create tasks.
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "USER" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    m.role === "USER"
                      ? "bg-gradient-to-r from-brand-cyan/20 to-brand-violet/20 border border-brand-cyan/30 text-white"
                      : "bg-navy-950 border border-slate-800 text-slate-200"
                  }`}
                >
                  {m.role === "ASSISTANT" && m.agentKey && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-brand-cyan mb-1">
                      {m.agentKey}
                    </div>
                  )}
                  {m.content || (streaming ? "Thinking..." : "")}
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className="mx-4 mb-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSend} className="p-3.5 border-t border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask your AI Co-Founder for strategic advice, tasks, or decisions..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-cyan"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{streaming ? "Streaming..." : "Send"}</span>
            </button>
          </form>
        </div>
      </div>
    </WorkspaceShell>
  );
}
