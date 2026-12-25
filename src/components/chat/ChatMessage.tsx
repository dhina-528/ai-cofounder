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

function renderInlineMarkdown(text: string, isAi: boolean): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={idx}
          className={isAi ? "font-semibold text-[#fbf7ef]" : "font-bold text-[#0d0d0b]"}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className={
            isAi
              ? "px-1.5 py-0.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] font-mono text-[0.9em] text-[#e8c97a]"
              : "px-1.5 py-0.5 rounded-[2px] bg-[#17140c]/15 font-mono text-[0.9em] text-[#17140c]"
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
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
    <div
      className={`flex gap-3.5 animate-card-enter motion-reduce:animate-none ${
        isAi ? "items-start" : "items-start flex-row-reverse"
      }`}
    >
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-[2px] flex items-center justify-center shrink-0 border ${
          isAi
            ? "bg-[#141410] border-[rgba(201,168,76,0.42)] text-[#e8c97a] shadow-[0_0_16px_rgba(201,168,76,0.14)]"
            : "bg-[#1a1a15] border-[rgba(201,168,76,0.22)] text-[#d4cfc4]"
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
          className={`flex flex-wrap items-center gap-2 text-[10px] text-[#928a79] ${
            isAi ? "" : "justify-end"
          }`}
        >
          <span className="font-semibold text-[#f5f0e8]">{senderLabel}</span>
          {isAi && message.agentRole && (
            <span className="text-[#928a79]">({message.agentRole})</span>
          )}
          <span>•</span>
          <span className="font-mono">{message.timestamp}</span>
          {isAi && (message.provider || message.mode) && (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[9px] font-mono text-[#e8c97a] uppercase">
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border text-[10px] font-mono transition-colors duration-200 smooth-spring ${
                isSpeaking
                  ? "bg-[#c9a84c]/20 border-[#e8c97a] text-[#e8c97a]"
                  : "bg-[#141410] border-[rgba(201,168,76,0.22)] text-[#d4cfc4] hover:border-[#e8c97a] hover:text-[#fbf7ef]"
              }`}
            >
              {isLoadingVoice ? (
                <Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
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
          className={`p-4 rounded-[2px] text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
            isAi
              ? "bg-[#141410]/95 border border-[rgba(201,168,76,0.2)] text-[#f5f0e8] shadow-[0_14px_36px_rgba(0,0,0,0.34)]"
              : "bg-gradient-to-r from-[#c9a84c] to-[#e8c97a] text-[#17140c] font-medium shadow-[0_12px_28px_rgba(201,168,76,0.18)] text-left"
          }`}
        >
          {renderInlineMarkdown(message.text, isAi)}
        </div>

        {/* Suggested Action Pill if AI */}
        {isAi && message.suggestedAction && (
          <div className="pt-1">
            {message.suggestedAction.route ? (
              <Link
                href={message.suggestedAction.route}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] border border-[rgba(201,168,76,0.34)] hover:border-[#e8c97a] text-[#e8c97a] transition-colors duration-200 smooth-spring"
              >
                <span>{message.suggestedAction.label}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.28)] text-[#e8c97a]">
                {message.suggestedAction.label}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
