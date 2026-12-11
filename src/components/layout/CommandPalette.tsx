"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  LayoutDashboard,
  MessageSquareCode,
  Lightbulb,
  Bot,
  CalendarRange,
  Boxes,
  FileText,
  DollarSign,
  Users,
  Rocket,
  BrainCircuit,
  Scale,
  ShieldCheck,
  Clock,
  BarChart3,
  Plug,
  SlidersHorizontal,
  X,
} from "lucide-react";

const COMMAND_ITEMS = [
  { label: "Command Center Overview", href: "/dashboard", group: "Core", icon: LayoutDashboard },
  { label: "AI Co-Founder Chat", href: "/chat", group: "Core", icon: MessageSquareCode },
  { label: "Conversational Onboarding", href: "/onboarding", group: "Core", icon: SlidersHorizontal },
  { label: "Startup Intelligence Center", href: "/intelligence", group: "Strategy", icon: Lightbulb },
  { label: "AI Agent Team (6 Agents)", href: "/agents", group: "Strategy", icon: Bot },
  { label: "90-Day Roadmap & Tasks", href: "/planner", group: "Execution", icon: CalendarRange },
  { label: "Product Studio (RICE/ICE)", href: "/product", group: "Execution", icon: Boxes },
  { label: "Skills Library & Deliverables", href: "/artifacts", group: "Execution", icon: FileText },
  { label: "Finance & Runway", href: "/finance", group: "Operations", icon: DollarSign },
  { label: "CRM & Customer Feedback", href: "/crm", group: "Operations", icon: Users },
  { label: "Growth, Launch & Fundraising", href: "/growth", group: "Operations", icon: Rocket },
  { label: "Knowledge & Long-Term Memory", href: "/knowledge", group: "Operations", icon: BrainCircuit },
  { label: "Decision Intelligence Feed", href: "/decisions", group: "Governance", icon: Scale },
  { label: "Human-in-the-Loop Approvals", href: "/approvals", group: "Governance", icon: ShieldCheck },
  { label: "Proactive Automations & Cron", href: "/automations", group: "System", icon: Clock },
  { label: "Reports & AI Cost Usage", href: "/reports", group: "System", icon: BarChart3 },
  { label: "External Integrations", href: "/integrations", group: "System", icon: Plug },
];

export const CommandPalette: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const router = useRouter();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  if (!open) return null;

  const filtered = COMMAND_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.group.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl glass-panel-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800/80">
          <Search className="w-4 h-4 text-brand-cyan shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any workspace module..."
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">No matching modules.</div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.href}
                  onClick={() => {
                    router.push(item.href);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs text-slate-200 hover:bg-brand-cyan/15 hover:text-white transition"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-brand-cyan" />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span className="text-[10px] uppercase text-slate-500">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
