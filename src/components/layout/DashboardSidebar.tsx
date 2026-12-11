"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarRange,
  MessageSquareCode,
  Sparkles,
  TrendingUp,
  Target,
  SlidersHorizontal,
  RotateCcw,
  Bot,
  FileText,
  BrainCircuit,
  PanelLeftOpen,
  X,
  Plus,
  Upload,
  LogIn,
  Layers,
} from "lucide-react";
import { useStartup } from "@/context/StartupContext";

export const DashboardSidebar: React.FC = () => {
  const pathname = usePathname();
  const {
    project,
    milestones,
    tasks,
    resetToDemo,
    artifacts,
    isAuthenticated,
    workspaces,
    activeWorkspaceId,
    switchWorkspace,
    hasLegacyLocalData,
    isImportingLocalData,
    importLegacyLocalData,
    dismissLegacyLocalData,
  } = useStartup();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);

  const isChatRoute = pathname?.startsWith("/chat");

  useEffect(() => {
    if (!mobileOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        triggerButtonRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;

    const getFocusableElements = (): HTMLElement[] => {
      if (!drawerRef.current) return [];
      return Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };

    // Move initial focus into the drawer when opened
    const focusableOnOpen = getFocusableElements();
    if (focusableOnOpen.length > 0) {
      focusableOnOpen[0].focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        return;
      }

      if (e.key === "Tab") {
        const focusable = getFocusableElements();
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !drawerRef.current?.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !drawerRef.current?.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const activeMilestone =
    milestones.find((m) => m.status === "in_progress") || milestones[0] || {
      month: 1,
      progressPercent: project.progressPercent,
    };

  const completedTasks = tasks.filter((t) => t.status === "completed").length;

  const links = [
    {
      label: "Overview",
      href: "/dashboard",
      icon: LayoutDashboard,
      badge: "Live",
    },
    {
      label: "Execution Roadmap",
      href: "/planner",
      icon: CalendarRange,
      badge: "90-Day",
    },
    {
      label: "Autonomous Agents",
      href: "/agents",
      icon: Bot,
      badge: "Standing",
    },
    {
      label: "Deliverables Hub",
      href: "/artifacts",
      icon: FileText,
      badge: `${artifacts.length}`,
    },
    {
      label: "AI-Clone & Org",
      href: "/knowledge",
      icon: BrainCircuit,
      badge: "4-Layer",
    },
    {
      label: "AI Co-Founder Chat",
      href: "/chat",
      icon: MessageSquareCode,
      badge: "AI Active",
    },
    {
      label: "Startup Setup",
      href: "/onboarding",
      icon: SlidersHorizontal,
      badge: null,
    },
  ];

  const renderSidebarBody = (onNavigate?: () => void) => (
    <>
      <div className="space-y-5">
        {/* Auth / Workspace Switcher Card */}
        {!isAuthenticated ? (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-amber-200">
              Live Demo Mode
            </span>
            <Link
              href="/login"
              onClick={onNavigate}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-cyan hover:text-cyan-300 transition-colors"
            >
              <LogIn className="w-3 h-3" aria-hidden="true" />
              <span>Sign in to save</span>
            </Link>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-navy-900/80 border border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="workspace-switcher"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5"
              >
                <Layers className="w-3 h-3 text-brand-cyan" aria-hidden="true" />
                <span>Workspace</span>
              </label>
              <Link
                href="/onboarding"
                onClick={onNavigate}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-cyan hover:text-cyan-300 transition-colors"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>+ New Startup</span>
              </Link>
            </div>
            <select
              id="workspace-switcher"
              value={activeWorkspaceId || ""}
              onChange={(e) => {
                if (e.target.value) {
                  void switchWorkspace(e.target.value);
                  onNavigate?.();
                }
              }}
              aria-label="Switch startup workspace"
              className="w-full px-2.5 py-1.5 rounded-lg bg-navy-950 border border-slate-700/80 text-xs text-slate-100 focus:outline-none focus:border-brand-cyan"
            >
              {workspaces.length === 0 ? (
                <option value="">{project.name}</option>
              ) : (
                workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.stage})
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {/* Legacy Browser Data Import Card */}
        {isAuthenticated && hasLegacyLocalData && (
          <div className="p-3 rounded-xl bg-brand-cyan/10 border border-brand-cyan/30 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-cyan">
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Import browser data</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Saved demo workspace found in this browser. Import it to your account?
            </p>
            {importError && (
              <p className="text-[11px] text-rose-300">{importError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isImportingLocalData}
                onClick={() => {
                  setImportError(null);
                  void importLegacyLocalData().catch((err) => {
                    setImportError(
                      err instanceof Error ? err.message : "Import failed"
                    );
                  });
                }}
                className="flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-brand-cyan/20 hover:bg-brand-cyan/30 text-brand-cyan border border-brand-cyan/40 transition-colors disabled:opacity-50"
              >
                {isImportingLocalData ? "Importing..." : "Import"}
              </button>
              <button
                type="button"
                disabled={isImportingLocalData}
                onClick={() => {
                  setImportError(null);
                  dismissLegacyLocalData();
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-navy-900/70 border border-slate-700/60 transition-colors disabled:opacity-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Startup Card Mini */}
        <div className="p-3.5 rounded-xl bg-navy-900/80 border border-slate-800/80 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              Active Project
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-violet/20 text-brand-violet border border-brand-violet/30 uppercase">
              {project.stage}
            </span>
          </div>
          <h3 className="text-sm font-bold text-white truncate" title={project.name}>
            {project.name}
          </h3>
          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={project.tagline}>
            {project.tagline}
          </p>

          <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Target className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Readiness</span>
            </div>
            <span className="font-semibold text-white">
              {project.readinessScore}/100
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3">
            Core Workspace
          </span>
          <nav aria-label="Workspace sidebar navigation" className="mt-2 space-y-1">
            {links.map((link) => {
              const isActive = pathname === link.href;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-brand-violet/20 via-brand-cyan/15 to-transparent text-white border-l-2 border-brand-cyan font-semibold shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-navy-900/60"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      aria-hidden="true"
                      className={`w-4 h-4 ${
                        isActive ? "text-cyan-400" : "text-slate-400 group-hover:text-slate-200"
                      }`}
                    />
                    <span>{link.label}</span>
                  </div>
                  {link.badge && (
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                        isActive
                          ? "bg-brand-cyan/20 text-brand-cyan"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {link.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Milestone Snapshot Widget */}
        <div className="p-3.5 rounded-xl bg-gradient-to-b from-navy-900/90 to-navy-950 border border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs text-brand-violet font-semibold mb-2">
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sprint Velocity</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Month {activeMilestone.month} Milestone</span>
              <span className="font-semibold text-brand-cyan">{activeMilestone.progressPercent}%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-brand-violet to-brand-cyan h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${activeMilestone.progressPercent}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {completedTasks} of {tasks.length} tasks completed
            </p>
          </div>
        </div>

        {/* Reset to Demo Data inline confirmation (Demo mode only) */}
        {!isAuthenticated &&
          (confirmReset ? (
            <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 space-y-2">
              <p className="text-[11px] text-slate-200 leading-snug">
                Restore the default Synthetix AI demo project?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetToDemo();
                    setConfirmReset(false);
                    onNavigate?.();
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition-colors"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-navy-900/70 border border-slate-700/60 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-slate-200 bg-navy-900/40 hover:bg-navy-900 border border-slate-800/60 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Reset to Demo Data</span>
            </button>
          ))}
      </div>

      {/* Founder Mini Badge */}
      <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-violet to-brand-cyan p-[1px]">
            <div className="w-full h-full bg-navy-900 rounded-full flex items-center justify-center text-xs font-bold text-white">
              {(project.founder.name || "FD").slice(0, 2).toUpperCase()}
            </div>
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-slate-200 truncate max-w-[120px]">
              {project.founder.name}
            </span>
            <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
              {project.founder.role}
            </span>
          </div>
        </div>
        <Link
          href="/chat"
          aria-label="Ask AI Co-Founder"
          title="Ask AI Co-Founder"
          onClick={onNavigate}
          className="p-1.5 rounded-lg bg-navy-900 hover:bg-slate-800 text-brand-cyan border border-slate-700/60 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile/Tablet Floating Sidebar Trigger */}
      <button
        ref={triggerButtonRef}
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open workspace sidebar"
        aria-expanded={mobileOpen}
        aria-controls="mobile-workspace-sidebar"
        className={`lg:hidden fixed ${
          isChatRoute ? "top-20 right-4" : "bottom-5 right-4"
        } z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-navy-900/95 hover:bg-navy-800 text-slate-100 border border-brand-cyan/40 shadow-glass-glow backdrop-blur-xl text-xs font-semibold transition-all`}
      >
        <PanelLeftOpen className="w-4 h-4 text-brand-cyan" aria-hidden="true" />
        <span>Workspace</span>
      </button>

      {/* Mobile/Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />
          <aside
            ref={drawerRef}
            id="mobile-workspace-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace sidebar"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-navy-950 border-r border-slate-800 p-4 flex flex-col justify-between overflow-y-auto shadow-glass"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Workspace Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close workspace sidebar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarBody(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Sticky Sidebar */}
      <aside className="w-64 border-r border-slate-800/80 bg-navy-950/70 backdrop-blur-xl flex-col justify-between h-[calc(100vh-4rem)] sticky top-16 shrink-0 hidden lg:flex p-4 overflow-y-auto">
        {renderSidebarBody()}
      </aside>
    </>
  );
};
