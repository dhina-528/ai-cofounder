"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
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
  Search,
  DollarSign,
  Users,
  Rocket,
  Boxes,
  Scale,
  ShieldCheck,
  Clock,
  Plug,
  Lightbulb,
  BarChart3,
  Database,
  RefreshCw,
  Settings,
} from "lucide-react";
import { useStartup } from "@/context/StartupContext";
import { CommandPalette } from "./CommandPalette";

export const DashboardSidebar: React.FC = () => {
  const pathname = usePathname();
  const {
    project,
    milestones,
    tasks,
    resetToDemo,
    artifacts,
    isAuthenticated,
    dbOfflineFallback = false,
    retryDatabaseConnection,
    workspaces,
    activeWorkspaceId,
    switchWorkspace,
    hasLegacyLocalData,
    isImportingLocalData,
    importLegacyLocalData,
    dismissLegacyLocalData,
  } = useStartup();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);
  const isChatRoute = pathname?.startsWith("/chat");

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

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
    milestones.find((m) => m.status === "in_progress") ||
    milestones[0] || {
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
      badge: "Active",
    },
    {
      label: "Startup Setup",
      href: "/onboarding",
      icon: SlidersHorizontal,
      badge: null,
    },
  ];

  const opsLinks = [
    { label: "Intelligence", href: "/intelligence", icon: Lightbulb },
    { label: "Product Studio", href: "/product", icon: Boxes },
    { label: "Finance & Runway", href: "/finance", icon: DollarSign },
    { label: "CRM & Feedback", href: "/crm", icon: Users },
    { label: "Growth & Fundraise", href: "/growth", icon: Rocket },
    { label: "Decisions Log", href: "/decisions", icon: Scale },
    { label: "HITL Approvals", href: "/approvals", icon: ShieldCheck },
    { label: "Automations", href: "/automations", icon: Clock },
    { label: "Integrations", href: "/integrations", icon: Plug },
    { label: "Reports & Cost", href: "/reports", icon: BarChart3 },
    { label: "Settings & Team", href: "/settings", icon: Settings },
  ];

  const renderSidebarBody = (onNavigate?: () => void) => (
    <>
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] border border-[rgba(201,168,76,0.22)] text-xs text-[#928a79] hover:text-[#fbf7ef] transition-colors"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#c9a84c]" aria-hidden="true" />
            <span>Quick Jump...</span>
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.2)] text-[#e8c97a]">
            ⌘K
          </kbd>
        </button>

        {/* Auth / Workspace Switcher Card */}
        {!isAuthenticated ? (
          <div className="p-3 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.28)] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#e8c97a]">
              Demo Mode
            </span>
            <Link
              href="/login"
              onClick={onNavigate}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c9a84c] hover:text-[#e8c97a] transition-colors"
            >
              <LogIn className="w-3 h-3" aria-hidden="true" />
              <span>Sign in to save</span>
            </Link>
          </div>
        ) : dbOfflineFallback ? (
          <div
            role="status"
            className="p-3 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.32)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#e8c97a]">
                <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Offline Demo Fallback</span>
              </span>
            </div>
            <p className="text-[11px] text-[#928a79] leading-snug">
              PostgreSQL is offline. Changes are saved locally in this browser.
            </p>
            {retryDatabaseConnection && (
              <button
                type="button"
                onClick={() => void retryDatabaseConnection()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-[11px] font-semibold bg-[#c9a84c] hover:bg-[#e8c97a] text-[#17140c] transition-colors"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Retry DB Sync</span>
              </button>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.2)] space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="workspace-switcher"
                className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#928a79] flex items-center gap-1.5"
              >
                <Layers className="w-3 h-3 text-[#c9a84c]" aria-hidden="true" />
                <span>Workspace</span>
              </label>
              <Link
                href="/onboarding"
                onClick={onNavigate}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c9a84c] hover:text-[#e8c97a] transition-colors"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>New Startup</span>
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
              className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.24)] text-xs text-[#f5f0e8] focus:outline-none focus:border-[#e8c97a]"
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
          <div className="p-3 rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.32)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e8c97a]">
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Import browser data</span>
            </div>
            <p className="text-[11px] text-[#d4cfc4] leading-snug">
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
                className="flex-1 px-2.5 py-1.5 rounded-[2px] text-[11px] font-semibold bg-[#c9a84c] hover:bg-[#e8c97a] text-[#17140c] transition-colors disabled:opacity-50"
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
                className="px-2.5 py-1.5 rounded-[2px] text-[11px] font-medium text-[#d4cfc4] hover:text-[#fbf7ef] bg-[#141410] border border-[rgba(201,168,76,0.2)] transition-colors disabled:opacity-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Startup Card Mini */}
        <div className="p-3.5 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.22)] shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
              Active Venture
            </span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-[2px] bg-[#c9a84c]/15 text-[#e8c97a] border border-[rgba(201,168,76,0.3)] uppercase">
              {project.stage}
            </span>
          </div>
          <h3 className="font-serif text-lg font-medium text-[#fbf7ef] truncate" title={project.name}>
            {project.name}
          </h3>
          <p className="text-[11px] text-[#928a79] line-clamp-1 mt-0.5" title={project.tagline}>
            {project.tagline}
          </p>

          <div className="mt-3 pt-3 border-t border-[rgba(201,168,76,0.14)] flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-[#928a79]">
              <Target className="w-3.5 h-3.5 text-[#c9a84c]" aria-hidden="true" />
              <span>Readiness</span>
            </div>
            <span className="font-mono font-semibold text-[#e8c97a]">
              {project.readinessScore}/100
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#928a79] px-3">
            Working Rooms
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
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-[2px] text-xs font-medium transition-all duration-200 smooth-spring motion-reduce:transition-none ${
                    isActive
                      ? "bg-gradient-to-r from-[#c9a84c]/18 via-[#c9a84c]/6 to-transparent text-[#fbf7ef] border-l-2 border-[#c9a84c] font-semibold"
                      : "text-[#928a79] hover:text-[#f5f0e8] hover:bg-[#141410] border-l-2 border-transparent hover:border-[rgba(201,168,76,0.32)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      aria-hidden="true"
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 smooth-spring group-hover:translate-x-0.5 motion-reduce:transition-none ${
                        isActive ? "text-[#e8c97a]" : "text-[#928a79] group-hover:text-[#c9a84c]"
                      }`}
                    />
                    <span className="whitespace-nowrap">{link.label}</span>
                  </div>
                  {link.badge && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] whitespace-nowrap shrink-0 ${
                        isActive
                          ? "bg-[#c9a84c]/20 text-[#e8c97a]"
                          : "bg-[#1a1a15] text-[#928a79]"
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

        {/* Business Operations Navigation */}
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#928a79] px-3">
            Business Operations
          </span>
          <nav aria-label="Business operations navigation" className="mt-2 space-y-0.5">
            {opsLinks.map((link) => {
              const isActive = pathname === link.href;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                  className={`group flex items-center gap-3 px-3 py-2 rounded-[2px] text-xs font-medium transition-all duration-200 smooth-spring motion-reduce:transition-none ${
                    isActive
                      ? "bg-gradient-to-r from-[#c9a84c]/18 via-[#c9a84c]/6 to-transparent text-[#fbf7ef] border-l-2 border-[#c9a84c] font-semibold"
                      : "text-[#928a79] hover:text-[#f5f0e8] hover:bg-[#141410] border-l-2 border-transparent hover:border-[rgba(201,168,76,0.32)]"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 transition-transform duration-200 smooth-spring group-hover:translate-x-0.5 motion-reduce:transition-none ${
                      isActive ? "text-[#e8c97a]" : "text-[#928a79] group-hover:text-[#c9a84c]"
                    }`}
                  />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Milestone Snapshot Widget */}
        <div className="p-3.5 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-[#c9a84c] mb-2">
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sprint Velocity</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#d4cfc4]">
              <span>Month {activeMilestone.month} Milestone</span>
              <span className="font-mono font-semibold text-[#e8c97a]">
                {activeMilestone.progressPercent}%
              </span>
            </div>
            <div className="w-full bg-[#1a1a15] rounded-[1px] h-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-[#7a6330] via-[#c9a84c] to-[#e8c97a] h-1.5 transition-all duration-500"
                style={{ width: `${activeMilestone.progressPercent}%` }}
              />
            </div>
            <p className="text-[10px] font-mono text-[#928a79] mt-1">
              {completedTasks} of {tasks.length} tasks completed
            </p>
          </div>
        </div>

        {/* Reset to Demo Data inline confirmation (Demo mode only) */}
        {!isAuthenticated &&
          (confirmReset ? (
            <div className="p-3 rounded-[2px] bg-rose-950/30 border border-rose-500/30 space-y-2">
              <p className="text-[11px] text-[#f5f0e8] leading-snug">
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
                  className="flex-1 px-2.5 py-1.5 rounded-[2px] text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition-colors"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded-[2px] text-[11px] font-medium text-[#d4cfc4] hover:text-[#fbf7ef] bg-[#141410] border border-[rgba(201,168,76,0.2)] transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[2px] text-[11px] font-mono uppercase tracking-[0.08em] text-[#928a79] hover:text-[#f5f0e8] bg-[#141410] hover:bg-[#1a1a15] border border-[rgba(201,168,76,0.16)] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#c9a84c]" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
          ))}
      </div>

      {/* Founder Mini Badge */}
      <div className="pt-4 mt-4 border-t border-[rgba(201,168,76,0.16)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full border border-[#c9a84c]/60 bg-[#141410] flex items-center justify-center text-xs font-serif font-semibold text-[#e8c97a]">
            {(project.founder.name || "FD").slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-[#f5f0e8] truncate max-w-[120px]">
              {project.founder.name}
            </span>
            <span className="text-[10px] text-[#928a79] truncate max-w-[120px]">
              {project.founder.role}
            </span>
          </div>
        </div>
        <Link
          href="/chat"
          aria-label="Ask AI Co-Founder"
          title="Ask AI Co-Founder"
          onClick={onNavigate}
          className="p-1.5 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] text-[#e8c97a] border border-[rgba(201,168,76,0.28)] transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile/Tablet Floating Sidebar Trigger */}
      {!isChatRoute && (
        <button
          ref={triggerButtonRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open workspace sidebar"
          aria-expanded={mobileOpen}
          aria-controls="mobile-workspace-sidebar"
          className="lg:hidden fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 px-3 py-2 rounded-[2px] bg-[#0d0d0b] hover:bg-[#1a1a15] text-[#fbf7ef] border border-[rgba(201,168,76,0.48)] shadow-[0_10px_28px_rgba(0,0,0,0.65)] text-[11px] font-mono uppercase tracking-[0.08em] transition-colors"
        >
          <PanelLeftOpen className="w-3.5 h-3.5 text-[#c9a84c]" aria-hidden="true" />
          <span>Workspace</span>
        </button>
      )}

      {/* Mobile/Tablet Slide-Over Drawer (portaled to body to prevent clipping/transparency bleed) */}
      {mobileOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="lg:hidden fixed inset-0 z-[70] flex">
            <div
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-[60] bg-black/80 animate-fade-in motion-reduce:animate-none"
            />
            <aside
              ref={drawerRef}
              id="mobile-workspace-sidebar"
              role="dialog"
              aria-modal="true"
              aria-label="Workspace sidebar"
              className="relative z-[70] w-72 max-w-[85vw] h-full bg-[#0d0d0b] opacity-100 border-r border-[rgba(201,168,76,0.28)] p-4 flex flex-col justify-between overflow-y-auto shadow-[0_28px_80px_rgba(0,0,0,0.85)] animate-drawer-in motion-reduce:animate-none"
              style={{ backgroundColor: "#0d0d0b" }}
            >
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[rgba(201,168,76,0.16)]">
                <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#c9a84c]">
                  Workspace Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close workspace sidebar"
                  className="p-1.5 rounded-[2px] text-[#928a79] hover:text-[#fbf7ef] hover:bg-[#141410] transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {renderSidebarBody(() => setMobileOpen(false))}
            </aside>
          </div>,
          document.body
        )}

      {/* Desktop Sticky Sidebar */}
      <aside className="relative z-10 w-64 lg:w-72 border-r border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/95 backdrop-blur-xl flex-col justify-between h-[calc(100vh-70px)] sticky top-[70px] shrink-0 hidden lg:flex p-3.5 overflow-y-auto">
        {renderSidebarBody()}
      </aside>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </>
  );
};
