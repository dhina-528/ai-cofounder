import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { buttonVariants } from "@/components/ui/Button";
import { Compass, Home, LayoutDashboard } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0d0d0b] flex flex-col">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <GlassCard
          variant="accent-border"
          hasReflection
          className="max-w-lg w-full p-8 text-center space-y-6 animate-card-enter motion-reduce:animate-none"
        >
          <div className="w-12 h-12 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.3)] text-[#e8c97a] mx-auto flex items-center justify-center">
            <Compass className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-widest text-[#e8c97a] px-2.5 py-1 rounded-[2px] bg-[#c9a84c]/10 border border-[rgba(201,168,76,0.24)]">
              404 — Route Not Found
            </span>
            <h1 className="text-2xl sm:text-3xl font-serif font-medium text-[#fbf7ef] tracking-tight">
              This execution path doesn&apos;t exist
            </h1>
            <p className="text-sm text-[#928a79] leading-relaxed">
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
