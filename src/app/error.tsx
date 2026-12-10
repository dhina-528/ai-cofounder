"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button, buttonVariants } from "@/components/ui/Button";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-navy-950 flex items-center justify-center px-4 py-16">
      <GlassCard
        variant="accent-border"
        hasReflection
        className="max-w-lg w-full p-8 text-center space-y-6"
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-rose-400 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/20">
            Workspace Recovery
          </span>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Something went wrong
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            An unexpected error interrupted this view. You can retry rendering the page or return to the home screen.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Button
            variant="primary"
            size="md"
            onClick={() => reset()}
            leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Try Again
          </Button>
          <Link
            href="/"
            className={buttonVariants({
              variant: "secondary",
              size: "md",
              className: "w-full sm:w-auto",
            })}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
