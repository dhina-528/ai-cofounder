"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Rocket,
  User,
} from "lucide-react";

interface RegisterApiResponse {
  error?: string;
  user?: {
    id: string;
    name: string | null;
    email: string;
  };
  workspaceId?: string;
}

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError("Please enter your name.");
      return;
    }
    if (!trimmedEmail) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as RegisterApiResponse;

      if (!response.ok) {
        setError(data.error || "Unable to create your account. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const signInResult = await signIn("credentials", {
        email: trimmedEmail,
        password,
        redirect: false,
      });

      if (!signInResult || signInResult.error || !signInResult.ok) {
        router.push("/login?registered=1");
        return;
      }

      router.push("/onboarding?welcome=1");
      router.refresh();
    } catch {
      setError("Network error while creating your account. Please try again.");
      setIsSubmitting(false);
    }
  };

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
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-violet/15 border border-brand-violet/30 text-xs font-semibold text-violet-300">
                <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Launch Your Workspace</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Create your founder account
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Get a private startup workspace with a 90-day roadmap and autonomous co-founder agents.
              </p>
            </div>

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
                  htmlFor="register-name"
                  className="block text-xs font-medium text-slate-300"
                >
                  Full name
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    aria-invalid={Boolean(error && !name.trim())}
                    placeholder="Alex Vance"
                    className="w-full rounded-xl bg-navy-950/80 border border-slate-700/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-cyan/50 focus:border-brand-cyan transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="register-email"
                  className="block text-xs font-medium text-slate-300"
                >
                  Work or founder email
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={Boolean(error)}
                    placeholder="alex@synthetix.ai"
                    className="w-full rounded-xl bg-navy-950/80 border border-slate-700/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-cyan/50 focus:border-brand-cyan transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="register-password"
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
                    id="register-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-describedby="register-password-hint"
                    aria-invalid={Boolean(error && password.length < 8)}
                    placeholder="At least 8 characters"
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
                <p id="register-password-hint" className="text-[11px] text-slate-500">
                  Use 8 to 128 characters.
                </p>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isSubmitting}
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                className="w-full mt-2"
              >
                {isSubmitting ? "Creating workspace..." : "Create Account"}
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
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="text-brand-cyan hover:text-brand-cyanGlow font-medium underline-offset-4 hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </GlassCard>
        </Reveal3D>
      </main>

      <Footer />
    </div>
  );
}
