"use client";

import React, { ReactNode } from "react";
import Link from "next/link";
import { Lock, LogIn } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { useAuth } from "@/context/AuthContext";

interface WorkspaceShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  title,
  subtitle,
  actions,
  children,
}) => {
  const { user, activeWorkspaceId, isLoading } = useAuth();

  return (
    <div className="min-h-screen bg-navy-950 bg-grid-pattern flex flex-col relative">
      <div className="fixed top-0 left-1/3 w-96 h-96 bg-brand-cyan/5 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-brand-violet/5 rounded-full blur-3xl pointer-events-none" />
      <Navbar />
      <div className="flex-1 flex relative z-10">
        <DashboardSidebar />
        <main className="flex-1 p-4 md:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
            </div>
            {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
          </div>

          {isLoading ? (
            <div className="rounded-2xl bg-navy-900/60 border border-slate-800 p-8 text-center text-sm text-slate-400 animate-pulse">
              Loading workspace...
            </div>
          ) : !user || !activeWorkspaceId ? (
            <div className="rounded-2xl bg-navy-900/70 border border-slate-800 p-8 text-center max-w-lg mx-auto my-12">
              <div className="w-12 h-12 rounded-2xl bg-brand-cyan/15 border border-brand-cyan/30 flex items-center justify-center mx-auto mb-4">
                <Lock className="w-6 h-6 text-brand-cyan" />
              </div>
              <h2 className="text-lg font-semibold text-white mb-2">
                Sign in to access your Startup Workspace
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                All startup data, AI agents, roadmaps, financials, and approvals are strictly isolated per authenticated workspace.
              </p>
              <div className="flex items-center justify-center gap-3">
                <Link
                  href="/login"
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-violet text-white text-sm font-semibold flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="px-4 py-2.5 rounded-xl bg-navy-800 border border-slate-700 text-slate-200 text-sm font-semibold hover:bg-navy-700"
                >
                  Create Account
                </Link>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
};
