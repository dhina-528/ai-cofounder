"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Users,
  FolderKanban,
  Building2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Save,
} from "lucide-react";
import { WorkspacePlatformShell } from "@/components/layout/WorkspacePlatformShell";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { LivePresenceBar } from "@/components/ui/LivePresenceBar";
import { useStartup } from "@/context/StartupContext";

interface UserProfile {
  id: string;
  name: string | null;
  email: string;
  timezone: string;
  locale: string;
}

interface MemberItem {
  id: string;
  userId: string;
  role: "OWNER" | "EDITOR" | "VIEWER";
  user: { id: string; name: string | null; email: string };
}

interface ProjectItem {
  id: string;
  name: string;
  description: string | null;
  status: string;
  _count?: { tasks: number };
}

export default function SettingsPage() {
  const router = useRouter();
  const {
    activeWorkspaceId,
    project,
    isAuthenticated,
    retryDatabaseConnection,
  } = useStartup();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [timezoneInput, setTimezoneInput] = useState("UTC");
  const [localeInput, setLocaleInput] = useState("en-US");

  const [wsName, setWsName] = useState("");
  const [wsTagline, setWsTagline] = useState("");
  const [wsGoal, setWsGoal] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");

  const [members, setMembers] = useState<MemberItem[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<"OWNER" | "EDITOR" | "VIEWER">("VIEWER");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"EDITOR" | "VIEWER">("EDITOR");

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const meRes = await fetch("/api/me", { cache: "no-store" });
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData.user) {
          setProfile(meData.user);
          setNameInput(meData.user.name || "");
          setTimezoneInput(meData.user.timezone || "UTC");
          setLocaleInput(meData.user.locale || "en-US");
        }
      }

      if (activeWorkspaceId) {
        const [memRes, projRes] = await Promise.all([
          fetch(`/api/workspaces/${activeWorkspaceId}/members`, { cache: "no-store" }),
          fetch(`/api/workspaces/${activeWorkspaceId}/projects`, { cache: "no-store" }),
        ]);
        if (memRes.ok) {
          const md = await memRes.json();
          setMembers(md.members || []);
          if (md.currentUserRole) setCurrentUserRole(md.currentUserRole);
        }
        if (projRes.ok) {
          const pd = await projRes.json();
          setProjects(pd.projects || []);
        }
      }
    } catch {
      setError("Failed to load workspace settings.");
    }
  }, [activeWorkspaceId, isAuthenticated]);

  useEffect(() => {
    setWsName(project.name || "");
    setWsTagline(project.tagline || "");
    setWsGoal(project.currentWeeklyGoal || "");
  }, [project.name, project.tagline, project.currentWeeklyGoal]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: nameInput.trim(),
        timezone: timezoneInput.trim(),
        locale: localeInput.trim(),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || "Unable to update profile.");
      return;
    }
    setProfile(d.user);
    setMessage("Profile saved.");
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: wsName.trim(),
        tagline: wsTagline.trim(),
        currentWeeklyGoal: wsGoal.trim(),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || "Unable to update workspace.");
      return;
    }
    await retryDatabaseConnection();
    setMessage("Workspace details updated.");
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspaceId || confirmDelete.trim() !== wsName.trim()) return;
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Unable to delete workspace.");
      return;
    }
    await retryDatabaseConnection();
    router.push("/dashboard");
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !inviteEmail.trim()) return;
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || "Unable to add team member.");
      return;
    }
    setInviteEmail("");
    setMessage("Team member added.");
    await load();
  };

  const handleRoleChange = async (memberId: string, role: "OWNER" | "EDITOR" | "VIEWER") => {
    if (!activeWorkspaceId) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, role }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Unable to change role.");
      return;
    }
    await load();
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    const res = await fetch(
      `/api/workspaces/${activeWorkspaceId}/members?memberId=${encodeURIComponent(memberId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Unable to remove member.");
      return;
    }
    await load();
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !newProjectName.trim()) return;
    setError(null);
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newProjectName.trim(),
        description: newProjectDesc.trim() || undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || "Unable to create project.");
      return;
    }
    setNewProjectName("");
    setNewProjectDesc("");
    setMessage("Project created.");
    await load();
  };

  const handleDeleteProject = async (id: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    const res = await fetch(
      `/api/workspaces/${activeWorkspaceId}/projects?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Unable to delete project.");
      return;
    }
    await load();
  };

  return (
    <WorkspacePlatformShell
      title="Profile, Team & Workspace Settings"
      subtitle="Manage your founder profile, team members & RBAC roles, workspace projects, and workspace metadata."
    >
      {activeWorkspaceId && (
        <LivePresenceBar
          workspaceId={activeWorkspaceId}
          userId={profile?.id || "founder"}
          userName={profile?.name || project.founder?.name || "Founder"}
          route="/settings"
        />
      )}

      {message && (
        <div className="p-3 rounded-[2px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[rgba(201,168,76,0.16)] pb-3">
            <User className="w-4 h-4 text-[#e8c97a]" />
            <h2 className="font-serif text-lg text-[#fbf7ef]">Founder Profile</h2>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label htmlFor="profile-email" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={profile?.email || ""}
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b]/60 border border-[rgba(201,168,76,0.14)] text-xs text-[#928a79]"
              />
            </div>
            <div>
              <label htmlFor="profile-name" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-timezone" className="block text-[11px] font-mono text-[#928a79] mb-1">
                  Timezone
                </label>
                <input
                  id="profile-timezone"
                  type="text"
                  value={timezoneInput}
                  onChange={(e) => setTimezoneInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
              </div>
              <div>
                <label htmlFor="profile-locale" className="block text-[11px] font-mono text-[#928a79] mb-1">
                  Locale
                </label>
                <input
                  id="profile-locale"
                  type="text"
                  value={localeInput}
                  onChange={(e) => setLocaleInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
              </div>
            </div>
            <Button type="submit" size="sm">
              <Save className="w-3.5 h-3.5 mr-1" />
              Save Profile
            </Button>
          </form>
        </GlassCard>

        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[rgba(201,168,76,0.16)] pb-3">
            <Building2 className="w-4 h-4 text-[#e8c97a]" />
            <h2 className="font-serif text-lg text-[#fbf7ef]">Startup Workspace</h2>
          </div>
          <form onSubmit={handleSaveWorkspace} className="space-y-3">
            <div>
              <label htmlFor="ws-name" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Workspace Name
              </label>
              <input
                id="ws-name"
                type="text"
                required
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
            <div>
              <label htmlFor="ws-tagline" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Tagline
              </label>
              <input
                id="ws-tagline"
                type="text"
                value={wsTagline}
                onChange={(e) => setWsTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
            <div>
              <label htmlFor="ws-goal" className="block text-[11px] font-mono text-[#928a79] mb-1">
                Weekly Goal
              </label>
              <input
                id="ws-goal"
                type="text"
                value={wsGoal}
                onChange={(e) => setWsGoal(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
            <Button type="submit" size="sm">
              <Save className="w-3.5 h-3.5 mr-1" />
              Save Workspace
            </Button>
          </form>

          {currentUserRole === "OWNER" && (
            <div className="pt-4 border-t border-rose-500/20 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-rose-300">
                Danger Zone — Delete Workspace
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Type workspace name to confirm delete"
                  value={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.value)}
                  placeholder={`Type "${wsName}" to confirm`}
                  className="flex-1 px-3 py-1.5 rounded-[2px] bg-[#0d0d0b] border border-rose-500/30 text-xs text-[#fbf7ef]"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!wsName || confirmDelete.trim() !== wsName.trim()}
                  onClick={() => void handleDeleteWorkspace()}
                  className="border-rose-500/40 text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Delete
                </Button>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[rgba(201,168,76,0.16)] pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#e8c97a]" />
              <h2 className="font-serif text-lg text-[#fbf7ef]">Team Members & Roles</h2>
            </div>
            <span className="text-[10px] font-mono text-[#e8c97a] px-2 py-0.5 rounded-[2px] bg-[#c9a84c]/15">
              Your role: {currentUserRole}
            </span>
          </div>

          {currentUserRole === "OWNER" && (
            <form onSubmit={handleAddMember} className="flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-[180px]">
                <label htmlFor="invite-email" className="block text-[10px] font-mono text-[#928a79] mb-1">
                  Registered User Email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@startup.com"
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                />
              </div>
              <div>
                <label htmlFor="invite-role" className="block text-[10px] font-mono text-[#928a79] mb-1">
                  Role
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as "EDITOR" | "VIEWER")}
                  className="px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
                >
                  <option value="EDITOR">EDITOR</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
              </div>
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add
              </Button>
            </form>
          )}

          <div className="space-y-2">
            {members.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#fbf7ef] truncate">
                    {m.user.name || m.user.email}
                  </div>
                  <div className="text-[11px] font-mono text-[#928a79] truncate">
                    {m.user.email}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {currentUserRole === "OWNER" ? (
                    <select
                      aria-label={`Role for ${m.user.email}`}
                      value={m.role}
                      onChange={(e) =>
                        void handleRoleChange(
                          m.id,
                          e.target.value as "OWNER" | "EDITOR" | "VIEWER"
                        )
                      }
                      className="px-2 py-1 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] text-[11px] font-mono text-[#e8c97a]"
                    >
                      <option value="OWNER">OWNER</option>
                      <option value="EDITOR">EDITOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  ) : (
                    <span className="text-[11px] font-mono text-[#e8c97a]">{m.role}</span>
                  )}
                  {(currentUserRole === "OWNER" || m.userId === profile?.id) && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(m.id)}
                      aria-label={`Remove ${m.user.email}`}
                      className="p-1 text-rose-300 hover:text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[rgba(201,168,76,0.16)] pb-3">
            <FolderKanban className="w-4 h-4 text-[#e8c97a]" />
            <h2 className="font-serif text-lg text-[#fbf7ef]">Projects</h2>
          </div>

          <form onSubmit={handleAddProject} className="space-y-2">
            <div>
              <label htmlFor="project-name" className="block text-[10px] font-mono text-[#928a79] mb-1">
                Project Name
              </label>
              <input
                id="project-name"
                type="text"
                required
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="e.g., V1 MVP Launch"
                className="w-full px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Project description"
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="Short scope description (optional)"
                className="flex-1 px-3 py-2 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-xs text-[#fbf7ef]"
              />
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Create
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {projects.length === 0 ? (
              <p className="text-xs text-[#928a79]">No projects created yet.</p>
            ) : (
              projects.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#fbf7ef] truncate">{p.name}</div>
                    <div className="text-[11px] text-[#928a79] truncate">
                      {p.description || "No description"} · {p._count?.tasks ?? 0} task(s)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteProject(p.id)}
                    aria-label={`Delete project ${p.name}`}
                    className="p-1 text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>
    </WorkspacePlatformShell>
  );
}
