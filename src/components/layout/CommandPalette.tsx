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
  { label: "Startup Setup & Onboarding", href: "/onboarding", group: "Core", icon: SlidersHorizontal },
  { label: "Startup Intelligence Center", href: "/intelligence", group: "Strategy", icon: Lightbulb },
  { label: "6-Agent Team & Studio", href: "/agents", group: "Strategy", icon: Bot },
  { label: "90-Day Roadmap & Tasks", href: "/planner", group: "Execution", icon: CalendarRange },
  { label: "Product Studio (RICE/ICE)", href: "/product", group: "Execution", icon: Boxes },
  { label: "Deliverables & Skills Hub", href: "/artifacts", group: "Execution", icon: FileText },
  { label: "Finance & Runway Intelligence", href: "/finance", group: "Operations", icon: DollarSign },
  { label: "CRM & Customer Feedback", href: "/crm", group: "Operations", icon: Users },
  { label: "Growth, Launch & Fundraising", href: "/growth", group: "Operations", icon: Rocket },
  { label: "Knowledge & AI-Clone Memory", href: "/knowledge", group: "Operations", icon: BrainCircuit },
  { label: "Decision Intelligence Log", href: "/decisions", group: "Governance", icon: Scale },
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
    if (!open) {
      setQuery("");
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = COMMAND_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.group.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[100] bg-[#090907]/80 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.34)] shadow-[0_28px_80px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[rgba(201,168,76,0.18)]">
          <Search className="w-4 h-4 text-[#e8c97a] shrink-0" aria-hidden="true" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any module (finance, crm, agents, approvals)..."
            aria-label="Filter modules"
            className="flex-1 bg-transparent text-sm text-[#fbf7ef] placeholder-[#928a79] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="text-[#928a79] hover:text-[#fbf7ef] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#928a79]">
              No matching workspace modules.
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    router.push(item.href);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-[2px] text-left text-xs text-[#d4cfc4] hover:bg-[#c9a84c]/15 hover:text-[#fbf7ef] transition"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#c9a84c]" aria-hidden="true" />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#928a79]">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
