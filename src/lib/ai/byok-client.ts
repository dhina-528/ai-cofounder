"use client";

export type ClientByokProvider = "google" | "openai" | "anthropic";

export interface ClientByokKeys {
  google?: string;
  openai?: string;
  anthropic?: string;
}

const SESSION_BYOK_STORAGE_KEY = "ai_cofounder_byok_session_v1";
export const BYOK_UPDATED_EVENT = "ai-cofounder-byok-updated";

export const BYOK_HEADER_NAMES: Record<ClientByokProvider, string> = {
  google: "x-byok-gemini-key",
  openai: "x-byok-openai-key",
  anthropic: "x-byok-anthropic-key",
};

function sanitizeClientKey(raw?: string | null): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 512) return undefined;
  return trimmed;
}

export function maskClientKeyHint(raw?: string | null): string {
  const clean = typeof raw === "string" ? raw.trim() : "";
  if (!clean) return "";
  if (clean.length <= 6) return "••••";
  return `••••${clean.slice(-4)}`;
}

export function getStoredByokKeys(): ClientByokKeys {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(SESSION_BYOK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const google = sanitizeClientKey(
      typeof parsed.google === "string" ? parsed.google : undefined
    );
    const openai = sanitizeClientKey(
      typeof parsed.openai === "string" ? parsed.openai : undefined
    );
    const anthropic = sanitizeClientKey(
      typeof parsed.anthropic === "string" ? parsed.anthropic : undefined
    );
    return {
      ...(google ? { google } : {}),
      ...(openai ? { openai } : {}),
      ...(anthropic ? { anthropic } : {}),
    };
  } catch {
    return {};
  }
}

function writeStoredByokKeys(keys: ClientByokKeys): void {
  if (typeof window === "undefined") return;
  try {
    if (!keys.google && !keys.openai && !keys.anthropic) {
      window.sessionStorage.removeItem(SESSION_BYOK_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_BYOK_STORAGE_KEY, JSON.stringify(keys));
    }
    window.dispatchEvent(new CustomEvent(BYOK_UPDATED_EVENT));
  } catch {
    // Ignore sessionStorage failures in private modes.
  }
}

export function setStoredByokKey(provider: ClientByokProvider, apiKey: string): void {
  const clean = sanitizeClientKey(apiKey);
  const current = getStoredByokKeys();
  if (!clean) {
    delete current[provider];
  } else {
    current[provider] = clean;
  }
  writeStoredByokKeys(current);
}

export function clearStoredByokKey(provider: ClientByokProvider): void {
  const current = getStoredByokKeys();
  delete current[provider];
  writeStoredByokKeys(current);
}

export function clearAllStoredByokKeys(): void {
  writeStoredByokKeys({});
}

export function getConfiguredByokProviders(): ClientByokProvider[] {
  const keys = getStoredByokKeys();
  const list: ClientByokProvider[] = [];
  if (keys.google) list.push("google");
  if (keys.openai) list.push("openai");
  if (keys.anthropic) list.push("anthropic");
  return list;
}

export function getByokHeaders(overrideKeys?: ClientByokKeys): Record<string, string> {
  const stored = getStoredByokKeys();
  const google = sanitizeClientKey(overrideKeys?.google) ?? stored.google;
  const openai = sanitizeClientKey(overrideKeys?.openai) ?? stored.openai;
  const anthropic = sanitizeClientKey(overrideKeys?.anthropic) ?? stored.anthropic;

  const headers: Record<string, string> = {};
  if (google) headers[BYOK_HEADER_NAMES.google] = google;
  if (openai) headers[BYOK_HEADER_NAMES.openai] = openai;
  if (anthropic) headers[BYOK_HEADER_NAMES.anthropic] = anthropic;
  return headers;
}
