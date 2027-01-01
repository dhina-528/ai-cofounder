"use client";

import React, { useState, useEffect, useRef } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { AiKeyAndImportPanel } from "@/components/ai/AiKeyAndImportPanel";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import { validateDiscordWebhookUrl } from "@/lib/channels/dispatcher";
import { AICloneProfile, OrgKnowledgeBase, ChannelIntegrations } from "@/types/knowledge";
import {
  BrainCircuit,
  Building,
  Send,
  Sparkles,
  ShieldAlert,
  Plus,
  Trash2,
  CheckCircle2,
  Bell,
  Key,
  Flame,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

interface StringListEditorProps {
  label: React.ReactNode;
  labelClassName?: string;
  inputAriaLabel: string;
  items: string[];
  onChange: (nextItems: string[]) => void;
  placeholder: string;
  itemPrefix: string;
  itemClassName: string;
  removeButtonClassName: string;
  removeLabelPrefix: string;
}

const StringListEditor: React.FC<StringListEditorProps> = ({
  label,
  labelClassName = "block text-xs font-semibold text-[#d4cfc4]",
  inputAriaLabel,
  items,
  onChange,
  placeholder,
  itemPrefix,
  itemClassName,
  removeButtonClassName,
  removeLabelPrefix,
}) => {
  const [draft, setDraft] = useState("");

  const handleAdd = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraft("");
  };

  return (
    <div className="space-y-3">
      <label className={labelClassName}>{label}</label>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={`${idx}-${item}`}
            className={`p-3 rounded-[2px] flex items-center justify-between gap-3 text-xs ${itemClassName}`}
          >
            <span>
              {itemPrefix} {item}
            </span>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              aria-label={`${removeLabelPrefix} ${idx + 1}`}
              className={`p-1 ${removeButtonClassName}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          aria-label={inputAriaLabel}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#c9a84c]"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleAdd}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Add
        </Button>
      </div>
    </div>
  );
};

interface ChannelTestFeedback {
  tone: "info" | "success" | "error";
  message: string;
}

export const KnowledgeCenter: React.FC = () => {
  const {
    aiClone,
    orgKnowledge,
    integrations,
    isHydrated,
    isAuthenticated,
    activeWorkspaceId,
    applyImportedAiProject,
    updateAiClone,
    updateOrgKnowledge,
    updateIntegrations,
    project,
  } = useStartup();

  const [activeTab, setActiveTab] = useState<"ai-clone" | "org" | "integrations">("ai-clone");
  const tabRefs = useRef<Record<"ai-clone" | "org" | "integrations", HTMLButtonElement | null>>({
    "ai-clone": null,
    org: null,
    integrations: null,
  });

  const handleTabListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tabs: Array<"ai-clone" | "org" | "integrations"> = ["ai-clone", "org", "integrations"];
    const currentIndex = tabs.indexOf(activeTab);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = tabs[nextIndex];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [integrationError, setIntegrationError] = useState<string | null>(null);
  const [testingChannel, setTestingChannel] = useState<"telegram" | "discord" | null>(null);
  const [channelStatuses, setChannelStatuses] = useState<{
    telegram?: ChannelTestFeedback;
    discord?: ChannelTestFeedback;
  }>({});
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // AI Clone form state
  const [cloneForm, setCloneForm] = useState<AICloneProfile>(aiClone);

  // Org form state
  const [orgForm, setOrgForm] = useState<OrgKnowledgeBase>(orgKnowledge);
  const [newCompName, setNewCompName] = useState("");
  const [newCompWeakness, setNewCompWeakness] = useState("");
  const [newCompAdvantage, setNewCompAdvantage] = useState("");
  const [newTierName, setNewTierName] = useState("");
  const [newTierPrice, setNewTierPrice] = useState("");
  const [newTierFeatures, setNewTierFeatures] = useState("");

  // Integrations state
  const [intForm, setIntForm] = useState<ChannelIntegrations>(integrations);

  // Resync local form drafts when StartupContext hydrates from localStorage or resets
  useEffect(() => {
    setCloneForm(aiClone);
  }, [aiClone, isHydrated]);

  useEffect(() => {
    setOrgForm(orgKnowledge);
  }, [orgKnowledge, isHydrated]);

  useEffect(() => {
    setIntForm(integrations);
  }, [integrations, isHydrated]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSaveClone = (e: React.FormEvent) => {
    e.preventDefault();
    updateAiClone(cloneForm);
    triggerSuccess();
  };

  const handleSaveOrg = (e: React.FormEvent) => {
    e.preventDefault();
    updateOrgKnowledge(orgForm);
    triggerSuccess();
  };

  const handleSaveIntegrations = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDiscordUrl = intForm.discordWebhookUrl.trim();
    if (trimmedDiscordUrl && !validateDiscordWebhookUrl(trimmedDiscordUrl)) {
      setIntegrationError(
        "Invalid Discord webhook URL. Must be an HTTPS discord.com or discordapp.com /api/webhooks/... URL."
      );
      return;
    }
    setIntegrationError(null);
    updateIntegrations({
      ...intForm,
      discordWebhookUrl: trimmedDiscordUrl,
    });
    triggerSuccess();
  };

  const triggerSuccess = () => {
    setSaveSuccess(true);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTestChannel = async (channel: "telegram" | "discord") => {
    if (!isAuthenticated || !activeWorkspaceId) {
      setChannelStatuses((prev) => ({
        ...prev,
        [channel]: {
          tone: "info",
          message: "Sign in to dispatch real Telegram/Discord test alerts",
        },
      }));
      return;
    }

    setTestingChannel(channel);
    setChannelStatuses((prev) => ({
      ...prev,
      [channel]: {
        tone: "info",
        message: `Dispatching live ${channel === "telegram" ? "Telegram" : "Discord"} test alert...`,
      },
    }));

    try {
      const res = await fetch(
        `/api/workspaces/${activeWorkspaceId}/integrations/test`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setChannelStatuses((prev) => ({
          ...prev,
          [channel]: {
            tone: "error",
            message:
              data.error ||
              `Failed to dispatch ${channel} test alert (${res.status}).`,
          },
        }));
        return;
      }

      setChannelStatuses((prev) => ({
        ...prev,
        [channel]: {
          tone: "success",
          message: `Live ${channel === "telegram" ? "Telegram" : "Discord"} test alert dispatched successfully.`,
        },
      }));
    } catch (err) {
      setChannelStatuses((prev) => ({
        ...prev,
        [channel]: {
          tone: "error",
          message:
            err instanceof Error
              ? err.message
              : `Failed to test ${channel} channel.`,
        },
      }));
    } finally {
      setTestingChannel(null);
    }
  };

  return (
    <div className="space-y-8 max-w-full">
      {/* Banner */}
      <GlassCard
        hasReflection
        className="p-6 bg-gradient-to-r from-[#141410] via-[#1a1a15] to-[#0d0d0b] border-[rgba(201,168,76,0.22)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.3)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>The 4-Layer Foundation</span>
              </span>
              <span className="text-xs text-[#928a79]">Layers 3 & 4: Org & AI-Clone</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#fbf7ef] tracking-tight">
              Knowledge Base & Founder Clone
            </h1>
            <p className="text-xs sm:text-sm text-[#d4cfc4] max-w-2xl leading-relaxed">
              Configure who your company is (Org Knowledge) and who you are as a founder (AI-Clone). Your autonomous co-founders inherit these decision rules, tone of voice, and veto guardrails.
            </p>
          </div>

          {saveSuccess && (
            <div className="p-3 rounded-[2px] bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-fade-in motion-reduce:animate-none">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Knowledge updated &amp; synced to central context!</span>
            </div>
          )}
        </div>

        {/* Tab Controls */}
        <div
          role="tablist"
          aria-label="Knowledge center sections"
          onKeyDown={handleTabListKeyDown}
          className="mt-6 flex flex-wrap items-center gap-2 pt-4 border-t border-[rgba(201,168,76,0.16)]"
        >
          <button
            ref={(el) => { tabRefs.current["ai-clone"] = el; }}
            id="knowledge-tab-ai-clone"
            type="button"
            role="tab"
            aria-selected={activeTab === "ai-clone"}
            aria-controls="knowledge-panel-ai-clone"
            tabIndex={activeTab === "ai-clone" ? 0 : -1}
            onClick={() => setActiveTab("ai-clone")}
            className={`flex items-center gap-2 px-4 py-2 rounded-[2px] text-xs font-semibold transition-all ${
              activeTab === "ai-clone"
                ? "bg-[#c9a84c]/20 text-[#c9a84c] border border-[rgba(201,168,76,0.4)] shadow-sm"
                : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            Layer 4: AI-Clone (Founder Persona)
          </button>

          <button
            ref={(el) => { tabRefs.current.org = el; }}
            id="knowledge-tab-org"
            type="button"
            role="tab"
            aria-selected={activeTab === "org"}
            aria-controls="knowledge-panel-org"
            tabIndex={activeTab === "org" ? 0 : -1}
            onClick={() => setActiveTab("org")}
            className={`flex items-center gap-2 px-4 py-2 rounded-[2px] text-xs font-semibold transition-all ${
              activeTab === "org"
                ? "bg-[#c9a84c]/25 text-[#e8c97a] border border-[rgba(201,168,76,0.4)] shadow-sm"
                : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            Layer 3: Org (Company Knowledge)
          </button>

          <button
            ref={(el) => { tabRefs.current.integrations = el; }}
            id="knowledge-tab-integrations"
            type="button"
            role="tab"
            aria-selected={activeTab === "integrations"}
            aria-controls="knowledge-panel-integrations"
            tabIndex={activeTab === "integrations" ? 0 : -1}
            onClick={() => setActiveTab("integrations")}
            className={`flex items-center gap-2 px-4 py-2 rounded-[2px] text-xs font-semibold transition-all ${
              activeTab === "integrations"
                ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 shadow-sm"
                : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            Channels & Webhooks
          </button>
        </div>
      </GlassCard>

      <AiKeyAndImportPanel
        workspaceId={activeWorkspaceId}
        isAuthenticated={isAuthenticated}
        defaultOpen={false}
        defaultTab="import"
        compactHeader
        title="Connect API Key or Import Existing AI Project Context"
        subtitle="Paste prior ChatGPT/Gemini/Claude chats, upload conversations.json, or link your repo to auto-populate Org Knowledge and Founder Memory."
        onProjectImported={(payload) => {
          applyImportedAiProject(payload.project);
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 3500);
        }}
      />

      {/* Layer 4: AI-Clone View */}
      {activeTab === "ai-clone" && (
        <div
          role="tabpanel"
          id="knowledge-panel-ai-clone"
          aria-labelledby="knowledge-tab-ai-clone"
        >
        <GlassCard className="p-6 bg-[#141410]/85 border-[rgba(201,168,76,0.16)] space-y-6">
          <div className="border-b border-[rgba(201,168,76,0.16)] pb-4">
            <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
              <BrainCircuit className="w-5 h-5 text-[#c9a84c]" />
              <span>AI-Clone Configuration (Founder Digital Projection)</span>
            </h2>
            <p className="text-xs text-[#928a79] mt-1">
              This layer travels with you across any project. It anchors how decisions are made, your risk tolerance, and rules derived from painful past mistakes.
            </p>
          </div>

          <form onSubmit={handleSaveClone} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="clone-founder-name" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Founder Name
                </label>
                <input
                  id="clone-founder-name"
                  type="text"
                  value={cloneForm.founderName}
                  onChange={(e) => setCloneForm({ ...cloneForm, founderName: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#c9a84c]"
                />
              </div>

              <div>
                <label htmlFor="clone-founder-role" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Founder Role
                </label>
                <input
                  id="clone-founder-role"
                  type="text"
                  value={cloneForm.founderRole}
                  onChange={(e) => setCloneForm({ ...cloneForm, founderRole: e.target.value })}
                  placeholder="e.g. Technical Solo Founder"
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#c9a84c]"
                />
              </div>

              <div>
                <label htmlFor="clone-comm-tone" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Founder Communication Tone
                </label>
                <select
                  id="clone-comm-tone"
                  value={cloneForm.communicationTone}
                  onChange={(e) =>
                    setCloneForm({
                      ...cloneForm,
                      communicationTone: e.target.value as AICloneProfile["communicationTone"],
                    })
                  }
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#c9a84c]"
                >
                  <option value="concise">Concise & Direct (No fluff, high velocity)</option>
                  <option value="analytical">Analytical (First-principles & data backed)</option>
                  <option value="inspirational">Inspirational & Bold</option>
                  <option value="direct">Direct & Ruthless (Aggressive prioritization)</option>
                </select>
              </div>
            </div>

            {/* Decision Principles */}
            <StringListEditor
              label="Core Decision Principles (Heuristics)"
              inputAriaLabel="New decision principle"
              items={cloneForm.decisionPrinciples}
              onChange={(decisionPrinciples) =>
                setCloneForm({ ...cloneForm, decisionPrinciples })
              }
              placeholder="Add a new decision heuristic (e.g. 'Never code before cash')..."
              itemPrefix="•"
              itemClassName="bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-[#f5f0e8]"
              removeButtonClassName="text-[#928a79]/85 hover:text-red-400"
              removeLabelPrefix="Remove decision principle"
            />

            {/* Veto Rules */}
            <StringListEditor
              labelClassName="flex items-center gap-1.5 text-xs font-semibold text-rose-300"
              label={
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Strict Veto Rules (Anti-Patterns Co-Founders Must Reject)</span>
                </>
              }
              inputAriaLabel="New veto rule"
              items={cloneForm.vetoRules}
              onChange={(vetoRules) => setCloneForm({ ...cloneForm, vetoRules })}
              placeholder="Add a veto rule (e.g. 'No free trials without credit card')..."
              itemPrefix="🚫"
              itemClassName="bg-rose-500/10 border border-rose-500/20 text-rose-200"
              removeButtonClassName="text-rose-400 hover:text-rose-200"
              removeLabelPrefix="Remove veto rule"
            />

            {/* Past Mistakes */}
            <StringListEditor
              labelClassName="flex items-center gap-1.5 text-xs font-semibold text-[#d4cfc4]"
              label={
                <>
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Past Founder Mistakes (Lessons Learned the Hard Way)</span>
                </>
              }
              inputAriaLabel="New past mistake"
              items={cloneForm.pastMistakes}
              onChange={(pastMistakes) =>
                setCloneForm({ ...cloneForm, pastMistakes })
              }
              placeholder="Add a mistake to avoid repeating (e.g. 'Spent $2k on Google Ads before PMF')..."
              itemPrefix="⚠️"
              itemClassName="bg-amber-500/10 border border-amber-500/20 text-amber-200"
              removeButtonClassName="text-amber-400 hover:text-amber-200"
              removeLabelPrefix="Remove past mistake"
            />

            <div className="pt-4 border-t border-[rgba(201,168,76,0.16)] flex justify-end">
              <Button type="submit" variant="primary">
                Save AI-Clone Profile
              </Button>
            </div>
          </form>
        </GlassCard>
        </div>
      )}

      {/* Layer 3: Org Knowledge View */}
      {activeTab === "org" && (
        <div
          role="tabpanel"
          id="knowledge-panel-org"
          aria-labelledby="knowledge-tab-org"
        >
        <GlassCard className="p-6 bg-[#141410]/85 border-[rgba(201,168,76,0.16)] space-y-6">
          <div className="border-b border-[rgba(201,168,76,0.16)] pb-4">
            <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
              <Building className="w-5 h-5 text-[#e8c97a]" />
              <span>Org Knowledge Base (What We Are Building)</span>
            </h2>
            <p className="text-xs text-[#928a79] mt-1">
              This layer stays with <strong className="text-[#e8c97a]">{project.name}</strong>. It defines the brand voice, elevator pitch, and competitive moat.
            </p>
          </div>

          <form onSubmit={handleSaveOrg} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="org-company-identity" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Company Identity
                </label>
                <input
                  id="org-company-identity"
                  type="text"
                  value={orgForm.companyIdentity}
                  onChange={(e) => setOrgForm({ ...orgForm, companyIdentity: e.target.value })}
                  placeholder="e.g. AI Co-Founder – Autonomous Execution Platform"
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
              </div>

              <div>
                <label htmlFor="org-value-proposition" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Core Value Proposition
                </label>
                <input
                  id="org-value-proposition"
                  type="text"
                  value={orgForm.valueProposition}
                  onChange={(e) => setOrgForm({ ...orgForm, valueProposition: e.target.value })}
                  placeholder="e.g. Turn startup hypotheses into 90-day validated execution"
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="org-elevator-pitch" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                Elevator Pitch (60-Second Hook)
              </label>
              <textarea
                id="org-elevator-pitch"
                rows={3}
                value={orgForm.elevatorPitch}
                onChange={(e) => setOrgForm({ ...orgForm, elevatorPitch: e.target.value })}
                className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="org-brand-voice" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Brand Voice & Tone
                </label>
                <input
                  id="org-brand-voice"
                  type="text"
                  value={orgForm.brandVoice}
                  onChange={(e) => setOrgForm({ ...orgForm, brandVoice: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
              </div>

              <div>
                <label htmlFor="org-target-icp" className="block text-xs font-semibold text-[#d4cfc4] mb-1.5">
                  Target Customer ICP
                </label>
                <input
                  id="org-target-icp"
                  type="text"
                  value={orgForm.targetICP}
                  onChange={(e) => setOrgForm({ ...orgForm, targetICP: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] focus:outline-none focus:border-[#e8c97a]"
                />
              </div>
            </div>

            {/* Pricing Tiers */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#d4cfc4]">
                Pricing Tiers & Monetization Packaging
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {orgForm.pricingTiers.map((tier, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#fbf7ef]">{tier.name}</span>
                        <span className="text-[11px] font-mono text-[#e8c97a] bg-[#c9a84c]/10 px-2 py-0.5 rounded border border-[rgba(201,168,76,0.2)]">
                          {tier.price}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setOrgForm({
                            ...orgForm,
                            pricingTiers: orgForm.pricingTiers.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label={`Remove pricing tier ${tier.name}`}
                        className="text-[#928a79]/85 hover:text-red-400 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[#928a79]">{tier.features}</p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] space-y-3">
                <span className="text-xs font-bold text-[#d4cfc4] block">Add Pricing Tier</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newTierName}
                    onChange={(e) => setNewTierName(e.target.value)}
                    aria-label="Pricing tier name"
                    placeholder="Tier Name (e.g. Pro)"
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                  <input
                    type="text"
                    value={newTierPrice}
                    onChange={(e) => setNewTierPrice(e.target.value)}
                    aria-label="Pricing tier price"
                    placeholder="Price (e.g. $49/mo)"
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                  <input
                    type="text"
                    value={newTierFeatures}
                    onChange={(e) => setNewTierFeatures(e.target.value)}
                    aria-label="Pricing tier features"
                    placeholder="Included features..."
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!newTierName.trim()) return;
                    setOrgForm({
                      ...orgForm,
                      pricingTiers: [
                        ...orgForm.pricingTiers,
                        {
                          name: newTierName.trim(),
                          price: newTierPrice.trim() || "$49/mo",
                          features: newTierFeatures.trim() || "Core platform access",
                        },
                      ],
                    });
                    setNewTierName("");
                    setNewTierPrice("");
                    setNewTierFeatures("");
                  }}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Tier
                </Button>
              </div>
            </div>

            {/* Competitor Dossiers */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#d4cfc4]">
                Competitor Dossier & Wedges
              </label>
              <div className="space-y-2.5">
                {orgForm.competitors.map((comp, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#fbf7ef] text-sm">{comp.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setOrgForm({
                            ...orgForm,
                            competitors: orgForm.competitors.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label={`Remove competitor ${comp.name}`}
                        className="text-[#928a79]/85 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[#928a79]">
                      <strong className="text-rose-400">Weakness:</strong> {comp.weakness}
                    </p>
                    <p className="text-[#d4cfc4]">
                      <strong className="text-emerald-400">Our Advantage:</strong> {comp.ourAdvantage}
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] space-y-3">
                <span className="text-xs font-bold text-[#d4cfc4] block">Add Competitor Dossier</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    aria-label="Competitor name"
                    value={newCompName}
                    onChange={(e) => setNewCompName(e.target.value)}
                    placeholder="Competitor Name..."
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                  <input
                    type="text"
                    aria-label="Competitor vulnerability"
                    value={newCompWeakness}
                    onChange={(e) => setNewCompWeakness(e.target.value)}
                    placeholder="Their Vulnerability..."
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                  <input
                    type="text"
                    aria-label="Our wedge advantage"
                    value={newCompAdvantage}
                    onChange={(e) => setNewCompAdvantage(e.target.value)}
                    placeholder="Our Wedge..."
                    className="px-3 py-1.5 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef]"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!newCompName.trim()) return;
                    setOrgForm({
                      ...orgForm,
                      competitors: [
                        ...orgForm.competitors,
                        {
                          name: newCompName.trim(),
                          weakness: newCompWeakness.trim() || "Complex & slow",
                          ourAdvantage: newCompAdvantage.trim() || "Lightweight & automated",
                        },
                      ],
                    });
                    setNewCompName("");
                    setNewCompWeakness("");
                    setNewCompAdvantage("");
                  }}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Competitor
                </Button>
              </div>
            </div>

            <div className="pt-4 border-t border-[rgba(201,168,76,0.16)] flex justify-end">
              <Button type="submit" variant="primary">
                Save Org Knowledge
              </Button>
            </div>
          </form>
        </GlassCard>
        </div>
      )}

      {/* Integrations View */}
      {activeTab === "integrations" && (
        <div
          role="tabpanel"
          id="knowledge-panel-integrations"
          aria-labelledby="knowledge-tab-integrations"
        >
        <GlassCard className="p-6 bg-[#141410]/85 border-[rgba(201,168,76,0.16)] space-y-6">
          <div className="border-b border-[rgba(201,168,76,0.16)] pb-4">
            <h2 className="text-lg font-bold text-[#fbf7ef] flex items-center gap-2">
              <Bell className="w-5 h-5 text-emerald-400" />
              <span>Channels & Telegram Dispatch Bridge</span>
            </h2>
            <p className="text-xs text-[#928a79] mt-1">
              Connect external channels so that your standing agents ping your phone via Telegram or Discord whenever routines produce deliverables or flag blockers.
            </p>
          </div>

          <form onSubmit={handleSaveIntegrations} className="space-y-6">
            <div className="p-3.5 rounded-[2px] bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Security notice:{" "}
                {isAuthenticated ? (
                  <>
                    When signed in, bot tokens and webhook URLs are transmitted over HTTPS and stored{" "}
                    <strong>encrypted with AES-256-GCM in PostgreSQL</strong> on the server — never written to{" "}
                    <code className="font-mono text-amber-100">localStorage</code> or returned to the browser.
                  </>
                ) : (
                  <>
                    In Demo Mode, bot tokens and webhook URLs stay in{" "}
                    <strong>session memory only</strong> and are never persisted to{" "}
                    <code className="font-mono text-amber-100">localStorage</code>.
                  </>
                )}
              </span>
            </div>

            <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.28)] text-[#e8c97a] flex items-center justify-center text-xl">
                    ✈️
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#fbf7ef]">Telegram Channel Dispatch</h3>
                    <p className="text-xs text-[#928a79]">Receive morning briefs and routine alerts directly in Telegram</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Enable Telegram channel dispatch"
                    checked={intForm.telegramEnabled}
                    onChange={(e) => setIntForm({ ...intForm, telegramEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#1a1a15] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#c9a84c]"></div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label htmlFor="telegram-bot-token" className="block text-[11px] font-semibold text-[#928a79] mb-1">
                    Telegram Bot Token (Session Only)
                  </label>
                  <input
                    id="telegram-bot-token"
                    type="password"
                    autoComplete="off"
                    value={intForm.telegramBotToken}
                    onChange={(e) => setIntForm({ ...intForm, telegramBotToken: e.target.value })}
                    placeholder="e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                    className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="telegram-chat-id" className="block text-[11px] font-semibold text-[#928a79] mb-1">
                    Telegram Chat ID
                  </label>
                  <input
                    id="telegram-chat-id"
                    type="text"
                    value={intForm.telegramChatId}
                    onChange={(e) => setIntForm({ ...intForm, telegramChatId: e.target.value })}
                    placeholder="e.g. -100123456789 or @founder_channel"
                    className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testingChannel === "telegram"}
                  onClick={() => handleTestChannel("telegram")}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  {testingChannel === "telegram" ? "Testing Telegram..." : "Test Telegram"}
                </Button>
                {channelStatuses.telegram && (
                  <span
                    role={channelStatuses.telegram.tone === "error" ? "alert" : "status"}
                    className={`text-xs font-mono animate-fade-in motion-reduce:animate-none ${
                      channelStatuses.telegram.tone === "error"
                        ? "text-rose-300"
                        : channelStatuses.telegram.tone === "success"
                        ? "text-emerald-300"
                        : "text-[#e8c97a]"
                    }`}
                  >
                    {channelStatuses.telegram.message}
                  </span>
                )}
              </div>
            </div>

            {/* Discord Webhook Integration */}
            <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.28)] text-[#e8c97a] flex items-center justify-center text-xl">
                    💬
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#fbf7ef]">Discord Webhook Dispatch</h3>
                    <p className="text-xs text-[#928a79]">Post standing routine outputs and blocker alerts to a Discord channel</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Enable Discord webhook dispatch"
                    checked={intForm.discordEnabled}
                    onChange={(e) => setIntForm({ ...intForm, discordEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#1a1a15] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#c9a84c]"></div>
                </label>
              </div>

              <div>
                <label htmlFor="discord-webhook-url" className="block text-[11px] font-semibold text-[#928a79] mb-1">
                  Discord Webhook URL (Session Only)
                </label>
                <input
                  id="discord-webhook-url"
                  type="password"
                  autoComplete="off"
                  value={intForm.discordWebhookUrl}
                  onChange={(e) => {
                    setIntForm({ ...intForm, discordWebhookUrl: e.target.value });
                    if (integrationError) setIntegrationError(null);
                  }}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.24)] text-[#fbf7ef] font-mono"
                />
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testingChannel === "discord"}
                  onClick={() => handleTestChannel("discord")}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  {testingChannel === "discord" ? "Testing Discord..." : "Test Discord"}
                </Button>
                {channelStatuses.discord && (
                  <span
                    role={channelStatuses.discord.tone === "error" ? "alert" : "status"}
                    className={`text-xs font-mono animate-fade-in motion-reduce:animate-none ${
                      channelStatuses.discord.tone === "error"
                        ? "text-rose-300"
                        : channelStatuses.discord.tone === "success"
                        ? "text-emerald-300"
                        : "text-[#e8c97a]"
                    }`}
                  >
                    {channelStatuses.discord.message}
                  </span>
                )}
              </div>
            </div>

            {integrationError && (
              <div
                role="alert"
                className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{integrationError}</span>
              </div>
            )}

            {/* Preferred LLM Provider */}
            <div className="p-4 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] space-y-3">
              <h3 className="text-xs font-bold text-[#fbf7ef] flex items-center gap-2">
                <Key className="w-4 h-4 text-[#e8c97a]" />
                <span>Default LLM Intelligence Transport</span>
              </h3>
              <p className="text-xs text-[#928a79]">
                Configure your preferred LLM provider. Use your own Gemini, OpenAI, or Claude API key above (or configure server keys in <code>.env.local</code>).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {[
                  { id: "gemini", name: "Google Gemini 2.5 / 3.5", badge: "Fast & Native TTS" },
                  { id: "anthropic", name: "Claude 3.5 Haiku / Sonnet", badge: "Agent SDK Optimized" },
                  { id: "openai", name: "OpenAI GPT-4o Mini", badge: "Direct Reasoning" },
                ].map((item) => {
                  const isSelected = intForm.preferredLlmProvider === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setIntForm({
                          ...intForm,
                          preferredLlmProvider: item.id as ChannelIntegrations["preferredLlmProvider"],
                        })
                      }
                      className={`p-3 rounded-[2px] border cursor-pointer transition-all text-left ${
                        isSelected
                          ? "bg-[#c9a84c]/15 border-[rgba(201,168,76,0.4)] text-[#fbf7ef]"
                          : "bg-[#141410]/70 border-[rgba(201,168,76,0.16)] text-[#928a79] hover:text-[#fbf7ef]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs">{item.name}</span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-[#e8c97a]" />
                        )}
                      </div>
                      <span className="text-[10px] text-[#928a79] block mt-1">{item.badge}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[rgba(201,168,76,0.16)] flex justify-end">
              <Button type="submit" variant="primary">
                Save Channel Settings
              </Button>
            </div>
          </form>
        </GlassCard>
        </div>
      )}
    </div>
  );
};
