"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plug, CheckCircle2, Trash2 } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface IntegrationItem {
  id: string;
  provider: string;
  status: string;
  lastVerifiedAt?: string | null;
}

export default function IntegrationsPage() {
  const { activeWorkspaceId } = useAuth();
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [provider, setProvider] = useState("DISCORD");
  const [secret, setSecret] = useState("");
  const [chatId, setChatId] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/integrations`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setIntegrations(data.integrations || []);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !secret.trim()) return;
    setMessage(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/integrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        secret,
        config: chatId ? { chatId } : {},
      }),
    });
    if (res.ok) {
      setMessage(`${provider} connected with AES-256-GCM encrypted credentials.`);
      setSecret("");
      setChatId("");
      await load();
    }
  };

  const disconnect = async (prov: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/integrations?provider=${prov}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="External Integrations"
      subtitle="Encrypted credential storage (AES-256-GCM). Secrets are never exposed to the browser; dispatches require founder approval."
    >
      {message && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {message}
        </div>
      )}

      <form
        onSubmit={handleConnect}
        className="p-5 rounded-2xl bg-navy-900/80 border border-slate-800 mb-6 flex flex-wrap gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          >
            <option value="DISCORD">Discord Webhook</option>
            <option value="TELEGRAM">Telegram Bot</option>
            <option value="EMAIL">Email (Resend API)</option>
            <option value="GITHUB">GitHub Token</option>
          </select>
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className="block text-[11px] text-slate-400 mb-1">
            Webhook URL / Bot Token / API Key
          </label>
          <input
            type="password"
            required
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Stored encrypted server-side..."
            className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
          />
        </div>
        {provider === "TELEGRAM" && (
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Chat ID</label>
            <input
              type="text"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder="e.g., -100123456"
              className="w-40 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
          </div>
        )}
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
        >
          <Plug className="w-3.5 h-3.5" />
          Save & Connect
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.length === 0 ? (
          <div className="p-8 rounded-2xl bg-navy-900/60 border border-slate-800 text-center text-sm text-slate-400 md:col-span-2">
            No integrations connected yet.
          </div>
        ) : (
          integrations.map((intg) => (
            <div
              key={intg.id}
              className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-bold text-white">{intg.provider}</div>
                <div className="text-xs text-slate-400">Status: {intg.status}</div>
              </div>
              {intg.status === "CONNECTED" && (
                <button
                  onClick={() => disconnect(intg.provider)}
                  className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-300 text-xs font-semibold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </WorkspaceShell>
  );
}
