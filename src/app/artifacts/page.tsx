"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Play, FileText, Trash2, Download, CheckCircle2, AlertCircle } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface SkillDef {
  key: string;
  displayName: string;
  category: string;
  agentKey: string;
  description: string;
  inputFields: Array<{ name: string; label: string; placeholder: string; required?: boolean }>;
}

interface ArtifactItem {
  id: string;
  title: string;
  type: string;
  category: string;
  content: string;
  summary?: string | null;
  agentKey: string;
  createdAt: string;
}

export default function ArtifactsAndSkillsPage() {
  const { activeWorkspaceId } = useAuth();
  const [skills, setSkills] = useState<SkillDef[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<SkillDef | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactItem | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const [sRes, aRes] = await Promise.all([
      fetch(`/api/workspaces/${activeWorkspaceId}/skills`, { cache: "no-store" }),
      fetch(`/api/workspaces/${activeWorkspaceId}/artifacts`, { cache: "no-store" }),
    ]);
    if (sRes.ok) {
      const sd = await sRes.json();
      setSkills(sd.skills || []);
      if (!selectedSkill && sd.skills?.length > 0) {
        setSelectedSkill(sd.skills[0]);
      }
    }
    if (aRes.ok) {
      const ad = await aRes.json();
      setArtifacts(ad.artifacts || []);
      if (!selectedArtifact && ad.artifacts?.length > 0) {
        setSelectedArtifact(ad.artifacts[0]);
      }
    }
  }, [activeWorkspaceId, selectedSkill, selectedArtifact]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedSkill) return;
    setError(null);
    setSuccess(null);
    setRunning(true);
    try {
      const res = await fetch(
        `/api/workspaces/${activeWorkspaceId}/skills/${selectedSkill.key}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ inputs }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Skill execution failed.");
      } else {
        setSuccess(`Generated deliverable "${data.artifact?.title}"`);
        setInputs({});
        await load();
        if (data.artifact) setSelectedArtifact(data.artifact);
      }
    } catch {
      setError("Network error running skill.");
    } finally {
      setRunning(false);
    }
  };

  const downloadMarkdown = (art: ArtifactItem) => {
    const blob = new Blob([`# ${art.title}\n\n${art.content}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteArtifact = async (id: string) => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/artifacts?id=${id}`, {
      method: "DELETE",
    });
    setSelectedArtifact(null);
    await load();
  };

  return (
    <WorkspaceShell
      title="Skills Library & Deliverables Hub"
      subtitle="Execute structured AI skills that produce persistent, exportable startup deliverables."
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Skill Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-4 space-y-2 max-h-96 overflow-y-auto">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2">
            Executable Skills ({skills.length})
          </div>
          {skills.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                setSelectedSkill(s);
                setInputs({});
              }}
              className={`w-full text-left p-3 rounded-xl text-xs transition ${
                selectedSkill?.key === s.key
                  ? "bg-brand-cyan/15 border border-brand-cyan/40 text-white"
                  : "hover:bg-navy-800 text-slate-300"
              }`}
            >
              <div className="font-semibold">{s.displayName}</div>
              <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                {s.category} • {s.agentKey}
              </div>
            </button>
          ))}
        </div>

        <form
          onSubmit={handleRunSkill}
          className="lg:col-span-2 rounded-2xl bg-navy-900/80 border border-slate-800 p-6 space-y-4"
        >
          {selectedSkill ? (
            <>
              <div>
                <div className="text-[11px] font-semibold uppercase text-brand-cyan">
                  {selectedSkill.category} • Owned by {selectedSkill.agentKey}
                </div>
                <h2 className="text-lg font-bold text-white">{selectedSkill.displayName}</h2>
                <p className="text-xs text-slate-400 mt-1">{selectedSkill.description}</p>
              </div>
              {selectedSkill.inputFields.map((f) => (
                <div key={f.name}>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {f.label} {f.required && <span className="text-brand-cyan">*</span>}
                  </label>
                  <input
                    type="text"
                    required={f.required}
                    value={inputs[f.name] || ""}
                    onChange={(e) => setInputs((p) => ({ ...p, [f.name]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full px-3.5 py-2 rounded-xl bg-navy-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              ))}
              <button
                type="submit"
                disabled={running}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? "Generating Deliverable..." : "Run Skill"}
              </button>
            </>
          ) : (
            <p className="text-sm text-slate-400">Select a skill to execute.</p>
          )}
        </form>
      </div>

      {/* Persistent Artifacts Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-navy-900/80 border border-slate-800 p-4 space-y-2 max-h-[500px] overflow-y-auto">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2">
            Saved Deliverables ({artifacts.length})
          </div>
          {artifacts.length === 0 ? (
            <p className="text-xs text-slate-500 px-2">No deliverables yet.</p>
          ) : (
            artifacts.map((a) => (
              <button
                key={a.id}
                onClick={() => setSelectedArtifact(a)}
                className={`w-full text-left p-3 rounded-xl text-xs transition ${
                  selectedArtifact?.id === a.id
                    ? "bg-brand-violet/15 border border-brand-violet/40 text-white"
                    : "hover:bg-navy-800 text-slate-300"
                }`}
              >
                <div className="font-semibold truncate">{a.title}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {a.agentKey} • {a.category}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl bg-navy-900/80 border border-slate-800 p-6">
          {selectedArtifact ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">{selectedArtifact.title}</h3>
                  <p className="text-xs text-slate-400">
                    Generated by {selectedArtifact.agentKey} •{" "}
                    {new Date(selectedArtifact.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => downloadMarkdown(selectedArtifact)}
                    className="px-3 py-1.5 rounded-lg bg-navy-800 border border-slate-700 text-xs text-white flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export MD
                  </button>
                  <button
                    onClick={() => deleteArtifact(selectedArtifact.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <pre className="whitespace-pre-wrap text-xs text-slate-200 font-sans leading-relaxed max-h-[420px] overflow-y-auto">
                {selectedArtifact.content}
              </pre>
            </div>
          ) : (
            <div className="text-center py-12 text-sm text-slate-400">
              <FileText className="w-8 h-8 mx-auto mb-2 text-slate-600" />
              Select a deliverable to inspect or export.
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
