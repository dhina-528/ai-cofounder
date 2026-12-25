"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plug, CheckCircle2, Trash2, AlertCircle } from "lucide-react";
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
}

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
        setMessage(`${provider} connected with AES-256-GCM encrypted credentials.`);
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

  return (
    <WorkspacePlatformShell
      title="External Integrations"
      subtitle="Encrypted credential storage (AES-256-GCM). Secrets stay server-side; outbound dispatches require founder approval."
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
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">Provider</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
            >
              <option value="DISCORD">Discord Webhook</option>
              <option value="TELEGRAM">Telegram Bot</option>
              <option value="EMAIL">Email (Resend API)</option>
              <option value="GITHUB">GitHub Token</option>
              <option value="SLACK">Slack Webhook</option>
              <option value="NOTION">Notion Token</option>
            </select>
          </div>
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[11px] font-mono text-[#928a79] mb-1">
              Webhook URL / Bot Token / API Key
            </label>
            <input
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
              <label className="block text-[11px] font-mono text-[#928a79] mb-1">Chat ID</label>
              <input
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
            Save & Connect
          </Button>
        </form>
      </GlassCard>

      {loading && integrations.length === 0 ? (
        <SkeletonGrid count={2} label="Loading external integrations..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {integrations.length === 0 ? (
            <GlassCard className="p-8 text-center text-sm text-[#928a79] md:col-span-2 animate-card-enter motion-reduce:animate-none">
              No external integrations connected yet.
            </GlassCard>
          ) : (
            integrations.map((intg) => (
              <GlassCard
                key={intg.id}
                className="p-4 flex items-center justify-between animate-card-enter motion-reduce:animate-none"
              >
                <div>
                  <div className="text-sm font-bold text-[#fbf7ef]">{intg.provider}</div>
                  <div className="text-xs font-mono text-[#928a79]">Status: {intg.status}</div>
                </div>
                {intg.status === "CONNECTED" && (
                  <button
                    type="button"
                    onClick={() => disconnect(intg.provider)}
                    className="px-3 py-1.5 rounded-[2px] bg-rose-500/10 text-rose-300 border border-rose-500/25 text-xs font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                )}
              </GlassCard>
            ))
          )}
        </div>
      )}
    </WorkspacePlatformShell>
  );
}
