import type { Metadata } from "next";
import React, { Suspense } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { LaunchExperienceView } from "@/components/landing/LaunchExperienceView";

export const metadata: Metadata = {
  title: "The Launch Film — CoFounder.AI Cinema",
  description:
    "Watch the 5-minute CoFounder.AI launch film with 5-act deep-links, explore the Zero Equity, Zero Drama, All Execution manifesto, or enter the Genie 4 interactive live world.",
  openGraph: {
    title: "The Launch Film — CoFounder.AI Cinema",
    description:
      "Five minutes on why solo builders gain an executive AI cofounder and 6-specialist squad on day one. Zero equity. All execution.",
    type: "website",
    siteName: "CoFounder.AI",
    images: [
      {
        url: "/videos/launch-film-poster.png",
        width: 1280,
        height: 720,
        alt: "CoFounder.AI 5-minute launch film poster",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Launch Film — CoFounder.AI Cinema",
    description:
      "Watch the 5-minute CoFounder.AI launch film, explore the 5-act manifesto, or step into the Genie 4 interactive live world.",
    images: ["/videos/launch-film-poster.png"],
  },
};

function LaunchCinemaSkeleton() {
  return (
    <div
      className="max-w-[1240px] mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20"
      aria-busy="true"
      aria-label="Loading launch cinema"
    >
      <div className="h-4 w-56 rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)]" />
      <div className="mt-4 h-12 max-w-xl rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)]" />
      <div className="mt-8 aspect-video w-full rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.2)]" />
    </div>
  );
}

export default function LaunchPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0d0d0b] text-[#f5f0e8]">
      <Navbar />
      <main className="flex-1 relative z-10">
        <Suspense fallback={<LaunchCinemaSkeleton />}>
          <LaunchExperienceView />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
