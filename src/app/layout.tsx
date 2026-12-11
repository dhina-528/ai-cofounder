import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  Instrument_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { StartupProvider } from "@/context/StartupContext";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CoFounder.AI — The AI Business Partner for Startups & Small Business",
  description:
    "Talk to a brilliant AI cofounder who knows your startup, manages your priorities, and sends an AI specialist team to execute the work. Zero equity. All execution.",
  keywords: [
    "AI cofounder",
    "startup execution",
    "90-day roadmap",
    "AI business partner",
    "founder copilot",
    "autonomous AI team",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${cormorant.variable} ${instrumentSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#0d0d0b] text-[#f5f0e8] font-sans min-h-screen antialiased selection:bg-[#c9a84c]/25 selection:text-[#e8c97a]">
        <StartupProvider>{children}</StartupProvider>
      </body>
    </html>
  );
}
