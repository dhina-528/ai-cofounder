"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { buttonVariants } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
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
  BrainCircuit,
  LogOut,
  User,
} from "lucide-react";

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { isAuthenticated, user } = useStartup();
  const headerRef = useRef<HTMLElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        toggleButtonRef.current?.focus();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Roadmap", href: "/planner", icon: CalendarRange },
    { label: "Agents", href: "/agents", icon: Bot },
    { label: "Artifacts", href: "/artifacts", icon: FileText },
    { label: "Knowledge", href: "/knowledge", icon: BrainCircuit },
    { label: "Chat", href: "/chat", icon: MessageSquareCode },
  ];

  return (
    <header ref={headerRef} className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-navy-950/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-3 group">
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
                PROTOTYPE
              </span>
            </span>
            <span className="text-[11px] text-slate-400 font-medium hidden sm:block">
              Idea to Execution
            </span>
          </div>
        </Link>

        {/* Desktop Nav Items */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1 bg-navy-900/60 p-1 rounded-full border border-slate-800/80">
          {navLinks.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`text-xs font-medium px-3.5 py-1.5 rounded-full transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/40"
                }`}
              >
                <item.icon className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Action CTAs */}
        <div className="hidden sm:flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-navy-900/80 border border-slate-800 text-xs text-slate-200 max-w-[200px]">
                <User className="w-3.5 h-3.5 text-brand-cyan shrink-0" aria-hidden="true" />
                <span className="truncate" title={user?.email || user?.name || "Founder"}>
                  {user?.name || user?.email || "Founder"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void signOut({ callbackUrl: "/" })}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/dashboard"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Live Demo
              </Link>
              <Link
                href="/login"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-200" aria-hidden="true" />
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          ref={toggleButtonRef}
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 text-slate-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-brand-cyan/50 rounded-lg"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="md:hidden border-b border-slate-800 bg-navy-950/95 backdrop-blur-2xl px-4 py-4 space-y-3"
        >
          <div className="space-y-1">
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-slate-800 text-white"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <item.icon className="w-4 h-4 text-brand-cyan" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/80 border border-slate-800 text-xs text-slate-200">
                  <User className="w-4 h-4 text-brand-cyan shrink-0" aria-hidden="true" />
                  <span className="truncate">{user?.name || user?.email || "Founder"}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOut({ callbackUrl: "/" });
                  }}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "md",
                    className: "w-full",
                  })}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "md",
                    className: "w-full",
                  })}
                >
                  Live Demo
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonVariants({
                    variant: "outline",
                    size: "md",
                    className: "w-full",
                  })}
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonVariants({
                    variant: "primary",
                    size: "md",
                    className: "w-full",
                  })}
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
};
