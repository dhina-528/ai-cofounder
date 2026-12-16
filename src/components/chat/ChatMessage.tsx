import React from "react";
import Link from "next/link";
import { MockChatMessage } from "@/lib/mock-data";
import { Sparkles, ArrowRight, User, Volume2, Square, Loader2 } from "lucide-react";

export interface ExtendedChatMessage extends MockChatMessage {
  agentName?: string;
  agentRole?: string;
  agentAvatar?: string;
  mode?: string;
  provider?: string;
}

interface ChatMessageProps {
  message: ExtendedChatMessage;
  isSpeaking?: boolean;
  isLoadingVoice?: boolean;
  onToggleSpeak?: (message: ExtendedChatMessage) => void;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  isSpeaking = false,
  isLoadingVoice = false,
  onToggleSpeak,
}) => {
  const isAi = message.sender === "ai";
  const senderLabel = isAi ? message.agentName || "AI Co-Founder" : "You (Founder)";

  return (
    <div className={`flex gap-3.5 ${isAi ? "items-start" : "items-start flex-row-reverse"}`}>
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
          isAi
            ? "bg-navy-900 border-brand-cyan/40 text-brand-cyan shadow-sm shadow-brand-cyan/20"
            : "bg-navy-800 border-slate-700 text-slate-300"
        }`}
      >
        {isAi ? (
          message.agentAvatar ? (
            <span className="text-sm">{message.agentAvatar}</span>
          ) : (
            <Sparkles className="w-4 h-4" />
          )
        ) : (
          <User className="w-4 h-4" />
        )}
      </div>

      {/* Message Bubble */}
      <div className={`max-w-2xl space-y-2 ${isAi ? "text-left" : "text-right"}`}>
        <div
          className={`flex flex-wrap items-center gap-2 text-[10px] text-slate-400 ${
            isAi ? "" : "justify-end"
          }`}
        >
          <span className="font-semibold text-slate-300">{senderLabel}</span>
          {isAi && message.agentRole && (
            <span className="text-slate-500">({message.agentRole})</span>
          )}
          <span>•</span>
          <span>{message.timestamp}</span>
          {isAi && (message.provider || message.mode) && (
            <span className="px-1.5 py-0.5 rounded bg-navy-950 border border-slate-800 text-[9px] font-mono text-brand-cyan uppercase">
              {message.provider || message.mode}
            </span>
          )}
          {isAi && onToggleSpeak && (
            <button
              type="button"
              onClick={() => onToggleSpeak(message)}
              aria-label={
                isSpeaking
                  ? `Stop voice playback for ${senderLabel}`
                  : `Listen to ${senderLabel}`
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border text-[10px] font-mono transition-colors ${
                isSpeaking
                  ? "bg-[#c9a84c]/20 border-[#e8c97a] text-[#e8c97a]"
                  : "bg-[#141410] border-[rgba(201,168,76,0.22)] text-[#d4cfc4] hover:border-[#e8c97a] hover:text-[#fbf7ef]"
              }`}
            >
              {isLoadingVoice ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : isSpeaking ? (
                <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3 h-3" aria-hidden="true" />
              )}
              <span>
                {isLoadingVoice ? "Synthesizing..." : isSpeaking ? "Stop" : "Listen"}
              </span>
            </button>
          )}
        </div>

        <div
          className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
            isAi
              ? "bg-navy-900/80 border border-slate-800 text-slate-200 shadow-glass-sm"
              : "bg-gradient-to-r from-brand-violet to-brand-cyan text-white shadow-md text-left"
          }`}
        >
          {message.text}
        </div>

        {/* Suggested Action Pill if AI */}
        {isAi && message.suggestedAction && (
          <div className="pt-1">
            {message.suggestedAction.route ? (
              <Link
                href={message.suggestedAction.route}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-slate-800 border border-brand-cyan/40 text-brand-cyan transition-colors"
              >
                <span>{message.suggestedAction.label}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-navy-900 border border-brand-cyan/30 text-brand-cyan">
                {message.suggestedAction.label}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
