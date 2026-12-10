import type { Metadata } from "next";
import { Suspense } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { ChatWindow } from "@/components/chat/ChatWindow";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export const metadata: Metadata = {
  title: "AI Co-Founder Advisory Chat – Strategic Guidance",
  description:
    "Debate strategy, pricing, customer discovery, and MVP scope with your specialized AI co-founder agents.",
};

export default function ChatPage() {
  return (
    <div className="min-h-screen bg-navy-950 flex flex-col">
      <Navbar />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Sidebar */}
        <DashboardSidebar />

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-8 overflow-y-auto max-w-full">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24">
                <LoadingSpinner size="lg" label="Loading AI Co-Founder Chat..." />
              </div>
            }
          >
            <ChatWindow />
          </Suspense>
        </main>
      </div>

      <Footer />
    </div>
  );
}
