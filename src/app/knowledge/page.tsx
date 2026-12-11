"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Search, BrainCircuit, FileText } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/context/AuthContext";

interface DocItem {
  id: string;
  title: string;
  docType: string;
  content: string;
  updatedAt: string;
}

interface MemoryItem {
  id: string;
  category: string;
  content: string;
  confidence: string;
  sourceType: string;
}

export default function KnowledgePage() {
  const { activeWorkspaceId } = useAuth();
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [memContent, setMemContent] = useState("");

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/knowledge${qs}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setDocuments(data.documents || []);
      setMemories(data.memories || []);
    }
  }, [activeWorkspaceId, query]);

  useEffect(() => {
    load();
  }, [load]);

  const addDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !docTitle.trim() || !docContent.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/knowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "document", title: docTitle, content: docContent }),
    });
    setDocTitle("");
    setDocContent("");
    await load();
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !memContent.trim()) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/knowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "memory", content: memContent, confidence: "CONFIRMED" }),
    });
    setMemContent("");
    await load();
  };

  const removeItem = async (id: string, kind: "document" | "memory") => {
    if (!activeWorkspaceId) return;
    await fetch(`/api/workspaces/${activeWorkspaceId}/knowledge?id=${id}&kind=${kind}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <WorkspaceShell
      title="Knowledge Center & Long-Term Memory"
      subtitle="Workspace-scoped documents and confirmed startup memories retrieved by your AI Co-Founder."
    >
      <div className="mb-6 flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents & memory..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-navy-900 border border-slate-800 text-xs text-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Knowledge Documents */}
        <div className="space-y-4">
          <form
            onSubmit={addDoc}
            className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2.5"
          >
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title..."
              className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Paste notes, specs, or research..."
              className="w-full px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-brand-cyan text-navy-950 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Document
            </button>
          </form>

          <div className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <FileText className="w-4 h-4 text-brand-cyan" />
              Documents ({documents.length})
            </div>
            {documents.map((d) => (
              <div key={d.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 flex justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">{d.title}</div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{d.content}</p>
                </div>
                <button
                  onClick={() => removeItem(d.id, "document")}
                  className="text-slate-500 hover:text-red-400 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Workspace Memory */}
        <div className="space-y-4">
          <form
            onSubmit={addMemory}
            className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 flex gap-2"
          >
            <input
              type="text"
              required
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Add confirmed startup fact to AI memory..."
              className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-slate-800 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-brand-violet text-white text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Fact
            </button>
          </form>

          <div className="p-4 rounded-2xl bg-navy-900/80 border border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <BrainCircuit className="w-4 h-4 text-brand-violet" />
              Workspace Memory ({memories.length})
            </div>
            {memories.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-navy-950 border border-slate-800 flex justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-brand-cyan">
                    {m.category} • {m.confidence}
                  </span>
                  <p className="text-xs text-slate-200 mt-0.5">{m.content}</p>
                </div>
                <button
                  onClick={() => removeItem(m.id, "memory")}
                  className="text-slate-500 hover:text-red-400 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
