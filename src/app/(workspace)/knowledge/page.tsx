import type { Metadata } from "next";
import { KnowledgeCenter } from "@/components/knowledge/KnowledgeCenter";

export const metadata: Metadata = {
  title: "AI-Clone & Org Knowledge – 4-Layer Foundation",
  description:
    "Configure company identity, brand voice, and founder decision principles that guide all autonomous co-founder agents.",
};

export default function KnowledgePage() {
  return <KnowledgeCenter />;
}
