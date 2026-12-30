"use client";

import React, { ReactNode } from "react";
import Link from "next/link";
import { Database, Lock, LogIn, RefreshCw } from "lucide-react";
import { useStartup } from "@/context/StartupContext";
import { buttonVariants } from "@/components/ui/Button";
import { SkeletonGrid } from "@/components/ui/Skeleton";

interface WorkspacePlatformShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  demoAccessibleSlot?: ReactNode;
  children: ReactNode;
}

export const WorkspacePlatformShell: React.FC<WorkspacePlatformShellProps> = ({
  title,
  subtitle,
  actions,
  demoAccessibleSlot,
  children,
}) => {
  const {
    isAuthenticated,
    activeWorkspaceId,
    isHydrated,
    dbOfflineFallback = false,
    retryDatabaseConnection,
  } = useStartup();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[rgba(201,168,76,0.16)]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef] tracking-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-[#928a79] mt-1 leading-relaxed">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>

      {demoAccessibleSlot}

      {!isHydrated ? (
        <SkeletonGrid count={3} label={`Loading ${title}...`} />
      ) : isAuthenticated && dbOfflineFallback && !activeWorkspaceId ? (
        <div
          role="status"
          className="rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.28)] p-8 text-center max-w-lg mx-auto my-8 space-y-4"
        >
          <div className="w-12 h-12 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.35)] flex items-center justify-center mx-auto">
            <Database className="w-6 h-6 text-[#e8c97a]" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-xl text-[#fbf7ef]">
            Database Offline — Demo Mode Active
          </h2>
          <p className="text-sm text-[#928a79] leading-relaxed">
            PostgreSQL is currently unavailable, so {title} telemetry cannot sync from the server. Core planning in Dashboard, Roadmap, Agents, Knowledge, and Chat continues automatically in browser Demo fallback mode.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1 flex-wrap">
            {retryDatabaseConnection && (
              <button
                type="button"
                onClick={() => void retryDatabaseConnection()}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry Connection</span>
              </button>
            )}
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      ) : !isAuthenticated || !activeWorkspaceId ? (
        <div className="rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.28)] p-8 text-center max-w-lg mx-auto my-8 space-y-4">
          <div className="w-12 h-12 rounded-[2px] bg-[#c9a84c]/15 border border-[rgba(201,168,76,0.35)] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#e8c97a]" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-xl text-[#fbf7ef]">
            Sign in to access {title}
          </h2>
          <p className="text-sm text-[#928a79] leading-relaxed">
            PostgreSQL-backed business operations, AI specialist logs, approvals, and financial telemetry are strictly scoped per authenticated workspace.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              href="/login"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign In</span>
            </Link>
            <Link
              href="/register"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Create Account
            </Link>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
};
