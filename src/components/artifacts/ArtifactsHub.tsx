"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import { Artifact, ArtifactCategory } from "@/types/artifact";
import { downloadBlobFile, sanitizeFilename } from "@/lib/download";
import {
  FileText,
  Search,
  Download,
  Copy,
  Check,
  Sparkles,
  Tag,
  X,
  ArrowRight,
  Pin,
  Trash2,
  CheckCircle2,
} from "lucide-react";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#fbf7ef]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#141410] border border-[rgba(201,168,76,0.22)] font-mono text-[11px] text-[#e8c97a]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderSafeMarkdown(content: string): React.ReactNode {
  const lines = content.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trimStart().startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push(
        <pre
          key={`code-${i}`}
          className="p-3 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)] overflow-x-auto font-mono text-[11px] text-[#f5f0e8] my-2"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (line.startsWith("### ")) {
      nodes.push(
        <h3 key={`h3-${i}`} className="text-sm font-bold text-[#fbf7ef] mt-3 mb-1">
          {renderInlineMarkdown(line.slice(4))}
        </h3>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("## ")) {
      nodes.push(
        <h2 key={`h2-${i}`} className="text-base font-bold text-[#fbf7ef] mt-4 mb-1.5">
          {renderInlineMarkdown(line.slice(3))}
        </h2>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("# ")) {
      nodes.push(
        <h1 key={`h1-${i}`} className="text-lg font-extrabold text-[#fbf7ef] mt-4 mb-2">
          {renderInlineMarkdown(line.slice(2))}
        </h1>
      );
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1 my-2 text-[#f5f0e8]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1 my-2 text-[#f5f0e8]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} className="leading-relaxed text-[#f5f0e8] my-1.5">
        {renderInlineMarkdown(line)}
      </p>
    );
    i += 1;
  }

  return nodes;
}

export const ArtifactsHub: React.FC = () => {
  const { artifacts, project, deleteArtifact } = useStartup();
  const [selectedCategory, setSelectedCategory] = useState<ArtifactCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeArtifact, setActiveArtifact] = useState<Artifact | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!activeArtifact) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const dialog = dialogRef.current;
    const focusSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(focusSelector))
      : [];
    (focusables[0] ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveArtifact(null);
        return;
      }
      if (e.key === "Tab" && dialog) {
        const currentFocusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(focusSelector)
        );
        if (currentFocusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = currentFocusables[0];
        const last = currentFocusables[currentFocusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !dialog.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const prev = previousFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [activeArtifact]);

  const categories = [
    { id: "all", label: "All Artifacts" },
    { id: "discovery", label: "Customer Discovery" },
    { id: "architecture", label: "Product & MVP PRDs" },
    { id: "growth", label: "Growth & Outbound" },
    { id: "strategy", label: "Strategy & Triage" },
    { id: "legal_ops", label: "Legal & Ops" },
  ];

  const filteredArtifacts = artifacts.filter((art) => {
    const matchCategory = selectedCategory === "all" || art.category === selectedCategory;
    const matchSearch =
      art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchCategory && matchSearch;
  });

  const handleCopy = async (content: string, id: string) => {
    try {
      setCopyError(null);
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable in this browser context.");
      }
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : "Failed to copy to clipboard.");
    }
  };

  const handleDelete = (artifactId: string) => {
    const target = artifacts.find((a) => a.id === artifactId);
    deleteArtifact(artifactId);
    if (activeArtifact?.id === artifactId) {
      setActiveArtifact(null);
    }
    setDeleteNotice(`Deleted "${target?.title ?? "artifact"}".`);
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = setTimeout(() => setDeleteNotice(null), 2500);
  };

  const handleDownload = (artifact: Artifact) => {
    const stem = sanitizeFilename(artifact.title, "artifact");
    downloadBlobFile(artifact.content, `${stem}.md`, "text/markdown;charset=utf-8");
  };

  return (
    <div className="space-y-8 max-w-full">
      {/* Header Banner */}
      <GlassCard
        hasReflection
        className="p-6 bg-gradient-to-r from-[#141410] via-[#1a1a15] to-[#0d0d0b] border-[rgba(201,168,76,0.22)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.3)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Autonomous Content & Deliverables Repository</span>
              </span>
              <span className="text-xs text-[#928a79]">Layer 2 Output Vault</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#fbf7ef] tracking-tight">
              Generated Deliverables & Artifacts
            </h1>
            <p className="text-xs sm:text-sm text-[#d4cfc4] max-w-2xl leading-relaxed">
              Full-length operational documents autonomously synthesized by your co-founders for{" "}
              <strong className="text-[#e8c97a]">{project.name}</strong>: Mom Test interview protocols, PRDs, cold outreach sequences, and thought leadership articles.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-3 rounded-[2px] bg-[#0d0d0b]/85 border border-[rgba(201,168,76,0.16)] text-right">
              <span className="text-[10px] uppercase font-semibold text-[#928a79] block">
                Total Documents
              </span>
              <span className="text-xl font-bold text-[#fbf7ef]">
                {artifacts.length} Synthesized
              </span>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 border-t border-[rgba(201,168,76,0.16)]">
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-pressed={selectedCategory === c.id}
                onClick={() => setSelectedCategory(c.id as ArtifactCategory | "all")}
                className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-all ${
                  selectedCategory === c.id
                    ? "bg-[#c9a84c]/20 text-[#e8c97a] border border-[rgba(201,168,76,0.4)] shadow-sm"
                    : "bg-[#141410] text-[#928a79] hover:text-[#fbf7ef] border border-[rgba(201,168,76,0.16)]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-[#928a79] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search artifacts"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artifacts, tags, or hooks..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] text-[#fbf7ef] placeholder-[#928a79]/70 focus:outline-none focus:border-[#e8c97a]"
            />
          </div>
        </div>
      </GlassCard>

      {copyError && (
        <div role="alert" className="p-3 rounded-[2px] bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
          {copyError}
        </div>
      )}

      {deleteNotice && (
        <div
          role="status"
          className="p-3 rounded-[2px] bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{deleteNotice}</span>
        </div>
      )}

      {/* Artifacts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredArtifacts.map((artifact) => {
          return (
            <GlassCard
              key={artifact.id}
              variant="elevated"
              className="p-6 flex flex-col justify-between hover:border-[rgba(201,168,76,0.24)] transition-all bg-[#141410]/85 border-[rgba(201,168,76,0.16)]"
            >
              <div className="space-y-4">
                {/* Author & Category Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] flex items-center justify-center text-lg">
                      {artifact.authorAvatar}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#fbf7ef]">
                          {artifact.authorAgentName}
                        </span>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#c9a84c]/15 text-[#c9a84c] border border-[rgba(201,168,76,0.3)]">
                          {artifact.category}
                        </span>
                      </div>
                      <span className="text-[10px] text-[#928a79]">{artifact.createdAt}</span>
                    </div>
                  </div>

                  {artifact.isPinned && (
                    <span className="p-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20" title="Pinned Core Document">
                      <Pin className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                {/* Title & Subtitle */}
                <div>
                  <h3>
                    <button
                      type="button"
                      onClick={() => setActiveArtifact(artifact)}
                      className="text-left text-base font-bold text-[#fbf7ef] hover:text-[#e8c97a] transition-colors cursor-pointer"
                    >
                      {artifact.title}
                    </button>
                  </h3>
                  {artifact.subtitle && (
                    <p className="text-xs text-[#928a79] mt-0.5">{artifact.subtitle}</p>
                  )}
                </div>

                {/* Summary */}
                <p className="text-xs text-[#d4cfc4] leading-relaxed bg-[#0d0d0b]/70 p-3 rounded-[2px] border border-[rgba(201,168,76,0.14)]">
                  {artifact.summary}
                </p>

                {/* Tags */}
                <div className="flex flex-wrap gap-1.5">
                  {artifact.tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-[2px] bg-[#0d0d0b] text-[#928a79] border border-[rgba(201,168,76,0.16)]"
                    >
                      #{tag}
                    </span>
                  ))}
                  {artifact.wordCount && (
                    <span className="text-[10px] font-mono text-[#928a79] px-2 py-0.5">
                      ~{artifact.wordCount} words
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-4 border-t border-[rgba(201,168,76,0.16)] flex items-center justify-between gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setActiveArtifact(artifact)}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  className="text-xs"
                >
                  Read Document
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(artifact.content, artifact.id)}
                    leftIcon={
                      copiedId === artifact.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                    className="text-xs"
                  >
                    {copiedId === artifact.id ? "Copied" : "Copy"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownload(artifact)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    className="text-xs"
                  >
                    .md
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDelete(artifact.id)}
                    aria-label={`Delete artifact: ${artifact.title}`}
                    className="p-1.5 rounded-[2px] text-[#928a79]/85 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </GlassCard>
          );
        })}
      </div>

      {filteredArtifacts.length === 0 && (
        <div className="text-center py-12 bg-[#141410]/50 rounded-[2px] border border-[rgba(201,168,76,0.16)] space-y-3">
          <FileText className="w-10 h-10 text-[#928a79]/85 mx-auto" />
          <p className="text-sm text-[#d4cfc4] font-semibold">No matching deliverables found</p>
          <p className="text-xs text-[#928a79]/85">
            Run standing routines in the Agents hub to automatically synthesize new artifacts.
          </p>
        </div>
      )}

      {/* Reader Modal */}
      {activeArtifact && typeof document !== "undefined" && createPortal(
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="artifact-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveArtifact(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0d0d0b]/85 backdrop-blur-md animate-fade-in motion-reduce:animate-none"
        >
          <GlassCard
            variant="elevated"
            className="max-w-3xl w-full p-6 sm:p-8 bg-[#141410] border-[rgba(201,168,76,0.4)] shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-6 animate-modal-pop motion-reduce:animate-none"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[rgba(201,168,76,0.16)] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.3)] flex items-center justify-center text-xl">
                  {activeArtifact.authorAvatar}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#e8c97a] uppercase tracking-wider">
                      {activeArtifact.authorAgentName}
                    </span>
                    <span className="text-[10px] text-[#928a79]">
                      • {activeArtifact.createdAt}
                    </span>
                  </div>
                  <h2 id="artifact-modal-title" className="text-lg sm:text-xl font-bold text-[#fbf7ef]">
                    {activeArtifact.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveArtifact(null)}
                aria-label="Close document modal"
                className="p-1.5 rounded-[2px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#1a1a15]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Markdown Content Display */}
            <div className="p-4 sm:p-6 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.16)] overflow-x-auto text-[#f5f0e8] text-xs sm:text-sm font-sans">
              {renderSafeMarkdown(activeArtifact.content)}
            </div>

            {/* Modal Footer Controls */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[rgba(201,168,76,0.16)]">
              <div className="flex items-center gap-2 text-xs text-[#928a79]">
                <Tag className="w-3.5 h-3.5 text-[#e8c97a]" />
                <span>{activeArtifact.tags.join(" • ")}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleCopy(activeArtifact.content, activeArtifact.id)}
                  leftIcon={
                    copiedId === activeArtifact.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {copiedId === activeArtifact.id ? "Copied" : "Copy Markdown"}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleDownload(activeArtifact)}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Download .md
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => handleDelete(activeArtifact.id)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Delete
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveArtifact(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          </GlassCard>
        </div>,
        document.body
      )}
    </div>
  );
};
