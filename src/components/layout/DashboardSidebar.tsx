"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarRange,
  MessageSquareCode,
  SlidersHorizontal,
  Bot,
  FileText,
  BrainCircuit,
  Lightbulb,
  Boxes,
  DollarSign,
  Users,
  Rocket,
  Scale,
  ShieldCheck,
  Clock,
  BarChart3,
  Plug,
} from "lucide-react";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";

const navGroups = [
  {
    title: "Command Center",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "AI Co-Founder", href: "/chat", icon: MessageSquareCode },
      { label: "Startup Setup", href: "/onboarding", icon: SlidersHorizontal },
    ],
  },
  {
    title: "Strategy & Execution",
    items: [
      { label: "Startup Intelligence", href: "/intelligence", icon: Lightbulb },
      { label: "AI Agent Team", href: "/agents", icon: Bot },
      { label: "Roadmap & Tasks", href: "/planner", icon: CalendarRange },
      { label: "Product Studio", href: "/product", icon: Boxes },
      { label: "Deliverables & Skills", href: "/artifacts", icon: FileText },
    ],
  },
  {
    title: "Business Operations",
    items: [
      { label: "Finance & Runway", href: "/finance", icon: DollarSign },
      { label: "CRM & Feedback", href: "/crm", icon: Users },
      { label: "Growth & Launch", href: "/growth", icon: Rocket },
      { label: "Knowledge & Memory", href: "/knowledge", icon: BrainCircuit },
    ],
  },
  {
    title: "Governance & System",
    items: [
      { label: "Decision Feed", href: "/decisions", icon: Scale },
      { label: "Approval Queue", href: "/approvals", icon: ShieldCheck },
      { label: "Automations", href: "/automations", icon: Clock },
      { label: "Reports & Usage", href: "/reports", icon: BarChart3 },
      { label: "Integrations", href: "/integrations", icon: Plug },
    ],
  },
];

export const DashboardSidebar: React.FC = () => {
  const pathname = usePathname();

  return (
    <aside className="w-64 border-r border-slate-800/80 bg-navy-950/80 backdrop-blur-xl flex flex-col h-[calc(100vh-4rem)] sticky top-16 shrink-0 hidden lg:flex p-4 overflow-y-auto">
      <div className="space-y-5">
        <WorkspaceSwitcher />

        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-3">
              {group.title}
            </span>
            <nav className="space-y-0.5">
              {group.items.map((link) => {
                const isActive = pathname === link.href;
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? "bg-gradient-to-r from-brand-violet/20 via-brand-cyan/15 to-transparent text-white border-l-2 border-brand-cyan font-semibold shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-navy-900/60"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-cyan-400" : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    </aside>
  );
};
