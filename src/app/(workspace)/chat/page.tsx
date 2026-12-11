import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatWindow } from "@/components/chat/ChatWindow";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export const metadata: Metadata = {
  title: "AI Co-Founder Advisory Chat – Strategic Guidance",
  description:
    "Debate strategy, pricing, customer discovery, and MVP scope with your specialized AI co-founder agents.",
};

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <LoadingSpinner size="lg" label="Loading AI Co-Founder Chat..." />
        </div>
      }
    >
      <ChatWindow />
    </Suspense>
  );
}
