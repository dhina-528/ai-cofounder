"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Ambient3DBackdrop, Reveal3D } from "@/components/ui/Spatial3D";
import {
  AlertCircle,
  ArrowRight,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
} from "lucide-react";

function getSafeCallbackUrl(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const justRegistered = searchParams.get("registered") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const authError = searchParams.get("error");
    if (authError === "CredentialsSignin") {
      return "Invalid email or password. Please try again.";
    }
    if (authError) {
      return "Authentication could not be completed. Please try again.";
    }
    return null;
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email: trimmedEmail,
        password,
        redirect: false,
      });

      if (!result || result.error || !result.ok) {
        setError("Invalid email or password. Please check your credentials.");
        setIsSubmitting(false);
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <GlassCard
      variant="elevated"
      hasReflection
      glow="subtle"
      className="w-full max-w-md p-6 sm:p-8"
    >
      <div className="mb-6 text-center space-y-2">
        <div className="flex justify-center mb-1">
          <BrandLogo size="lg" showWordmark={false} />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-cyan/10 border border-brand-cyan/25 text-xs font-semibold text-brand-cyan">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Founder Workspace Access</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Sign in to AI Co-Founder
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Sync your 90-day execution roadmap, agents, and startup workspaces across sessions.
        </p>
      </div>

      {justRegistered && !error && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300"
        >
          Account created successfully. Sign in below to open your workspace.
        </div>
      )}

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-300"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-xs font-medium text-slate-300"
          >
            Email address
          </label>
          <div className="relative">
            <Mail
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(error)}
              placeholder="founder@startup.com"
              className="w-full rounded-xl bg-navy-950/80 border border-slate-700/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-cyan/50 focus:border-brand-cyan transition-colors"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block text-xs font-medium text-slate-300"
          >
            Password
          </label>
          <div className="relative">
            <Lock
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
              placeholder="Enter your password"
              className="w-full rounded-xl bg-navy-950/80 border border-slate-700/70 pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-cyan/50 focus:border-brand-cyan transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 focus:outline-none focus:text-brand-cyan p-1"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          className="w-full mt-2"
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-800/80 space-y-3">
        <Link
          href="/dashboard"
          className={buttonVariants({
            variant: "secondary",
            size: "md",
            className: "w-full",
          })}
        >
          <Compass className="w-4 h-4 text-brand-cyan" aria-hidden="true" />
          <span>Continue in Live Demo</span>
        </Link>

        <p className="text-center text-xs text-slate-400">
          New to AI Co-Founder?{" "}
          <Link
            href="/register"
            className="text-brand-cyan hover:text-brand-cyanGlow font-medium underline-offset-4 hover:underline"
          >
            Create a free workspace
          </Link>
        </p>
      </div>
    </GlassCard>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-navy-950 flex flex-col relative">
      <Ambient3DBackdrop className="opacity-55" />
      <Navbar />

      <main className="relative flex-1 flex items-center justify-center px-4 py-12 sm:px-6 lg:px-8 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-hero-glow opacity-80"
        />
        <Reveal3D className="relative z-10 w-full flex justify-center">
          <Suspense
            fallback={
              <GlassCard variant="elevated" className="w-full max-w-md p-8 text-center text-sm text-slate-400">
                Loading sign-in form...
              </GlassCard>
            }
          >
            <LoginForm />
          </Suspense>
        </Reveal3D>
      </main>

      <Footer />
    </div>
  );
}
