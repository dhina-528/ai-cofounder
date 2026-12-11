"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
  locale: string;
  emailVerified?: boolean;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  stage: string;
  tagline?: string | null;
  readinessScore?: number;
  onboardingCompleted?: boolean;
  role: string;
}

interface AuthContextType {
  user: AuthUser | null;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  activeWorkspaceId: string | null;
  isLoading: boolean;
  refreshAuth: () => Promise<void>;
  setActiveWorkspaceId: (id: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    workspaceName?: string;
  }) => Promise<{ ok: boolean; error?: string; workspaceId?: string }>;
  logout: () => Promise<void>;
  createWorkspace: (data: {
    name: string;
    stage?: string;
    description?: string;
  }) => Promise<{ ok: boolean; error?: string; workspace?: WorkspaceSummary }>;
}

const ACTIVE_WS_KEY = "aicf_active_workspace_id";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setWorkspaces([]);
        setIsLoading(false);
        return;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      const list: WorkspaceSummary[] = Array.isArray(data.workspaces) ? data.workspaces : [];
      setWorkspaces(list);

      const savedId =
        typeof window !== "undefined" ? localStorage.getItem(ACTIVE_WS_KEY) : null;
      const validSaved = list.find((w) => w.id === savedId);
      const nextId = validSaved?.id ?? list[0]?.id ?? null;
      setActiveWorkspaceIdState(nextId);
      if (nextId && typeof window !== "undefined") {
        localStorage.setItem(ACTIVE_WS_KEY, nextId);
      }
    } catch {
      setUser(null);
      setWorkspaces([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const setActiveWorkspaceId = useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    if (typeof window !== "undefined") {
      localStorage.setItem(ACTIVE_WS_KEY, id);
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || "Login failed." };
        }
        await refreshAuth();
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while signing in." };
      }
    },
    [refreshAuth]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      workspaceName?: string;
    }) => {
      try {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || "Registration failed." };
        }
        if (data.workspace?.id && typeof window !== "undefined") {
          localStorage.setItem(ACTIVE_WS_KEY, data.workspace.id);
        }
        await refreshAuth();
        return { ok: true, workspaceId: data.workspace?.id };
      } catch {
        return { ok: false, error: "Network error while registering." };
      }
    },
    [refreshAuth]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceIdState(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem(ACTIVE_WS_KEY);
    }
  }, []);

  const createWorkspace = useCallback(
    async (payload: { name: string; stage?: string; description?: string }) => {
      try {
        const res = await fetch("/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || "Failed to create workspace." };
        }
        if (data.workspace?.id && typeof window !== "undefined") {
          localStorage.setItem(ACTIVE_WS_KEY, data.workspace.id);
        }
        await refreshAuth();
        return { ok: true, workspace: data.workspace };
      } catch {
        return { ok: false, error: "Network error while creating workspace." };
      }
    },
    [refreshAuth]
  );

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        activeWorkspaceId: activeWorkspace?.id ?? null,
        isLoading,
        refreshAuth,
        setActiveWorkspaceId,
        login,
        register,
        logout,
        createWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
