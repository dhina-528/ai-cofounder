import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { WorkspaceHydrationGate } from "@/components/layout/WorkspaceHydrationGate";
import { Ambient3DBackdrop } from "@/components/ui/Spatial3D";

export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-navy-950 flex flex-col relative">
      <Ambient3DBackdrop className="opacity-35" />
      <Navbar />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <DashboardSidebar />

        <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-8 space-y-8 overflow-y-auto max-w-full">
          <WorkspaceHydrationGate>{children}</WorkspaceHydrationGate>
        </main>
      </div>

      <Footer />
    </div>
  );
}
