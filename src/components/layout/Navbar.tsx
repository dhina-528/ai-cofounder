"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import {
  Menu,
  X,
  Sparkles,
  LayoutDashboard,
  CalendarRange,
  MessageSquareCode,
  ArrowRight,
  Bot,
  FileText,
  Lightbulb,
  Search,
  DollarSign,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CommandPalette } from "./CommandPalette";

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();
  const { user, activeWorkspace } = useAuth();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navLinks = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Intelligence", href: "/intelligence", icon: Lightbulb },
    { label: "Agents", href: "/agents", icon: Bot },
    { label: "Roadmap", href: "/planner", icon: CalendarRange },
    { label: "Finance", href: "/finance", icon: DollarSign },
    { label: "Approvals", href: "/approvals", icon: ShieldCheck },
    { label: "Chat", href: "/chat", icon: MessageSquareCode },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-navy-950/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <div className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-gradient-to-br from-brand-violet to-brand-cyan p-[1px] shadow-sm shadow-brand-violet/20 group-hover:shadow-brand-cyan/40 transition-all">
              <div className="w-full h-full bg-navy-950 rounded-[11px] flex items-center justify-center p-1.5">
                <Image
                  src="/images/logo.svg"
                  alt="AI Co-Founder Logo"
                  width={28}
                  height={28}
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-white flex items-center gap-1.5">
                AI Co-Founder
                <span className="px-1.5 py-0.5 text-[10px] uppercase font-semibold bg-brand-cyan/15 text-brand-cyan rounded-md border border-brand-cyan/30">
                  STARTUP OS
                </span>
              </span>
              <span className="text-[11px] text-slate-400 font-medium hidden sm:block">
                {activeWorkspace ? activeWorkspace.name : "Idea to Execution & Growth"}
              </span>
            </div>
          </Link>

          {/* Desktop Nav Items */}
          <nav className="hidden xl:flex items-center gap-1 bg-navy-900/70 p-1 rounded-full border border-slate-800/80">
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-xs font-medium px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? "bg-slate-800 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/40"
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5 opacity-75" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Quick Jump & Auth CTAs */}
          <div className="hidden sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-navy-900/80 border border-slate-800 text-xs text-slate-400 hover:text-white hover:border-slate-700 flex items-center gap-2 transition"
              title="Quick Jump (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-brand-cyan" />
              <span className="hidden md:inline">Jump</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-navy-950 border border-slate-800 text-slate-400">
                Ctrl+K
              </kbd>
            </button>

            {user ? (
              <Link href="/dashboard">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Sparkles className="w-3.5 h-3.5 text-cyan-200" />}
                >
                  Command Center
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link href="/register">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Sparkles className="w-3.5 h-3.5 text-cyan-200" />}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Launch Startup
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-2 text-slate-400 hover:text-white focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-b border-slate-800 bg-navy-950/95 backdrop-blur-2xl px-4 py-4 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
                { label: "AI Chat", href: "/chat", icon: MessageSquareCode },
                { label: "Intelligence", href: "/intelligence", icon: Lightbulb },
                { label: "Agents", href: "/agents", icon: Bot },
                { label: "Roadmap", href: "/planner", icon: CalendarRange },
                { label: "Skills & Docs", href: "/artifacts", icon: FileText },
                { label: "Finance", href: "/finance", icon: DollarSign },
                { label: "Approvals", href: "/approvals", icon: ShieldCheck },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800/60 hover:text-white"
                >
                  <item.icon className="w-4 h-4 text-brand-cyan shrink-0" />
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-800/80 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPaletteOpen(true);
                }}
                className="flex-1 py-2 rounded-xl bg-navy-900 border border-slate-800 text-xs text-slate-300 flex items-center justify-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5 text-brand-cyan" />
                All Modules
              </button>
              <Link
                href={user ? "/dashboard" : "/register"}
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1"
              >
                <Button variant="primary" size="sm" className="w-full">
                  {user ? "Dashboard" : "Get Started"}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
};
