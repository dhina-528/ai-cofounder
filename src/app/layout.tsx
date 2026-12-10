import type { Metadata } from "next";
import "./globals.css";
import { StartupProvider } from "@/context/StartupContext";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ),
  title: "AI Co-Founder – From Startup Idea to Execution",
  description:
    "Turn unstructured startup ideas into validated businesses with AI-driven 90-day roadmaps, weekly milestones, and conversational strategic co-founder guidance.",
  keywords: [
    "AI startup founder",
    "startup execution",
    "90-day roadmap",
    "idea validation",
    "founder copilot",
    "SaaS builder",
  ],
  icons: {
    icon: "/images/logo.svg",
  },
  openGraph: {
    title: "AI Co-Founder – From Startup Idea to Execution",
    description:
      "Turn unstructured startup ideas into validated businesses with AI-driven 90-day roadmaps, autonomous standing agents, and strategic co-founder guidance.",
    type: "website",
    siteName: "AI Co-Founder",
    images: [
      {
        url: "/images/hero-dashboard.webp",
        width: 1200,
        height: 675,
        alt: "AI Co-Founder Platform Preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Co-Founder – From Startup Idea to Execution",
    description:
      "Turn unstructured startup ideas into validated businesses with AI-driven 90-day roadmaps and strategic co-founder guidance.",
    images: ["/images/hero-dashboard.webp"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-navy-950 text-slate-100 min-h-screen antialiased selection:bg-brand-cyan/20 selection:text-brand-cyan">
        <StartupProvider>{children}</StartupProvider>
      </body>
    </html>
  );
}

