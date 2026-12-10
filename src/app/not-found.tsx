import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { buttonVariants } from "@/components/ui/Button";
import { Compass, Home, LayoutDashboard } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-navy-950 flex flex-col">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <GlassCard
          variant="accent-border"
          hasReflection
          className="max-w-lg w-full p-8 text-center space-y-6"
        >
          <div className="w-12 h-12 rounded-2xl bg-brand-cyan/10 border border-brand-cyan/30 text-brand-cyan mx-auto flex items-center justify-center">
            <Compass className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-brand-cyan px-2.5 py-1 rounded-full bg-brand-cyan/10 border border-brand-cyan/20">
              404 — Route Not Found
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              This execution path doesn&apos;t exist
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              The page you requested may have moved or is not part of the active AI Co-Founder workspace.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className={buttonVariants({
                variant: "primary",
                size: "md",
                className: "w-full sm:w-auto",
              })}
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({
                variant: "secondary",
                size: "md",
                className: "w-full sm:w-auto",
              })}
            >
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              <span>Open Dashboard</span>
            </Link>
          </div>
        </GlassCard>
      </main>

      <Footer />
    </div>
  );
}
