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
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/dashboard";
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return "/dashboard";
  }
  try {
    const parsed = new URL(raw, "https://local.invalid");
    if (parsed.origin !== "https://local.invalid") {
      return "/dashboard";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/dashboard";
  }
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
    const authCode = searchParams.get("code");
    if (authCode === "database_unavailable") {
      return "PostgreSQL database is currently offline, so account sign-in is unavailable. You can continue in Live Demo Mode below.";
    }
    if (authCode === "too_many_attempts") {
      return "Too many sign-in attempts. Please wait a minute and try again.";
    }
    if (authError === "CredentialsSignin") {
      return "Invalid email or password. Please try again.";
    }
    if (authError === "Configuration") {
      return "Authentication service could not connect to the database. You can continue in Live Demo Mode below.";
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
        if (result?.code === "database_unavailable") {
          setError(
            "PostgreSQL database is currently offline, so account sign-in is unavailable. You can continue in Live Demo Mode below."
          );
        } else if (result?.code === "too_many_attempts") {
          setError(
            "Too many sign-in attempts. Please wait a minute and try again."
          );
        } else if (result?.error === "Configuration") {
          setError(
            "Authentication service could not connect to the database. You can continue in Live Demo Mode below."
          );
        } else {
          setError("Invalid email or password. Please check your credentials.");
        }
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
      className="animate-card-enter motion-reduce:animate-none w-full max-w-md p-6 sm:p-8"
    >
      <div className="mb-6 text-center space-y-2">
        <div className="flex justify-center mb-1">
          <BrandLogo size="lg" showWordmark={false} />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.28)] text-[11px] font-mono uppercase tracking-[0.12em] text-[#e8c97a]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Founder Workspace Access</span>
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#fbf7ef] tracking-tight">
          Sign in to AI Co-Founder
        </h1>
        <p className="text-xs sm:text-sm text-[#928a79]">
          Sync your 90-day execution roadmap, agents, and startup workspaces across sessions.
        </p>
      </div>

      {justRegistered && !error && (
        <div
          role="status"
          className="mb-5 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300"
        >
          Account created successfully. Sign in below to open your workspace.
        </div>
      )}

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-5 flex items-start gap-2.5 rounded-[2px] border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-300"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-xs font-medium text-[#d4cfc4]"
          >
            Email address
          </label>
          <div className="relative">
            <Mail
              className="w-4 h-4 text-[#928a79] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
              className="w-full rounded-[2px] bg-[#0d0d0b]/90 border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] pl-10 pr-4 py-2.5 text-sm text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:ring-1 focus:ring-[#e8c97a]/40 focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block text-xs font-medium text-[#d4cfc4]"
          >
            Password
          </label>
          <div className="relative">
            <Lock
              className="w-4 h-4 text-[#928a79] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
              className="w-full rounded-[2px] bg-[#0d0d0b]/90 border border-[rgba(201,168,76,0.22)] hover:border-[rgba(201,168,76,0.38)] pl-10 pr-10 py-2.5 text-sm text-[#f5f0e8] placeholder:text-[#928a79]/70 focus:outline-none focus:ring-1 focus:ring-[#e8c97a]/40 focus:border-[#e8c97a] transition-colors duration-200 smooth-spring"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#928a79] hover:text-[#f5f0e8] focus:outline-none focus:text-[#e8c97a] p-1 transition-colors"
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

      <div className="mt-6 pt-5 border-t border-[rgba(201,168,76,0.16)] space-y-3">
        <Link
          href="/dashboard"
          className={buttonVariants({
            variant: "secondary",
            size: "md",
            className: "w-full",
          })}
        >
          <Compass className="w-4 h-4 text-[#e8c97a]" aria-hidden="true" />
          <span>Continue in Live Demo</span>
        </Link>

        <p className="text-center text-xs text-[#928a79]">
          New to AI Co-Founder?{" "}
          <Link
            href="/register"
            className="text-[#c9a84c] hover:text-[#e8c97a] font-medium underline-offset-4 hover:underline transition-colors"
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
              <GlassCard variant="elevated" className="w-full max-w-md p-8 text-center text-sm text-[#928a79]">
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
