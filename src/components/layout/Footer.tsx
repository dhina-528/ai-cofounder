"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X, ShieldCheck } from "lucide-react";

const INDUSTRIES = [
  "Tech & Software",
  "E-Commerce & Retail",
  "Service Business",
  "Local & Brick-and-Mortar",
  "Social Impact & Nonprofits",
  "Content, Media & Creators",
  "Food & Hospitality",
  "Health, Wellness & Fitness",
  "Education & EdTech",
  "Finance & FinTech",
  "Real Estate",
  "Marketplaces & Platforms",
];

export const Footer: React.FC = () => {
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutTab, setAboutTab] = useState<"company" | "founder">("company");

  useEffect(() => {
    if (!aboutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAboutOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aboutOpen]);

  return (
    <>
      <footer className="border-t border-[rgba(201,168,76,0.16)] bg-[#0d0d0b]/90 text-[#928a79] py-14 px-5 sm:px-8 lg:px-12">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center gap-6">
          {/* Editorial Wordmark */}
          <Link href="/" className="inline-flex items-baseline leading-none">
            <span className="text-[#fbf7ef] font-sans font-medium text-[18px]">co</span>
            <span className="text-[#c9a84c] font-serif italic font-normal text-[23px] -ml-[1px]">
              founder
            </span>
            <span className="text-[#fbf7ef]/50 font-sans font-normal text-[17px] -ml-[1px]">
              .ai
            </span>
          </Link>

          <p className="text-xs sm:text-sm text-[#d4cfc4] font-light tracking-wide">
            Your dream cofounder. Zero equity. Zero drama. All execution.
          </p>

          {/* Certified Partner Pill */}
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-[2px] border border-[rgba(201,168,76,0.28)] bg-[#141410] text-[11px] font-mono uppercase tracking-[0.12em] text-[#d4cfc4]">
            <ShieldCheck className="w-4 h-4 text-[#c9a84c]" />
            <span>SaaP Certified · Software As A Partner</span>
          </div>

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="border border-[rgba(201,168,76,0.22)] hover:border-[#c9a84c] rounded-[2px] bg-transparent text-[#d4cfc4] hover:text-[#fbf7ef] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors"
          >
            About CoFounder.AI
          </button>

          {/* Industries */}
          <div className="max-w-3xl space-y-3 pt-2">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#c9a84c]">
              Built For Every Industry
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#928a79]">
              {INDUSTRIES.map((ind) => (
                <Link
                  key={ind}
                  href="/onboarding"
                  className="hover:text-[#e8c97a] transition-colors"
                >
                  {ind}
                </Link>
              ))}
            </div>
          </div>

          {/* Workspace & Legal Links */}
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-4 border-t border-[rgba(201,168,76,0.12)] w-full text-xs"
          >
            <Link href="/dashboard" className="hover:text-[#e8c97a] transition-colors">
              Mission Control
            </Link>
            <Link href="/planner" className="hover:text-[#e8c97a] transition-colors">
              90-Day Roadmap
            </Link>
            <Link href="/agents" className="hover:text-[#e8c97a] transition-colors">
              AI Specialist Squad
            </Link>
            <Link href="/artifacts" className="hover:text-[#e8c97a] transition-colors">
              Deliverables
            </Link>
            <Link href="/chat" className="hover:text-[#e8c97a] transition-colors">
              Advisory Room
            </Link>
            <Link
              href="/api/health"
              target="_blank"
              className="hover:text-[#e8c97a] transition-colors font-mono text-[11px]"
            >
              System Health
            </Link>
          </nav>

          <p className="text-[11px] text-[#928a79]/70 font-light">
            © {new Date().getFullYear()} CoFounder.AI · Editorial Obsidian Edition
          </p>
        </div>
      </footer>

      {/* Accessible About Modal (role="dialog" + aria-modal + Escape) */}
      {aboutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090907]/85 backdrop-blur-md p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAboutOpen(false);
          }}
        >
          <div className="relative w-full max-w-2xl bg-[#141410] border border-[rgba(201,168,76,0.34)] rounded-[2px] shadow-[0_34px_120px_rgba(0,0,0,0.65)] p-6 sm:p-8 text-[#f5f0e8] max-h-[85vh] overflow-y-auto">
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#e8c97a]/50 to-transparent" />

            <div className="flex items-center justify-between pb-4 border-b border-[rgba(201,168,76,0.16)]">
              <div className="flex items-center gap-2" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={aboutTab === "company"}
                  onClick={() => setAboutTab("company")}
                  className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] rounded-[2px] border transition-colors ${
                    aboutTab === "company"
                      ? "bg-[#c9a84c] text-[#17140c] border-[#c9a84c] font-bold"
                      : "text-[#928a79] border-[rgba(201,168,76,0.16)] hover:text-[#f5f0e8]"
                  }`}
                >
                  The Philosophy
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={aboutTab === "founder"}
                  onClick={() => setAboutTab("founder")}
                  className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] rounded-[2px] border transition-colors ${
                    aboutTab === "founder"
                      ? "bg-[#c9a84c] text-[#17140c] border-[#c9a84c] font-bold"
                      : "text-[#928a79] border-[rgba(201,168,76,0.16)] hover:text-[#f5f0e8]"
                  }`}
                >
                  The Operating System
                </button>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={() => setAboutOpen(false)}
                className="p-1.5 text-[#928a79] hover:text-[#fbf7ef] border border-transparent hover:border-[rgba(201,168,76,0.28)] rounded-[2px]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {aboutTab === "company" ? (
              <div className="pt-6 space-y-4">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                  Software As A Partner
                </p>
                <h3
                  id="about-modal-title"
                  className="font-serif text-3xl text-[#fbf7ef] font-medium leading-tight"
                >
                  Agency is a right, <em className="text-[#c9a84c]">not a privilege.</em>
                </h3>
                <p className="text-sm text-[#d4cfc4] font-light leading-relaxed">
                  Building a company shouldn’t require the right zip code, investor network, or
                  technical cofounder. CoFounder.AI pairs human judgment with an executive AI
                  partner and a coordinated team of AI specialists so every founder can move from
                  raw thesis to shipped traction.
                </p>
              </div>
            ) : (
              <div className="pt-6 space-y-4">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#c9a84c]">
                  Three-Layer Architecture
                </p>
                <h3
                  id="about-modal-title"
                  className="font-serif text-3xl text-[#fbf7ef] font-medium leading-tight"
                >
                  One founder. One cofounder. <em className="text-[#c9a84c]">One AI team.</em>
                </h3>
                <p className="text-sm text-[#d4cfc4] font-light leading-relaxed">
                  You set direction and approve milestones. Your AI cofounder maintains context across
                  Founder Focus, Mission Control, Design Studio, Dev Shop, and Artifacts — briefing
                  specialists and returning finished deliverables without drama or equity dilution.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
