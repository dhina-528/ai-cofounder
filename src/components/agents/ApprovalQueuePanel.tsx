"use client";

import React, { useCallback, useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useStartup } from "@/context/StartupContext";
import {
  ShieldAlert,
  Check,
  X,
  RefreshCw,
  Send,
  Sparkles,
  Lock,
  AlertCircle,
} from "lucide-react";

interface PendingActionItem {
  id: string;
  agentId: string;
  actionType: string;
  title: string;
  description: string;
  status: string;
  requestedAt: string;
}

interface IntegrationStatus {
  telegramEnabled: boolean;
  telegramChatId: string;
  hasTelegramBotToken: boolean;
  discordEnabled: boolean;
  hasDiscordWebhookUrl: boolean;
  preferredLlmProvider: string;
  encryptionConfigured: boolean;
}

export const ApprovalQueuePanel: React.FC = () => {
  const { isAuthenticated, activeWorkspaceId, switchWorkspace } = useStartup();

  const [actions, setActions] = useState<PendingActionItem[]>([]);
  const [loadingActions, setLoadingActions] = useState(true);
  const [hasLoadedActions, setHasLoadedActions] = useState(false);
  const [actionsError, setActionsError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramToken, setTelegramToken] = useState("");
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [discordWebhook, setDiscordWebhook] = useState("");
  const [savingInt, setSavingInt] = useState(false);
  const [intMessage, setIntMessage] = useState<string | null>(null);
  const [intError, setIntError] = useState<string | null>(null);

  const [intelRunning, setIntelRunning] = useState(false);
  const [intelResult, setIntelResult] = useState<{
    diagnosis: string;
    verified: string[];
    unverified: string[];
  } | null>(null);
  const [intelError, setIntelError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isAuthenticated || !activeWorkspaceId) {
      setLoadingActions(false);
      return;
    }
    setLoadingActions(true);
    setActionsError(null);
    setIntError(null);

    try {
      const [actRes, intRes] = await Promise.all([
        fetch(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/pending-actions?status=pending`
        ),
        fetch(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/integrations`
        ),
      ]);

      if (!actRes.ok) {
        const errBody = (await actRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          errBody?.error || `Failed to load approval queue (${actRes.status}).`
        );
      }
      const actJson = (await actRes.json()) as { actions?: PendingActionItem[] };
      setActions(actJson.actions ?? []);
      setHasLoadedActions(true);

      if (intRes.ok) {
        const intJson = (await intRes.json()) as IntegrationStatus;
        setIntegrations(intJson);
        setTelegramEnabled(intJson.telegramEnabled);
        setTelegramChatId(intJson.telegramChatId);
        setDiscordEnabled(intJson.discordEnabled);
      } else {
        const errBody = (await intRes.json().catch(() => null)) as { error?: string } | null;
        setIntError(
          errBody?.error || `Failed to load channel integrations (${intRes.status}).`
        );
      }
    } catch (err) {
      setActionsError(
        err instanceof Error ? err.message : "Failed to load HITL approval queue."
      );
    } finally {
      setLoadingActions(false);
    }
  }, [isAuthenticated, activeWorkspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDecision = async (actionId: string, decision: "approve" | "reject") => {
    if (!activeWorkspaceId) return;
    setResolvingId(actionId);
    setActionsError(null);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/pending-actions/${encodeURIComponent(actionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(
            data?.error ||
              "Approving or rejecting external broadcasts requires workspace OWNER permissions."
          );
        }
        throw new Error(data?.error || `Failed to ${decision} action (${res.status}).`);
      }
      await Promise.all([loadData(), switchWorkspace(activeWorkspaceId)]);
    } catch (err) {
      setActionsError(
        err instanceof Error ? err.message : "Failed to resolve pending action."
      );
    } finally {
      setResolvingId(null);
    }
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    setSavingInt(true);
    setIntError(null);
    setIntMessage(null);

    try {
      const payload: Record<string, unknown> = {
        telegramEnabled,
        telegramChatId,
        discordEnabled,
      };
      if (telegramToken.trim()) {
        payload.telegramBotToken = telegramToken.trim();
      }
      if (discordWebhook.trim()) {
        payload.discordWebhookUrl = discordWebhook.trim();
      }

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/integrations`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json().catch(() => null)) as IntegrationStatus & {
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(
            data?.error ||
              "Saving encrypted channel credentials requires workspace OWNER permissions."
          );
        }
        throw new Error(data?.error || `Failed to save channel integrations (${res.status}).`);
      }
      setIntegrations(data);
      setTelegramToken("");
      setDiscordWebhook("");
      setIntMessage("Encrypted channel credentials saved.");
    } catch (err) {
      setIntError(
        err instanceof Error ? err.message : "Failed to save integrations."
      );
    } finally {
      setSavingInt(false);
    }
  };

  const handleRunIntelligence = async () => {
    if (!activeWorkspaceId) return;
    setIntelRunning(true);
    setIntelError(null);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/intelligence/plan`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ persistChanges: true }),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        intelligence?: {
          executiveDiagnosis: string;
          verifiedInternalSignals: string[];
          unverifiedAssumptions: string[];
        };
      };
      if (!res.ok) {
        throw new Error(data?.error || "Startup Intelligence failed.");
      }
      if (data?.intelligence) {
        setIntelResult({
          diagnosis: data.intelligence.executiveDiagnosis,
          verified: data.intelligence.verifiedInternalSignals,
          unverified: data.intelligence.unverifiedAssumptions,
        });
      }
      await switchWorkspace(activeWorkspaceId);
    } catch (err) {
      setIntelError(
        err instanceof Error ? err.message : "Failed to run Startup Intelligence."
      );
    } finally {
      setIntelRunning(false);
    }
  };

  if (!isAuthenticated || !activeWorkspaceId) {
    return (
      <GlassCard className="p-6 text-center space-y-2">
        <Lock className="w-5 h-5 text-[#c9a84c] mx-auto" />
        <p className="text-sm font-serif text-[#fbf7ef]">
          Sign in to access HITL Approvals, Intelligence Planning & Encrypted Channels
        </p>
        <p className="text-xs text-[#928a79]">
          External actions and encrypted Telegram/Discord credentials require an authenticated
          workspace.
        </p>
      </GlassCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Startup Intelligence & Adaptive Planner */}
      <GlassCard className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(201,168,76,0.16)] pb-3">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
              Adaptive Planning Engine
            </p>
            <h3 className="font-serif text-xl font-medium text-[#fbf7ef]">
              Startup Intelligence & Dependency Planner
            </h3>
          </div>
          <Button
            variant="primary"
            size="sm"
            isLoading={intelRunning}
            onClick={() => void handleRunIntelligence()}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            Run Intelligence Scan
          </Button>
        </div>

        {intelError && (
          <div
            role="alert"
            className="p-3 bg-rose-950/30 border border-rose-500/40 rounded-[2px] flex items-center justify-between gap-3 text-xs text-rose-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              {intelError}
            </span>
            <Button size="sm" variant="outline" onClick={() => void handleRunIntelligence()}>
              Retry
            </Button>
          </div>
        )}

        {intelResult && (
          <div className="p-4 bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] rounded-[2px] space-y-3 text-xs">
            <p className="text-[#fbf7ef] leading-relaxed">{intelResult.diagnosis}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[rgba(201,168,76,0.12)]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 mb-1">
                  Verified Workspace Telemetry
                </p>
                <ul className="space-y-1 text-[#d4cfc4]">
                  {intelResult.verified.map((v) => (
                    <li key={v}>• {v}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#e8c97a] mb-1">
                  Unverified Assumptions (Needs Evidence)
                </p>
                <ul className="space-y-1 text-[#928a79]">
                  {intelResult.unverified.map((u) => (
                    <li key={u}>• {u}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </GlassCard>

      {/* HITL Approval Queue */}
      <GlassCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[rgba(201,168,76,0.16)] pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#c9a84c]" />
            <div>
              <h3 className="font-serif text-xl font-medium text-[#fbf7ef]">
                Human-in-the-Loop (HITL) Approval Queue
              </h3>
              <p className="text-xs text-[#928a79]">
                All outbound Telegram, Discord, and external actions require explicit founder
                approval before execution.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadData()}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loadingActions ? "animate-spin" : ""}`} />}
          >
            Refresh
          </Button>
        </div>

        {actionsError && (
          <div
            role="alert"
            className="p-3 bg-rose-950/30 border border-rose-500/40 rounded-[2px] flex items-center justify-between text-xs text-rose-200"
          >
            <span>{actionsError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadData()}>
              Retry
            </Button>
          </div>
        )}

        {loadingActions && !hasLoadedActions ? (
          <SkeletonGrid count={2} label="Loading HITL approval queue..." />
        ) : actions.length === 0 ? (
          <p className="text-xs text-[#928a79] py-4 text-center border border-dashed border-[rgba(201,168,76,0.2)] rounded-[2px]">
            No pending external actions awaiting approval.
          </p>
        ) : (
          <div className="space-y-3 animate-card-enter motion-reduce:animate-none">
            {actions.map((act) => (
              <div
                key={act.id}
                className="p-4 bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)] rounded-[2px]">
                      {act.actionType}
                    </span>
                    <span className="text-xs font-semibold text-[#fbf7ef]">{act.title}</span>
                  </div>
                  <p className="text-xs text-[#928a79]">{act.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={resolvingId === act.id}
                    onClick={() => void handleDecision(act.id, "approve")}
                    leftIcon={<Check className="w-3.5 h-3.5" />}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={resolvingId === act.id}
                    onClick={() => void handleDecision(act.id, "reject")}
                    leftIcon={<X className="w-3.5 h-3.5" />}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Encrypted Telegram & Discord Channels */}
      <GlassCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[rgba(201,168,76,0.16)] pb-3">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-[#c9a84c]" />
            <h3 className="font-serif text-xl font-medium text-[#fbf7ef]">
              Encrypted Telegram & Discord Channels
            </h3>
          </div>
          {integrations && !integrations.encryptionConfigured && (
            <span className="text-[10px] font-mono text-amber-300">
              ENCRYPTION_KEY not set on server
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleSaveIntegrations(e)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] rounded-[2px] space-y-3">
            <label className="flex items-center justify-between text-xs font-semibold text-[#fbf7ef]">
              <span>Telegram Bot</span>
              <input
                type="checkbox"
                checked={telegramEnabled}
                onChange={(e) => setTelegramEnabled(e.target.checked)}
                className="accent-[#c9a84c]"
              />
            </label>
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="Telegram Chat ID (e.g. -100123456)"
              className="w-full px-3 py-2 bg-[#141410] border border-[rgba(201,168,76,0.2)] rounded-[2px] text-xs text-[#f5f0e8]"
            />
            <input
              type="password"
              value={telegramToken}
              onChange={(e) => setTelegramToken(e.target.value)}
              placeholder={
                integrations?.hasTelegramBotToken
                  ? "•••••••• (token stored encrypted — enter to rotate)"
                  : "Bot Token (123456:ABC...)"
              }
              className="w-full px-3 py-2 bg-[#141410] border border-[rgba(201,168,76,0.2)] rounded-[2px] text-xs text-[#f5f0e8]"
            />
          </div>

          <div className="p-4 bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] rounded-[2px] space-y-3">
            <label className="flex items-center justify-between text-xs font-semibold text-[#fbf7ef]">
              <span>Discord Webhook</span>
              <input
                type="checkbox"
                checked={discordEnabled}
                onChange={(e) => setDiscordEnabled(e.target.checked)}
                className="accent-[#c9a84c]"
              />
            </label>
            <input
              type="password"
              value={discordWebhook}
              onChange={(e) => setDiscordWebhook(e.target.value)}
              placeholder={
                integrations?.hasDiscordWebhookUrl
                  ? "•••••••• (webhook stored encrypted — enter to rotate)"
                  : "https://discord.com/api/webhooks/..."
              }
              className="w-full px-3 py-2 bg-[#141410] border border-[rgba(201,168,76,0.2)] rounded-[2px] text-xs text-[#f5f0e8]"
            />
            <p className="text-[11px] text-[#928a79]">
              Credentials are AES-256-GCM encrypted server-side and never returned to the browser.
            </p>
          </div>

          <div className="md:col-span-2 flex items-center justify-between gap-3">
            <div className="text-xs">
              {intError && (
                <span role="alert" className="text-rose-300">
                  {intError}
                </span>
              )}
              {intMessage && <span className="text-emerald-300">{intMessage}</span>}
            </div>
            <Button type="submit" variant="primary" size="sm" isLoading={savingInt}>
              Save Encrypted Credentials
            </Button>
          </div>
        </form>
      </GlassCard>
    </div>
  );
};
