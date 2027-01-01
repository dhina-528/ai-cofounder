"use client";

import React, { useEffect, useState } from "react";
import {
  clearStoredByokKey,
  getByokHeaders,
  getStoredByokKeys,
  maskClientKeyHint,
  setStoredByokKey,
  type ClientByokProvider,
} from "@/lib/ai/byok-client";
import type { ImportedProjectData } from "@/lib/ai/project-importer";
import type { DiscoveredOpenAiResource } from "@/lib/ai/byok";
import { AssistantAvatar3D } from "@/components/agents/AssistantAvatar3D";
import { Tilt3DCard } from "@/components/ui/Spatial3D";
import { Button } from "@/components/ui/Button";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  EyeOff,
  FileJson,
  FolderGit2,
  KeyRound,
  Link2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
} from "lucide-react";

export interface ImportedProjectPayload {
  project: ImportedProjectData;
  mode: "live" | "heuristic";
  provider: string;
  sourcesUsed: string[];
  openAiResources: DiscoveredOpenAiResource[];
  warning?: string;
  persisted?: boolean;
  workspaceState?: unknown;
}

interface ProviderState {
  input: string;
  show: boolean;
  savedInSession: boolean;
  savedInWorkspace: boolean;
  hint: string;
  verifying: boolean;
  verified: boolean | null;
  verifyMessage: string;
}

interface AiKeyAndImportPanelProps {
  workspaceId?: string | null;
  isAuthenticated?: boolean;
  defaultOpen?: boolean;
  defaultTab?: "keys" | "import";
  compactHeader?: boolean;
  persistImportedToWorkspace?: boolean;
  title?: string;
  subtitle?: string;
  onKeysChanged?: () => void;
  onProjectImported?: (payload: ImportedProjectPayload) => void;
}

const PROVIDER_META: Array<{
  id: ClientByokProvider;
  label: string;
  badge: string;
  placeholder: string;
  accent: string;
}> = [
  {
    id: "google",
    label: "Google Gemini",
    badge: "Text + TTS Voice",
    placeholder: "AIza...",
    accent: "from-[#1a1a15] to-[#141410] border-[rgba(201,168,76,0.28)]",
  },
  {
    id: "openai",
    label: "OpenAI",
    badge: "GPT + Assistants/Files",
    placeholder: "sk-...",
    accent: "from-[#161914] to-[#141410] border-emerald-500/25",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    badge: "Deep Reasoning",
    placeholder: "sk-ant-...",
    accent: "from-[#1c1812] to-[#141410] border-amber-500/25",
  },
];

function initialProviderState(): Record<ClientByokProvider, ProviderState> {
  return {
    google: {
      input: "",
      show: false,
      savedInSession: false,
      savedInWorkspace: false,
      hint: "",
      verifying: false,
      verified: null,
      verifyMessage: "",
    },
    openai: {
      input: "",
      show: false,
      savedInSession: false,
      savedInWorkspace: false,
      hint: "",
      verifying: false,
      verified: null,
      verifyMessage: "",
    },
    anthropic: {
      input: "",
      show: false,
      savedInSession: false,
      savedInWorkspace: false,
      hint: "",
      verifying: false,
      verified: null,
      verifyMessage: "",
    },
  };
}

export const AiKeyAndImportPanel: React.FC<AiKeyAndImportPanelProps> = ({
  workspaceId,
  isAuthenticated = false,
  defaultOpen = true,
  defaultTab = "keys",
  compactHeader = false,
  persistImportedToWorkspace,
  title = "Bring Your AI Key & Import Existing AI Project",
  subtitle = "Connect your Gemini, OpenAI, or Claude API key and import work you already created with AI — Anu, Kavin & Arjun will pick up right where you left off.",
  onKeysChanged,
  onProjectImported,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<"keys" | "import">(defaultTab);
  const [providers, setProviders] = useState<Record<ClientByokProvider, ProviderState>>(
    initialProviderState
  );
  const [savingKeys, setSavingKeys] = useState(false);
  const [keyStatusBanner, setKeyStatusBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [discoveredOpenAi, setDiscoveredOpenAi] = useState<DiscoveredOpenAiResource[]>([]);

  // Import state
  const [chatExportText, setChatExportText] = useState("");
  const [chatFileName, setChatFileName] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [includeOpenAiResources, setIncludeOpenAiResources] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importedPreview, setImportedPreview] = useState<ImportedProjectPayload | null>(null);

  useEffect(() => {
    const stored = getStoredByokKeys();
    setProviders((prev) => ({
      google: {
        ...prev.google,
        savedInSession: Boolean(stored.google),
        hint: stored.google ? maskClientKeyHint(stored.google) : prev.google.hint,
      },
      openai: {
        ...prev.openai,
        savedInSession: Boolean(stored.openai),
        hint: stored.openai ? maskClientKeyHint(stored.openai) : prev.openai.hint,
      },
      anthropic: {
        ...prev.anthropic,
        savedInSession: Boolean(stored.anthropic),
        hint: stored.anthropic ? maskClientKeyHint(stored.anthropic) : prev.anthropic.hint,
      },
    }));
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !workspaceId) return;
    let active = true;
    const loadWorkspaceStatus = async () => {
      try {
        const res = await fetch(
          `/api/ai/keys?workspaceId=${encodeURIComponent(workspaceId)}`,
          { headers: getByokHeaders() }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          workspaceKeys?: {
            gemini?: { configured: boolean; hint: string };
            openai?: { configured: boolean; hint: string };
            anthropic?: { configured: boolean; hint: string };
          };
        };
        if (!active || !data.workspaceKeys) return;
        const wk = data.workspaceKeys;
        setProviders((prev) => ({
          google: {
            ...prev.google,
            savedInWorkspace: Boolean(wk.gemini?.configured),
            hint: wk.gemini?.hint || prev.google.hint,
          },
          openai: {
            ...prev.openai,
            savedInWorkspace: Boolean(wk.openai?.configured),
            hint: wk.openai?.hint || prev.openai.hint,
          },
          anthropic: {
            ...prev.anthropic,
            savedInWorkspace: Boolean(wk.anthropic?.configured),
            hint: wk.anthropic?.hint || prev.anthropic.hint,
          },
        }));
      } catch {
        // Non-critical sync check
      }
    };
    void loadWorkspaceStatus();
    return () => {
      active = false;
    };
  }, [isAuthenticated, workspaceId]);

  const updateProviderField = (
    id: ClientByokProvider,
    patch: Partial<ProviderState>
  ) => {
    setProviders((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleVerifyKey = async (id: ClientByokProvider) => {
    const state = providers[id];
    const candidate = state.input.trim() || getStoredByokKeys()[id] || "";
    if (!candidate && !(isAuthenticated && workspaceId && state.savedInWorkspace)) {
      updateProviderField(id, {
        verified: false,
        verifyMessage: "Paste an API key first to test connection.",
      });
      return;
    }

    updateProviderField(id, { verifying: true, verified: null, verifyMessage: "" });
    try {
      const res = await fetch("/api/ai/keys/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getByokHeaders(),
        },
        body: JSON.stringify({
          provider: id,
          ...(candidate ? { apiKey: candidate } : {}),
          ...(workspaceId ? { workspaceId } : {}),
        }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        modelChecked?: string;
        keyHint?: string;
        error?: string;
        discoveredResources?: DiscoveredOpenAiResource[];
      };

      if (res.ok && data.valid) {
        if (candidate) {
          setStoredByokKey(id, candidate);
        }
        updateProviderField(id, {
          verifying: false,
          verified: true,
          savedInSession: Boolean(candidate) || state.savedInSession,
          hint: data.keyHint || state.hint,
          verifyMessage: `Connected (${data.modelChecked || "live"})`,
        });
        if (id === "openai" && Array.isArray(data.discoveredResources)) {
          setDiscoveredOpenAi(data.discoveredResources);
        }
        onKeysChanged?.();
      } else {
        updateProviderField(id, {
          verifying: false,
          verified: false,
          verifyMessage: data.error || "Key check failed. Double-check permissions.",
        });
      }
    } catch {
      updateProviderField(id, {
        verifying: false,
        verified: false,
        verifyMessage: "Network error while verifying API key.",
      });
    }
  };

  const handleSaveKeys = async () => {
    setSavingKeys(true);
    setKeyStatusBanner(null);

    try {
      const payload: Record<string, unknown> = { workspaceId };
      let anyTyped = false;

      for (const { id } of PROVIDER_META) {
        const trimmed = providers[id].input.trim();
        if (trimmed) {
          anyTyped = true;
          setStoredByokKey(id, trimmed);
          updateProviderField(id, {
            savedInSession: true,
            hint: maskClientKeyHint(trimmed),
            input: "",
          });
          if (id === "google") payload.geminiApiKey = trimmed;
          if (id === "openai") payload.openaiApiKey = trimmed;
          if (id === "anthropic") payload.anthropicApiKey = trimmed;
        }
      }

      if (isAuthenticated && workspaceId && anyTyped) {
        const res = await fetch("/api/ai/keys", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          error?: string;
          workspaceKeys?: {
            gemini?: { configured: boolean; hint: string };
            openai?: { configured: boolean; hint: string };
            anthropic?: { configured: boolean; hint: string };
          };
        };
        if (!res.ok) {
          setKeyStatusBanner({
            type: "error",
            text: data.error || "Saved to browser session, but workspace encryption failed.",
          });
          setSavingKeys(false);
          return;
        }
        if (data.workspaceKeys) {
          setProviders((prev) => ({
            google: {
              ...prev.google,
              savedInWorkspace: Boolean(data.workspaceKeys?.gemini?.configured),
              hint: data.workspaceKeys?.gemini?.hint || prev.google.hint,
            },
            openai: {
              ...prev.openai,
              savedInWorkspace: Boolean(data.workspaceKeys?.openai?.configured),
              hint: data.workspaceKeys?.openai?.hint || prev.openai.hint,
            },
            anthropic: {
              ...prev.anthropic,
              savedInWorkspace: Boolean(data.workspaceKeys?.anthropic?.configured),
              hint: data.workspaceKeys?.anthropic?.hint || prev.anthropic.hint,
            },
          }));
        }
        setKeyStatusBanner({
          type: "success",
          text: "API key(s) encrypted with AES-256-GCM in your workspace and active in this session.",
        });
      } else if (anyTyped) {
        setKeyStatusBanner({
          type: "success",
          text: "API key(s) active in browser session storage (never persisted to localStorage). Sign in anytime to encrypt to your workspace.",
        });
      } else {
        setKeyStatusBanner({
          type: "error",
          text: "Paste at least one Gemini, OpenAI, or Anthropic API key to save.",
        });
      }

      onKeysChanged?.();
    } catch {
      setKeyStatusBanner({
        type: "error",
        text: "Failed to save API keys.",
      });
    } finally {
      setSavingKeys(false);
    }
  };

  const handleClearKey = async (id: ClientByokProvider) => {
    clearStoredByokKey(id);
    updateProviderField(id, {
      input: "",
      savedInSession: false,
      savedInWorkspace: false,
      hint: "",
      verified: null,
      verifyMessage: "",
    });
    if (id === "openai") {
      setDiscoveredOpenAi([]);
    }

    if (isAuthenticated && workspaceId) {
      await fetch("/api/ai/keys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          clearProviders: [id],
        }),
      }).catch(() => undefined);
    }
    onKeysChanged?.();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setChatFileName(file.name);
    try {
      const content = await file.text();
      setChatExportText(content.slice(0, 280_000));
      setImportError(null);
    } catch {
      setImportError("Could not read uploaded file. Try pasting the text directly.");
    }
  };

  const handleImportProject = async (persistToWorkspace: boolean) => {
    setImporting(true);
    setImportError(null);

    try {
      // Ensure any typed-but-unsaved key is immediately available in session headers too
      for (const { id } of PROVIDER_META) {
        const typed = providers[id].input.trim();
        if (typed) {
          setStoredByokKey(id, typed);
          updateProviderField(id, {
            savedInSession: true,
            hint: maskClientKeyHint(typed),
          });
        }
      }

      const res = await fetch("/api/ai/import-project", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getByokHeaders(),
        },
        body: JSON.stringify({
          ...(workspaceId ? { workspaceId } : {}),
          persistToWorkspace: Boolean(persistToWorkspace && isAuthenticated && workspaceId),
          chatExportText: chatExportText.trim() || undefined,
          rawNotes: rawNotes.trim() || undefined,
          websiteUrl: websiteUrl.trim() || undefined,
          githubRepoUrl: githubRepoUrl.trim() || undefined,
          includeOpenAiResources,
        }),
      });

      const data = (await res.json()) as ImportedProjectPayload & { error?: string };
      if (!res.ok || !data.project) {
        setImportError(data.error || "Could not extract project details.");
        setImporting(false);
        return;
      }

      setImportedPreview(data);
      if (Array.isArray(data.openAiResources) && data.openAiResources.length > 0) {
        setDiscoveredOpenAi(data.openAiResources);
      }
      onProjectImported?.(data);
    } catch {
      setImportError("Failed to import existing AI project context.");
    } finally {
      setImporting(false);
    }
  };

  const activeCount = PROVIDER_META.filter(
    ({ id }) => providers[id].savedInSession || providers[id].savedInWorkspace
  ).length;

  return (
    <Tilt3DCard
      intensity={4}
      className="rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#141410]/95 backdrop-blur-xl shadow-glass overflow-hidden"
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(201,168,76,0.16)] bg-gradient-to-r from-[#1a1a15] via-[#141410] to-[#181712] ${
          compactHeader ? "px-5 py-4" : "px-6 py-5"
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <AssistantAvatar3D
            agentKeyOrId={importing ? "nexus-product" : "vanguard-strategy"}
            size="sm"
            state={importing ? "deploying" : activeCount > 0 ? "assigned" : "idle"}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-serif text-base sm:text-lg font-medium text-[#fbf7ef] tracking-tight">
                {title}
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <ShieldCheck className="w-3 h-3" />
                {activeCount > 0 ? `${activeCount} Key Active` : "BYOK Ready"}
              </span>
            </div>
            <p className="text-xs text-[#d4cfc4] mt-0.5 line-clamp-2">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[2px] bg-[#0d0d0b] p-1 border border-[rgba(201,168,76,0.2)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("keys");
                setIsOpen(true);
              }}
              className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-colors duration-200 smooth-spring flex items-center gap-1.5 ${
                activeTab === "keys"
                  ? "bg-[#c9a84c] text-[#17140c] font-bold"
                  : "text-[#928a79] hover:text-[#fbf7ef]"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              API Keys
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("import");
                setIsOpen(true);
              }}
              className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-colors duration-200 smooth-spring flex items-center gap-1.5 ${
                activeTab === "import"
                  ? "bg-[#c9a84c] text-[#17140c] font-bold"
                  : "text-[#928a79] hover:text-[#fbf7ef]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Import AI Project
            </button>
          </div>

          <button
            type="button"
            aria-label={isOpen ? "Collapse AI Key and Import panel" : "Expand AI Key and Import panel"}
            onClick={() => setIsOpen((v) => !v)}
            className="p-2 rounded-[2px] border border-[rgba(201,168,76,0.22)] bg-[#0d0d0b] text-[#d4cfc4] hover:text-[#fbf7ef] hover:border-[rgba(232,201,122,0.5)] transition-colors duration-200 smooth-spring"
          >
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="p-5 sm:p-6 space-y-5">
          {activeTab === "keys" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {PROVIDER_META.map((meta) => {
                  const st = providers[meta.id];
                  const hasSaved = st.savedInSession || st.savedInWorkspace;
                  return (
                    <div
                      key={meta.id}
                      className={`rounded-[2px] border bg-gradient-to-br ${meta.accent} hover:border-[rgba(232,201,122,0.45)] transition-colors duration-200 smooth-spring p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-[#fbf7ef] flex items-center gap-1.5">
                            <Cpu className="w-3.5 h-3.5 text-[#e8c97a]" />
                            {meta.label}
                          </div>
                          <div className="text-[11px] text-[#928a79]">{meta.badge}</div>
                        </div>
                        {hasSaved && (
                          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {st.savedInWorkspace ? `Encrypted ${st.hint}` : `Session ${st.hint}`}
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          type={st.show ? "text" : "password"}
                          aria-label={`${meta.label} API Key`}
                          value={st.input}
                          onChange={(e) =>
                            updateProviderField(meta.id, { input: e.target.value })
                          }
                          placeholder={
                            hasSaved ? `Configured (${st.hint}) — paste to replace` : meta.placeholder
                          }
                          autoComplete="off"
                          className="w-full pr-9 pl-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
                        />
                        <button
                          type="button"
                          aria-label={st.show ? `Hide ${meta.label} key` : `Show ${meta.label} key`}
                          onClick={() => updateProviderField(meta.id, { show: !st.show })}
                          className="absolute right-2.5 top-2 text-[#928a79] hover:text-[#fbf7ef] transition-colors"
                        >
                          {st.show ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          isLoading={st.verifying}
                          onClick={() => handleVerifyKey(meta.id)}
                          className="text-[11px]"
                        >
                          Verify Key
                        </Button>
                        {(hasSaved || st.input) && (
                          <button
                            type="button"
                            aria-label={`Clear ${meta.label} key`}
                            onClick={() => handleClearKey(meta.id)}
                            className="p-1.5 rounded-[2px] text-[#928a79] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {st.verifyMessage && (
                        <div
                          className={`text-[11px] flex items-center gap-1.5 ${
                            st.verified ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {st.verified ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{st.verifyMessage}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {discoveredOpenAi.length > 0 && (
                <div className="rounded-[2px] border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-2">
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Discovered {discoveredOpenAi.length} existing OpenAI project resource(s) on your key
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {discoveredOpenAi.map((item) => (
                      <span
                        key={`${item.kind}-${item.id}`}
                        className="px-2.5 py-1 rounded-[2px] text-[11px] bg-[#0d0d0b] border border-emerald-500/20 text-[#d4cfc4]"
                      >
                        <strong className="text-emerald-300 uppercase mr-1">{item.kind}</strong>
                        {item.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {keyStatusBanner && (
                <div
                  className={`p-3 rounded-[2px] text-xs flex items-center gap-2 border ${
                    keyStatusBanner.type === "success"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  }`}
                >
                  {keyStatusBanner.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{keyStatusBanner.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[#928a79]">
                  Demo keys stay strictly in browser sessionStorage and vanish when closed; signed-in keys are AES-256-GCM encrypted in PostgreSQL.
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab("import")}
                  >
                    Next: Import Existing AI Project
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={savingKeys}
                    onClick={handleSaveKeys}
                  >
                    {isAuthenticated && workspaceId ? "Encrypt & Save Keys" : "Activate Key for Session"}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-[2px] bg-[#0d0d0b]/80 border border-[rgba(201,168,76,0.16)] p-3.5">
                <AssistantAvatar3D agentKeyOrId="scout-validation" size="sm" state="assigned" />
                <div className="text-xs text-[#d4cfc4]">
                  <span className="font-semibold text-[#fbf7ef]">Kavin & Arjun:</span> Upload a ChatGPT{" "}
                  <code className="text-[#e8c97a]">conversations.json</code> export, paste your earlier AI prompt/PRD notes, or drop your website/GitHub repo. Using your connected key, we&apos;ll extract your full project context automatically.
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#d4cfc4]">
                    1. Upload AI Chat Export (.json, .md, .txt)
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-[2px] border border-dashed border-[rgba(201,168,76,0.28)] bg-[#0d0d0b]/80 hover:border-[#e8c97a] cursor-pointer transition-colors duration-200 smooth-spring">
                    <div className="flex items-center gap-2.5 text-xs text-[#d4cfc4] min-w-0">
                      <Upload className="w-4 h-4 text-[#e8c97a] shrink-0" />
                      <span className="truncate">
                        {chatFileName || "Choose conversations.json or exported markdown..."}
                      </span>
                    </div>
                    <FileJson className="w-4 h-4 text-[#928a79] shrink-0" />
                    <input
                      type="file"
                      accept=".json,.md,.txt,.markdown,application/json,text/plain,text/markdown"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#d4cfc4] pt-1">
                    2. Or Paste Previous AI Chats / Spec / PRD Notes
                  </label>
                  <textarea
                    rows={4}
                    aria-label="Previous AI project notes or chat export"
                    value={rawNotes}
                    onChange={(e) => setRawNotes(e.target.value)}
                    placeholder="Paste your prior Gemini/ChatGPT/Claude brainstorming, feature list, ICP, pricing ideas, or project README..."
                    className="w-full px-3.5 py-2.5 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
                  />
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#d4cfc4]">
                    3. Optional Live Project Links (Public Website / GitHub)
                  </label>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-[#928a79] absolute left-3 top-2.5" />
                    <input
                      type="url"
                      aria-label="Existing project website URL"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://your-existing-project.com"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
                    />
                  </div>
                  <div className="relative">
                    <FolderGit2 className="w-3.5 h-3.5 text-[#928a79] absolute left-3 top-2.5" />
                    <input
                      type="url"
                      aria-label="Existing project GitHub URL"
                      value={githubRepoUrl}
                      onChange={(e) => setGithubRepoUrl(e.target.value)}
                      placeholder="https://github.com/founder/existing-project"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:border-[#e8c97a] transition-colors"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 pt-2 text-xs text-[#d4cfc4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeOpenAiResources}
                      onChange={(e) => setIncludeOpenAiResources(e.target.checked)}
                      className="mt-0.5 rounded-[2px] border-[rgba(201,168,76,0.3)] bg-[#0d0d0b] text-[#c9a84c]"
                    />
                    <span>
                      Auto-discover OpenAI Assistants, Vector Stores & uploaded Files when an OpenAI key is connected
                    </span>
                  </label>

                  {importError && (
                    <div className="p-3 rounded-[2px] bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{importError}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={importing}
                      leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                      onClick={() =>
                        handleImportProject(
                          persistImportedToWorkspace !== undefined
                            ? persistImportedToWorkspace
                            : Boolean(isAuthenticated && workspaceId)
                        )
                      }
                    >
                      {(
                        persistImportedToWorkspace !== undefined
                          ? persistImportedToWorkspace
                          : Boolean(isAuthenticated && workspaceId)
                      )
                        ? "Extract & Apply to Workspace"
                        : "Extract & Prefill Project"}
                    </Button>
                  </div>
                </div>
              </div>

              {importedPreview && (
                <div className="rounded-[2px] border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Imported Project: {importedPreview.project.name} ({importedPreview.project.currentStage})
                    </div>
                    <span className="text-[11px] text-[#d4cfc4]">
                      Mode: <strong className="text-[#fbf7ef]">{importedPreview.mode}</strong> ({importedPreview.provider})
                    </span>
                  </div>
                  <p className="text-xs text-[#f5f0e8]">{importedPreview.project.tagline}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {importedPreview.sourcesUsed.map((src) => (
                      <span
                        key={src}
                        className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono bg-[#0d0d0b] border border-[rgba(201,168,76,0.2)] text-[#d4cfc4]"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                  {importedPreview.warning && (
                    <p className="text-[11px] text-amber-300">{importedPreview.warning}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Tilt3DCard>
  );
};
