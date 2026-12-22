"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import {
  IntegrationsMarquee,
  BusinessMatcher,
} from "@/components/landing/BusinessMatcher";
import { FeatureSection } from "@/components/landing/FeatureSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { CofounderSquad3DSection } from "@/components/landing/CofounderSquad3DSection";
import { Ambient3DBackdrop } from "@/components/ui/Spatial3D";

export default function HomePage() {
  const [audienceMode, setAudienceMode] = useState<"tech" | "smb">("tech");
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [launchFilmOpen, setLaunchFilmOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolledPastHero(window.scrollY > 420);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen flex flex-col relative">
      <Ambient3DBackdrop />
      <Navbar
        audienceMode={audienceMode}
        onAudienceChange={setAudienceMode}
        showAudienceToggle={scrolledPastHero}
      />
      <main className="flex-1 relative z-10">
        <HeroSection
          audienceMode={audienceMode}
          onAudienceChange={setAudienceMode}
          onWatchLaunchFilm={() => setLaunchFilmOpen(true)}
        />
        <CofounderSquad3DSection />
        <IntegrationsMarquee />
        <BusinessMatcher />
        <FeatureSection />
        <HowItWorks
          filmModalOpen={launchFilmOpen}
          onFilmModalOpenChange={setLaunchFilmOpen}
        />
      </main>
      <Footer />
    </div>
  );
}
