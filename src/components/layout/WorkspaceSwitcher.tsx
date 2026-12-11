"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Plus,
  Check,
  LogOut,
  LogIn,
  Building2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export const WorkspaceSwitcher: React.FC = () => {
  const router = useRouter();
  const {
    user,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    createWorkspace,
    logout,
    isLoading,
  } = useAuth();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newStage, setNewStage] = useState("idea");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) {
    return (
      <div className="p-3 rounded-xl bg-navy-900/80 border border-slate-800/80 animate-pulse h-20" />
    );
  }

  if (!user) {
    return (
      <div className="p-3.5 rounded-xl bg-navy-900/80 border border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
          <Building2 className="w-4 h-4 text-brand-cyan" />
          <span>Sign in for Workspace Sync</span>
        </div>
        <p className="text-[11px] text-slate-400">
          Create a founder account to persist startups, agents, and roadmaps in PostgreSQL.
        </p>
        <div className="flex gap-2">
          <Link
            href="/login"
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30 text-xs font-semibold text-center hover:bg-brand-cyan/30 transition flex items-center justify-center gap-1"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In
          </Link>
          <Link
            href="/register"
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold text-center hover:bg-slate-700 transition"
          >
            Register
          </Link>
        </div>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    setSubmitting(true);
    const res = await createWorkspace({ name: newName.trim(), stage: newStage });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Failed to create workspace");
      return;
    }
    setNewName("");
    setCreating(false);
    setOpen(false);
    router.refresh();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full p-3 rounded-xl bg-navy-900/80 border border-slate-800/80 hover:border-brand-cyan/40 transition text-left"
      >
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
            Workspace ({activeWorkspace?.role || "FOUNDER"})
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </div>
        <div className="text-sm font-bold text-white truncate">
          {activeWorkspace?.name || "Select Workspace"}
        </div>
        <div className="text-[11px] text-slate-400 truncate mt-0.5">
          {user.email} • {activeWorkspace?.stage || "idea"}
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-2 z-50 rounded-xl bg-navy-900 border border-slate-700/80 shadow-glass p-2 space-y-1">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Your Startup Workspaces
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1">
            {workspaces.map((ws) => {
              const isCurrent = ws.id === activeWorkspace?.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setOpen(false);
                    router.refresh();
                  }}
                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between transition ${
                    isCurrent
                      ? "bg-brand-cyan/15 text-white border border-brand-cyan/30"
                      : "text-slate-300 hover:bg-navy-800"
                  }`}
                >
                  <div className="truncate">
                    <div className="font-semibold truncate">{ws.name}</div>
                    <div className="text-[10px] text-slate-400 uppercase">{ws.stage}</div>
                  </div>
                  {isCurrent && <Check className="w-3.5 h-3.5 text-brand-cyan shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="pt-1 border-t border-slate-800 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-brand-cyan hover:bg-brand-cyan/10 flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              New Startup Workspace
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                setOpen(false);
                router.push("/login");
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-navy-900 border border-slate-700 p-6 shadow-glass">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">Create Startup Workspace</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Startup Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., NovaPay"
                  className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-cyan"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Current Stage
                </label>
                <select
                  value={newStage}
                  onChange={(e) => setNewStage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-cyan"
                >
                  <option value="idea">Idea Stage</option>
                  <option value="discovery">Problem Discovery</option>
                  <option value="validation">Customer Validation</option>
                  <option value="mvp">MVP Development</option>
                  <option value="launch">Product Launch</option>
                  <option value="growth">Early Traction / Growth</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
