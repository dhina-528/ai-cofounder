"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import {
  Menu,
  X,
  LayoutDashboard,
  CalendarRange,
  MessageSquareCode,
  Bot,
  FileText,
  BrainCircuit,
} from "lucide-react";

export interface NavbarProps {
  audienceMode?: "tech" | "smb";
  onAudienceChange?: (mode: "tech" | "smb") => void;
  showAudienceToggle?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  audienceMode,
  onAudienceChange,
  showAudienceToggle = false,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const isHome = pathname === "/";

  const homeAnchors = [
    { label: "Relationship", href: "#relationship" },
    { label: "Execution", href: "#execution" },
    { label: "Onboarding", href: "#onboarding" },
    { label: "Working Rooms", href: "#surfaces" },
    { label: "Pricing", href: "#pricing" },
  ];

  const workspaceLinks = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Roadmap", href: "/planner", icon: CalendarRange },
    { label: "Agents", href: "/agents", icon: Bot },
    { label: "Artifacts", href: "/artifacts", icon: FileText },
    { label: "Knowledge", href: "/knowledge", icon: BrainCircuit },
    { label: "Chat", href: "/chat", icon: MessageSquareCode },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/85 backdrop-blur-xl">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 h-[70px] flex items-center justify-between gap-4">
        {/* Editorial Brand Wordmark (protected from overlap) */}
        <Link href="/" className="inline-flex items-center gap-3 shrink-0 group">
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full border border-[#c9a84c]/50 bg-gradient-to-br from-[#e8c97a]/30 via-[#0d0d0b] to-[#c9a84c]/15 flex items-center justify-center"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#e8c97a] group-hover:scale-125 transition-transform" />
          </span>
          <span className="inline-flex items-baseline leading-none tracking-tight">
            <span className="text-[#fbf7ef] font-sans font-medium text-[18px]">co</span>
            <span className="text-[#c9a84c] font-serif italic font-normal text-[23px] -ml-[1px]">
              founder
            </span>
            <span className="text-[#fbf7ef]/50 font-sans font-normal text-[17px] -ml-[1px]">
              .ai
            </span>
          </span>
        </Link>

        {/* Center Navigation: Landing Anchors on Home, Workspace Routes Inside App */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 xl:gap-8"
        >
          {isHome
            ? homeAnchors.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#928a79] hover:text-[#e8c97a] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </a>
              ))
            : workspaceLinks.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`text-[11px] font-medium uppercase tracking-[0.12em] transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      isActive
                        ? "text-[#e8c97a]"
                        : "text-[#928a79] hover:text-[#f5f0e8]"
                    }`}
                  >
                    <item.icon className="w-3.5 h-3.5 opacity-80" />
                    {item.label}
                  </Link>
                );
              })}
        </nav>

        {/* Right Controls: Cleanly Docked Audience Toggle + CTAs */}
        <div className="hidden sm:flex items-center gap-3 shrink-0">
          {showAudienceToggle && audienceMode && onAudienceChange && (
            <div
              role="group"
              aria-label="Audience mode"
              className="hidden md:inline-flex items-center border border-[rgba(201,168,76,0.24)] bg-[#141410] p-0.5 rounded-[2px]"
            >
              <button
                type="button"
                aria-pressed={audienceMode === "tech"}
                onClick={() => onAudienceChange("tech")}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.1em] rounded-[1px] transition-colors ${
                  audienceMode === "tech"
                    ? "bg-[#c9a84c] text-[#17140c] font-bold"
                    : "text-[#928a79] hover:text-[#f5f0e8]"
                }`}
              >
                Tech
              </button>
              <button
                type="button"
                aria-pressed={audienceMode === "smb"}
                onClick={() => onAudienceChange("smb")}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.1em] rounded-[1px] transition-colors ${
                  audienceMode === "smb"
                    ? "bg-[#c9a84c] text-[#17140c] font-bold"
                    : "text-[#928a79] hover:text-[#f5f0e8]"
                }`}
              >
                SMB
              </button>
            </div>
          )}

          <Link href="/dashboard">
            <Button variant="ghost" size="sm">
              Workspace
            </Button>
          </Link>
          <Link href="/onboarding">
            <Button variant="primary" size="sm">
              Start Building
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-2 text-[#928a79] hover:text-[#fbf7ef] focus:outline-none"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-[rgba(201,168,76,0.2)] bg-[#0d0d0b]/98 backdrop-blur-2xl px-5 py-5 space-y-4">
          <div className="space-y-1">
            {(isHome ? homeAnchors : workspaceLinks).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between px-3 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#d4cfc4] hover:text-[#e8c97a] border-b border-[rgba(201,168,76,0.08)]"
              >
                <span>{item.label}</span>
                <span className="text-[#c9a84c]/60 font-mono">→</span>
              </Link>
            ))}
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="secondary" size="md" className="w-full">
                Open Workspace
              </Button>
            </Link>
            <Link href="/onboarding" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="primary" size="md" className="w-full">
                Start Building
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
