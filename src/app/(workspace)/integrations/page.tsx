"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plug, CheckCircle2, Trash2, AlertCircle, ShieldAlert } from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { AiKeyAndImportPanel } from "@/components/ai/AiKeyAndImportPanel";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";

interface IntegrationItem {
  id: string;
  provider: string;
  status: string;
  lastVerifiedAt?: string | null;
  lastError?: string | null;
}

const PROVIDER_CATALOG: Array<{
  provider: string;
  label: string;
  dispatchSupport: "Automated Dispatch" | "Monitoring Only" | "Credentials Stored (OAuth/Dispatch Not Enabled)";
  hint: string;
}> = [
  {
    provider: "DISCORD",
    label: "Discord Webhook",
    dispatchSupport: "Automated Dispatch",
    hint: "HTTPS discord.com/api/webhooks/... URL. Supports founder-approved alerts.",
  },
  {
    provider: "TELEGRAM",
    label: "Telegram Bot",
    dispatchSupport: "Automated Dispatch",
    hint: "Bot token + Chat ID. Supports founder-approved alerts.",
  },
  {
    provider: "EMAIL",
    label: "Email (Resend API)",
    dispatchSupport: "Automated Dispatch",
    hint: "Resend API key. Supports founder-approved outbound email dispatches.",
  },
  {
    provider: "GITHUB",
    label: "GitHub Token",
    dispatchSupport: "Monitoring Only",
    hint: "Optional PAT for private repo checks in the Live Project Monitor.",
  },
  {
    provider: "SLACK",
    label: "Slack Webhook",
    dispatchSupport: "Credentials Stored (OAuth/Dispatch Not Enabled)",
    hint: "Webhook URL validated and encrypted; automated dispatch requires future enablement.",
  },
  {
    provider: "NOTION",
    label: "Notion Token",
    dispatchSupport: "Credentials Stored (OAuth/Dispatch Not Enabled)",
    hint: "Token stored encrypted; automated Notion sync is not yet enabled.",
  },
];

export default function IntegrationsPage() {
  const { activeWorkspaceId, isAuthenticated, applyImportedAiProject } = useStartup();
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [provider, setProvider] = useState("DISCORD");
  const [secret, setSecret] = useState("");
  const [chatId, setChatId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/integrations`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Unable to load integrations.");
        setLoadFailed(true);
        return;
      }
      const data = await res.json();
      setIntegrations(data.integrations || []);
      setError(null);
    } catch {
      setError("Network error loading integrations.");
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !secret.trim()) return;
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          secret,
          config: chatId ? { chatId } : {},
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMessage(
          data.note ||
            `${provider} credentials encrypted and saved (unverified until you run a test check).`
        );
        setSecret("");
        setChatId("");
        await load();
      } else {
        setError(data.error || "Unable to connect integration.");
      }
    } catch {
      setError("Network error connecting integration.");
    }
  };

  const disconnect = async (prov: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const res = await fetch(
        `/api/workspaces/${activeWorkspaceId}/integrations?provider=${prov}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Unable to disconnect integration.");
        return;
      }
      await load();
    } catch {
      setError("Network error disconnecting integration.");
    }
  };

  const connectedMap = new Map(integrations.map((i) => [i.provider, i]));

  return (
    <WorkspacePlatformShell
      title="External Integrations"
      subtitle="Encrypted credential storage (AES-256-GCM via server ENCRYPTION_KEY). Secrets stay server-side; outbound dispatches require founder approval."
      demoAccessibleSlot={
        <AiKeyAndImportPanel
          workspaceId={activeWorkspaceId}
          isAuthenticated={isAuthenticated}
          defaultOpen
          defaultTab="keys"
          onProjectImported={(payload) => applyImportedAiProject(payload.project)}
        />
      }
    >
      <div className="p-3 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.24)] text-xs text-[#e8c97a] flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Requires <code className="font-mono text-[#fbf7ef]">ENCRYPTION_KEY</code> (64-char hex or 32-byte base64 in production) on the server to encrypt credentials. Automated dispatch is enabled for Discord, Telegram, and Resend Email; Slack, Notion, and Google Calendar store config only until OAuth/dispatch connectors are enabled.
        </span>
      </div>

      {message && (
        <div className="p-3 rounded-[2px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          {loadFailed && (
            <button
              type="button"
              onClick={() => void load()}
              className="shrink-0 px-2.5 py-1 rounded-[2px] border border-[rgba(201,168,76,0.38)] bg-[#0d0d0b] text-[11px] font-mono text-[#e8c97a] hover:border-[#e8c97a] transition-colors duration-200 smooth-spring"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <GlassCard className="p-5">
        <form onSubmit={handleConnect} className="flex flex-wrap gap-3 items-end">
          <div>
            <label htmlFor="integration-provider" className="block text-[11px] font-mono text-[#928a79] mb-1">
              Provider
            </label>
            <select
              id="integration-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            >
              {PROVIDER_CATALOG.map((p) => (
                <option key={p.provider} value={p.provider}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="integration-secret" className="block text-[11px] font-mono text-[#928a79] mb-1">
              Webhook URL / Bot Token / API Key
            </label>
            <input
              id="integration-secret"
              type="password"
              required
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Stored encrypted server-side..."
              className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            />
          </div>
          {provider === "TELEGRAM" && (
            <div>
              <label htmlFor="integration-chat-id" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Chat ID
              </label>
              <input
                id="integration-chat-id"
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="e.g., -100123456"
                className="w-40 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
          )}
          <Button type="submit" size="sm">
            <Plug className="w-3.5 h-3.5 mr-1" />
            Save Credentials
          </Button>
        </form>
      </GlassCard>

      {loading && integrations.length === 0 ? (
        <SkeletonGrid count={3} label="Loading external integrations..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PROVIDER_CATALOG.map((item) => {
            const intg = connectedMap.get(item.provider);
            const isConnected = intg?.status === "CONNECTED";
            const statusText = !intg
              ? "Configuration required"
              : intg.status === "CONNECTED"
              ? intg.lastVerifiedAt
                ? `Connected (verified ${new Date(intg.lastVerifiedAt).toLocaleDateString()})`
                : "Saved (unverified)"
              : intg.status;

            return (
              <GlassCard
                key={item.provider}
                className="p-4 flex items-start justify-between gap-3 animate-card-enter motion-reduce:animate-none"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#fbf7ef]">{item.label}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.2)] text-[#928a79]">
                      {item.dispatchSupport}
                    </span>
                  </div>
                  <p className="text-xs text-[#928a79]">{item.hint}</p>
                  <div
                    className={`text-[11px] font-mono ${
                      isConnected ? "text-emerald-300" : "text-[#c9a84c]"
                    }`}
                  >
                    Status: {statusText}
                  </div>
                  {intg?.lastError && (
                    <div className="text-[11px] text-rose-300">{intg.lastError}</div>
                  )}
                </div>
                {isConnected && (
                  <button
                    type="button"
                    onClick={() => disconnect(item.provider)}
                    className="shrink-0 px-3 py-1.5 rounded-[2px] bg-rose-500/10 text-rose-300 border border-rose-500/25 text-xs font-semibold flex items-center gap-1 hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
