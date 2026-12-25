export type CollabTransportMode = "websocket" | "local-multitab";

export interface PresenceParticipant {
  clientId: string;
  userId?: string;
  name: string;
  initials: string;
  color: string;
  route?: string;
  lastSeenAt: number;
}

export type CollabSyncEventType =
  | "presence:join"
  | "presence:heartbeat"
  | "presence:leave"
  | "doc:update";

export interface CollabSyncEvent<TPayload = unknown> {
  type: CollabSyncEventType;
  workspaceId: string;
  senderId: string;
  timestamp: number;
  payload?: TPayload;
}

export interface CollaborationTransportOptions {
  workspaceId: string;
  user: {
    clientId?: string;
    userId?: string;
    name: string;
    color?: string;
    route?: string;
  };
  wsUrl?: string;
  heartbeatMs?: number;
  staleAfterMs?: number;
  now?: () => number;
  onPresenceChange?: (peers: PresenceParticipant[]) => void;
  onEvent?: (event: CollabSyncEvent) => void;
}

export interface CollaborationTransport {
  readonly mode: CollabTransportMode;
  readonly workspaceId: string;
  readonly clientId: string;
  getPeers(): PresenceParticipant[];
  broadcastUpdate<TPayload = unknown>(payload: TPayload): void;
  updateRoute(route: string): void;
  heartbeat(): void;
  pruneStale(referenceTime?: number): PresenceParticipant[];
  destroy(): void;
}

const DEFAULT_HEARTBEAT_MS = 10_000;
const DEFAULT_STALE_AFTER_MS = 30_000;
const CHANNEL_PREFIX = "ai_cofounder_collab_v1:";
const STORAGE_PREFIX = "ai_cofounder_collab_event_v1:";

const PRESENCE_PALETTE = [
  "#e8c97a",
  "#c9a84c",
  "#6fcf97",
  "#9b87f5",
  "#d4cfc4",
  "#f2994a",
];

export function computeInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "FD";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function generateClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `client_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return PRESENCE_PALETTE[Math.abs(hash) % PRESENCE_PALETTE.length];
}

export function getCollabTransportMode(wsUrl?: string): CollabTransportMode {
  const configured =
    wsUrl ??
    (typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_COLLAB_WS_URL
      : undefined);
  return configured && configured.trim().length > 0 ? "websocket" : "local-multitab";
}

export function isValidCollabEvent(
  value: unknown,
  expectedWorkspaceId: string
): value is CollabSyncEvent {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CollabSyncEvent>;
  if (candidate.workspaceId !== expectedWorkspaceId) return false;
  if (typeof candidate.senderId !== "string" || !candidate.senderId) return false;
  if (typeof candidate.timestamp !== "number" || !Number.isFinite(candidate.timestamp)) {
    return false;
  }
  return (
    candidate.type === "presence:join" ||
    candidate.type === "presence:heartbeat" ||
    candidate.type === "presence:leave" ||
    candidate.type === "doc:update"
  );
}

/**
 * Creates a workspace-scoped real-time collaboration transport.
 *
 * - When `NEXT_PUBLIC_COLLAB_WS_URL` (or `options.wsUrl`) is configured,
 *   uses a WebSocket transport compatible with Yjs/Hocuspocus JSON envelopes
 *   and cleanly falls back to local multi-tab BroadcastChannel/localStorage sync
 *   if the socket cannot connect.
 * - Otherwise uses `BroadcastChannel` + `localStorage` storage events for
 *   instant offline/demo multi-tab collaboration with strict `workspaceId` scoping.
 */
export function createCollaborationTransport(
  options: CollaborationTransportOptions
): CollaborationTransport {
  const workspaceId = options.workspaceId.trim() || "default";
  const now = options.now ?? (() => Date.now());
  const heartbeatMs = options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_STALE_AFTER_MS;
  const clientId = options.user.clientId?.trim() || generateClientId();

  const self: PresenceParticipant = {
    clientId,
    userId: options.user.userId,
    name: options.user.name.trim() || "Founder",
    initials: computeInitials(options.user.name),
    color: options.user.color || pickColor(options.user.userId || clientId),
    route: options.user.route,
    lastSeenAt: now(),
  };

  const peers = new Map<string, PresenceParticipant>([[clientId, self]]);
  let destroyed = false;
  let mode: CollabTransportMode = getCollabTransportMode(options.wsUrl);
  let channel: BroadcastChannel | null = null;
  let socket: WebSocket | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let pruneTimer: ReturnType<typeof setInterval> | null = null;

  const channelName = `${CHANNEL_PREFIX}${workspaceId}`;
  const storageKey = `${STORAGE_PREFIX}${workspaceId}`;

  const getPeers = (): PresenceParticipant[] =>
    Array.from(peers.values()).sort((a, b) => {
      if (a.clientId === clientId) return -1;
      if (b.clientId === clientId) return 1;
      return a.name.localeCompare(b.name);
    });

  const emitPresence = () => {
    options.onPresenceChange?.(getPeers());
  };

  const pruneStale = (referenceTime = now()): PresenceParticipant[] => {
    let changed = false;
    for (const [id, peer] of peers.entries()) {
      if (id === clientId) continue;
      if (referenceTime - peer.lastSeenAt > staleAfterMs) {
        peers.delete(id);
        changed = true;
      }
    }
    if (changed) emitPresence();
    return getPeers();
  };

  const handleIncomingEvent = (event: CollabSyncEvent) => {
    if (destroyed) return;
    if (!isValidCollabEvent(event, workspaceId)) return;
    if (event.senderId === clientId) return;

    if (event.type === "presence:leave") {
      if (peers.delete(event.senderId)) {
        emitPresence();
      }
      options.onEvent?.(event);
      return;
    }

    if (event.type === "presence:join" || event.type === "presence:heartbeat") {
      const incoming = event.payload as Partial<PresenceParticipant> | undefined;
      if (incoming && typeof incoming.name === "string") {
        peers.set(event.senderId, {
          clientId: event.senderId,
          userId: incoming.userId,
          name: incoming.name,
          initials: incoming.initials || computeInitials(incoming.name),
          color: incoming.color || pickColor(event.senderId),
          route: incoming.route,
          lastSeenAt: event.timestamp,
        });
        emitPresence();
      }
      options.onEvent?.(event);
      return;
    }

    options.onEvent?.(event);
  };

  const postEvent = (event: CollabSyncEvent) => {
    if (destroyed) return;

    if (socket && typeof WebSocket !== "undefined" && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify(event));
      } catch {
        // Ignore transient WS send errors; local channel still syncs tabs.
      }
    }

    if (channel) {
      try {
        channel.postMessage(event);
      } catch {
        // Ignore closed/unsupported channel errors.
      }
    }

    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ ...event, nonce: Math.random() }));
      } catch {
        // Ignore storage quota errors in private browsing.
      }
    }
  };

  const heartbeat = () => {
    if (destroyed) return;
    self.lastSeenAt = now();
    peers.set(clientId, { ...self });
    postEvent({
      type: "presence:heartbeat",
      workspaceId,
      senderId: clientId,
      timestamp: self.lastSeenAt,
      payload: { ...self },
    });
  };

  const broadcastUpdate = <TPayload = unknown>(payload: TPayload) => {
    if (destroyed) return;
    postEvent({
      type: "doc:update",
      workspaceId,
      senderId: clientId,
      timestamp: now(),
      payload,
    });
  };

  const updateRoute = (route: string) => {
    if (destroyed) return;
    self.route = route;
    heartbeat();
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== storageKey || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue) as CollabSyncEvent;
      handleIncomingEvent(parsed);
    } catch {
      // Ignore malformed storage entries.
    }
  };

  // Setup BroadcastChannel for instant multi-tab sync
  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = (ev: MessageEvent<unknown>) => {
        handleIncomingEvent(ev.data as CollabSyncEvent);
      };
    } catch {
      channel = null;
    }
  }

  // Setup localStorage cross-tab listener as fallback
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", onStorage);
  }

  // Setup optional WebSocket transport (Yjs/Hocuspocus-ready envelope)
  const configuredWsUrl =
    options.wsUrl ??
    (typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_COLLAB_WS_URL
      : undefined);

  if (
    configuredWsUrl &&
    configuredWsUrl.trim().length > 0 &&
    typeof WebSocket !== "undefined"
  ) {
    try {
      const separator = configuredWsUrl.includes("?") ? "&" : "?";
      socket = new WebSocket(
        `${configuredWsUrl.trim()}${separator}workspaceId=${encodeURIComponent(workspaceId)}`
      );
      mode = "websocket";

      socket.onopen = () => {
        postEvent({
          type: "presence:join",
          workspaceId,
          senderId: clientId,
          timestamp: now(),
          payload: { ...self },
        });
      };

      socket.onmessage = (ev: MessageEvent<unknown>) => {
        if (typeof ev.data !== "string") return;
        try {
          handleIncomingEvent(JSON.parse(ev.data) as CollabSyncEvent);
        } catch {
          // Ignore non-JSON frames (e.g. binary Yjs updates handled by higher-level provider).
        }
      };

      socket.onerror = () => {
        mode = "local-multitab";
      };
    } catch {
      socket = null;
      mode = "local-multitab";
    }
  } else {
    mode = "local-multitab";
  }

  // Announce join immediately for local multi-tab peers
  postEvent({
    type: "presence:join",
    workspaceId,
    senderId: clientId,
    timestamp: self.lastSeenAt,
    payload: { ...self },
  });
  emitPresence();

  if (heartbeatMs > 0) {
    heartbeatTimer = setInterval(() => {
      heartbeat();
    }, heartbeatMs);
  }

  if (staleAfterMs > 0) {
    const pruneInterval = Math.max(2_000, Math.floor(staleAfterMs / 2));
    pruneTimer = setInterval(() => {
      pruneStale();
    }, pruneInterval);
  }

  const destroy = () => {
    if (destroyed) return;
    postEvent({
      type: "presence:leave",
      workspaceId,
      senderId: clientId,
      timestamp: now(),
    });
    destroyed = true;

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (pruneTimer) {
      clearInterval(pruneTimer);
      pruneTimer = null;
    }
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("storage", onStorage);
    }
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors.
      }
      channel = null;
    }
    if (socket) {
      try {
        socket.close();
      } catch {
        // Ignore close errors.
      }
      socket = null;
    }
    peers.clear();
  };

  return {
    get mode() {
      return mode;
    },
    workspaceId,
    clientId,
    getPeers,
    broadcastUpdate,
    updateRoute,
    heartbeat,
    pruneStale,
    destroy,
  };
}
