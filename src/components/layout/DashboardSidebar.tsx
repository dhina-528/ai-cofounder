"use client";

import React, { useState, useEffect } from "react";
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
} from "lucide-react";
import { useStartup } from "@/context/StartupContext";

export const DashboardSidebar: React.FC = () => {
  const pathname = usePathname();
  const { project, milestones, tasks, resetToDemo, artifacts } = useStartup();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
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
      <div className="space-y-6">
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

        {/* Reset to Demo Data inline confirmation */}
        {confirmReset ? (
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
        )}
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
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open workspace sidebar"
        aria-expanded={mobileOpen}
        aria-controls="mobile-workspace-sidebar"
        className="lg:hidden fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-navy-900/95 hover:bg-navy-800 text-slate-100 border border-brand-cyan/40 shadow-glass-glow backdrop-blur-xl text-xs font-semibold transition-all"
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
