import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeInitials,
  createCollaborationTransport,
  getCollabTransportMode,
  isValidCollabEvent,
} from "@/lib/collaboration/realtime";

type MessageHandler = ((ev: MessageEvent<unknown>) => void) | null;

class MockBroadcastChannel {
  static instances = new Map<string, Set<MockBroadcastChannel>>();
  readonly name: string;
  onmessage: MessageHandler = null;
  closed = false;

  constructor(name: string) {
    this.name = name;
    const group = MockBroadcastChannel.instances.get(name) ?? new Set();
    group.add(this);
    MockBroadcastChannel.instances.set(name, group);
  }

  postMessage(data: unknown) {
    if (this.closed) return;
    const group = MockBroadcastChannel.instances.get(this.name);
    if (!group) return;
    for (const peer of group) {
      if (peer === this || peer.closed) continue;
      peer.onmessage?.({ data } as MessageEvent<unknown>);
    }
  }

  close() {
    this.closed = true;
    const group = MockBroadcastChannel.instances.get(this.name);
    group?.delete(this);
    if (group && group.size === 0) {
      MockBroadcastChannel.instances.delete(this.name);
    }
  }
}

describe("realtime collaboration transport", () => {
  beforeEach(() => {
    MockBroadcastChannel.instances.clear();
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);
    delete process.env.NEXT_PUBLIC_COLLAB_WS_URL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    MockBroadcastChannel.instances.clear();
  });

  it("computes initials and detects transport mode accurately", () => {
    expect(computeInitials("Ada Lovelace")).toBe("AL");
    expect(computeInitials("Jordan")).toBe("JO");
    expect(computeInitials("")).toBe("FD");
    expect(getCollabTransportMode()).toBe("local-multitab");
    expect(getCollabTransportMode("wss://collab.example.com")).toBe("websocket");
  });

  it("syncs peer join, heartbeat, doc updates, and leave within the same workspace", () => {
    let clock = 1_000;
    const onPresenceA = vi.fn();
    const onEventA = vi.fn();

    const a = createCollaborationTransport({
      workspaceId: "ws-alpha",
      user: { clientId: "client-a", name: "Alice Founder" },
      heartbeatMs: 0,
      staleAfterMs: 0,
      now: () => clock,
      onPresenceChange: onPresenceA,
      onEvent: onEventA,
    });

    const b = createCollaborationTransport({
      workspaceId: "ws-alpha",
      user: { clientId: "client-b", name: "Bob Builder", route: "/planner" },
      heartbeatMs: 0,
      staleAfterMs: 0,
      now: () => clock,
    });

    expect(a.mode).toBe("local-multitab");
    expect(a.getPeers().map((p) => p.clientId)).toEqual(["client-a", "client-b"]);

    clock = 5_000;
    b.heartbeat();
    expect(a.getPeers().find((p) => p.clientId === "client-b")?.lastSeenAt).toBe(5_000);

    b.broadcastUpdate({ section: "roadmap", rev: 2 });
    expect(onEventA).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "doc:update",
        workspaceId: "ws-alpha",
        senderId: "client-b",
        payload: { section: "roadmap", rev: 2 },
      })
    );

    b.destroy();
    expect(a.getPeers().map((p) => p.clientId)).toEqual(["client-a"]);
    expect(onPresenceA).toHaveBeenCalled();

    a.destroy();
  });

  it("prunes stale peers after staleAfterMs while keeping self active", () => {
    let clock = 1_000;
    const a = createCollaborationTransport({
      workspaceId: "ws-stale",
      user: { clientId: "self", name: "Self Founder" },
      heartbeatMs: 0,
      staleAfterMs: 10_000,
      now: () => clock,
    });

    const b = createCollaborationTransport({
      workspaceId: "ws-stale",
      user: { clientId: "peer-1", name: "Peer One" },
      heartbeatMs: 0,
      staleAfterMs: 0,
      now: () => clock,
    });

    expect(a.getPeers()).toHaveLength(2);

    // Advance past stale threshold without heartbeat from b
    clock = 15_000;
    const remaining = a.pruneStale();
    expect(remaining.map((p) => p.clientId)).toEqual(["self"]);

    b.destroy();
    a.destroy();
  });

  it("strictly isolates presence and events by workspaceId", () => {
    const onEventAlpha = vi.fn();
    const alpha = createCollaborationTransport({
      workspaceId: "ws-alpha",
      user: { clientId: "alpha-1", name: "Alpha User" },
      heartbeatMs: 0,
      staleAfterMs: 0,
      onEvent: onEventAlpha,
    });

    const beta = createCollaborationTransport({
      workspaceId: "ws-beta",
      user: { clientId: "beta-1", name: "Beta User" },
      heartbeatMs: 0,
      staleAfterMs: 0,
    });

    beta.broadcastUpdate({ secret: "beta-only" });

    expect(alpha.getPeers().map((p) => p.clientId)).toEqual(["alpha-1"]);
    expect(onEventAlpha).not.toHaveBeenCalled();
    expect(
      isValidCollabEvent(
        {
          type: "doc:update",
          workspaceId: "ws-beta",
          senderId: "beta-1",
          timestamp: Date.now(),
        },
        "ws-alpha"
      )
    ).toBe(false);

    beta.destroy();
    alpha.destroy();
  });
});
