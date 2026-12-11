"use client";

import React from "react";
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
} from "lucide-react";
import { useStartup } from "@/context/StartupContext";

export const DashboardSidebar: React.FC = () => {
  const pathname = usePathname();
  const { project, milestones, tasks, resetToDemo, artifacts } = useStartup();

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

  return (
    <aside className="w-64 border-r border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/90 backdrop-blur-xl flex flex-col justify-between h-[calc(100vh-70px)] sticky top-[70px] shrink-0 hidden lg:flex p-4">
      <div className="space-y-6">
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
              <Target className="w-3.5 h-3.5 text-[#c9a84c]" />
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
          <nav className="mt-2 space-y-1">
            {links.map((link) => {
              const isActive = pathname === link.href;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-[2px] text-xs font-medium transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-[#c9a84c]/18 via-[#c9a84c]/6 to-transparent text-[#fbf7ef] border-l-2 border-[#c9a84c] font-semibold"
                      : "text-[#928a79] hover:text-[#f5f0e8] hover:bg-[#141410]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 ${
                        isActive ? "text-[#e8c97a]" : "text-[#928a79]"
                      }`}
                    />
                    <span>{link.label}</span>
                  </div>
                  {link.badge && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] ${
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

        {/* Milestone Snapshot Widget */}
        <div className="p-3.5 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-[#c9a84c] mb-2">
            <TrendingUp className="w-3.5 h-3.5" />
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

        {/* Reset to Demo Data button */}
        <button
          onClick={() => {
            if (confirm("Reset to demo data? This will restore the default Synthetix AI project.")) {
              resetToDemo();
            }
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[2px] text-[11px] font-mono uppercase tracking-[0.08em] text-[#928a79] hover:text-[#f5f0e8] bg-[#141410] hover:bg-[#1a1a15] border border-[rgba(201,168,76,0.16)] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#c9a84c]" />
          <span>Reset Demo Data</span>
        </button>
      </div>

      {/* Founder Mini Badge */}
      <div className="pt-4 border-t border-[rgba(201,168,76,0.16)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full border border-[#c9a84c]/60 bg-[#141410] flex items-center justify-center text-xs font-serif font-semibold text-[#e8c97a]">
            {project.founder.name.slice(0, 2).toUpperCase()}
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
          title="Ask AI Co-Founder"
          className="p-1.5 rounded-[2px] bg-[#141410] hover:bg-[#1a1a15] text-[#e8c97a] border border-[rgba(201,168,76,0.28)] transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </Link>
      </div>
    </aside>
  );
};
