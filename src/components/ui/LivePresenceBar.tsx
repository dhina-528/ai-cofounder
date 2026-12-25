"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  createCollaborationTransport,
  getCollabTransportMode,
  type CollabTransportMode,
  type PresenceParticipant,
} from "@/lib/collaboration/realtime";

export interface LivePresenceBarProps {
  workspaceId: string;
  userName: string;
  userId?: string;
  route?: string;
  wsUrl?: string;
  className?: string;
}

export const LivePresenceBar: React.FC<LivePresenceBarProps> = ({
  workspaceId,
  userName,
  userId,
  route,
  wsUrl,
  className,
}) => {
  const [peers, setPeers] = useState<PresenceParticipant[]>([]);
  const [mode, setMode] = useState<CollabTransportMode>(() =>
    getCollabTransportMode(wsUrl)
  );

  useEffect(() => {
    if (!workspaceId) return;
    const transport = createCollaborationTransport({
      workspaceId,
      user: {
        userId,
        name: userName || "Founder",
        route,
      },
      wsUrl,
      onPresenceChange: (nextPeers) => {
        setPeers(nextPeers);
      },
    });
    setMode(transport.mode);
    setPeers(transport.getPeers());

    return () => {
      transport.destroy();
    };
  }, [workspaceId, userId, userName, route, wsUrl]);

  const visiblePeers = peers.slice(0, 4);
  const overflowCount = Math.max(0, peers.length - visiblePeers.length);
  const modeLabel = mode === "websocket" ? "Live WS" : "Local multi-tab sync";
  const peerNames = peers.map((p) => p.name).join(", ");

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${peers.length} active collaborator${peers.length === 1 ? "" : "s"} (${modeLabel})`}
      title={peerNames ? `Active: ${peerNames} · ${modeLabel}` : modeLabel}
      className={cn(
        "inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] transition-colors duration-200 smooth-spring text-[11px] text-[#d4cfc4]",
        className
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)] animate-pulse motion-reduce:animate-none"
        />
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#e8c97a] whitespace-nowrap">
          {modeLabel}
        </span>
      </span>

      <span className="h-3 w-px bg-[rgba(201,168,76,0.2)]" aria-hidden="true" />

      <div className="flex items-center -space-x-1.5">
        {visiblePeers.map((peer) => (
          <span
            key={peer.clientId}
            title={peer.route ? `${peer.name} (${peer.route})` : peer.name}
            className="w-5 h-5 rounded-full bg-[#0d0d0b] border flex items-center justify-center text-[9px] font-mono font-semibold text-[#fbf7ef]"
            style={{ borderColor: peer.color }}
          >
            {peer.initials}
          </span>
        ))}
        {overflowCount > 0 && (
          <span className="w-5 h-5 rounded-full bg-[#1a1a15] border border-[rgba(201,168,76,0.32)] flex items-center justify-center text-[9px] font-mono text-[#e8c97a]">
            +{overflowCount}
          </span>
        )}
      </div>

      <span className="font-mono text-[10px] text-[#928a79] whitespace-nowrap">
        {peers.length} online
      </span>
    </div>
  );
};
