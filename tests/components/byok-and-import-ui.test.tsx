// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import {
  clearAllStoredByokKeys,
  getByokHeaders,
  getStoredByokKeys,
  setStoredByokKey,
} from "@/lib/ai/byok-client";
import { AiKeyAndImportPanel } from "@/components/ai/AiKeyAndImportPanel";

describe("BYOK Client Session Store & AiKeyAndImportPanel", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    cleanup();
  });

  it("stores BYOK keys strictly in sessionStorage and never writes them to localStorage", () => {
    setStoredByokKey("google", "AIzaSyClientSessionTest999");
    setStoredByokKey("openai", "sk-client-session-test-888");

    expect(window.localStorage.length).toBe(0);
    expect(getStoredByokKeys()).toEqual({
      google: "AIzaSyClientSessionTest999",
      openai: "sk-client-session-test-888",
    });
    expect(getByokHeaders()).toEqual({
      "x-byok-gemini-key": "AIzaSyClientSessionTest999",
      "x-byok-openai-key": "sk-client-session-test-888",
    });

    clearAllStoredByokKeys();
    expect(getStoredByokKeys()).toEqual({});
  });

  it("verifies and activates API keys in Demo Mode and imports an existing AI project", async () => {
    const onProjectImported = vi.fn();

    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/ai/keys/verify") {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as { provider: string };
        return new Response(
          JSON.stringify({
            valid: true,
            provider: parsed.provider,
            modelChecked: "gpt-4o-mini",
            keyHint: "••••4321",
            discoveredResources: [
              { kind: "assistant", id: "asst_1", name: "Existing Founder GPT" },
            ],
          }),
          { status: 200 }
        );
      }

      if (url === "/api/ai/import-project") {
        return new Response(
          JSON.stringify({
            mode: "live",
            provider: "openai",
            sourcesUsed: ["Founder Project Notes", "OpenAI Account Resources (1)"],
            openAiResources: [
              { kind: "assistant", id: "asst_1", name: "Existing Founder GPT" },
            ],
            project: {
              name: "ImportedCo",
              tagline: "AI invoice reconciliation for pharmacies",
              description: "Built from earlier ChatGPT specification.",
              currentStage: "mvp",
              targetAudience: "Independent pharmacies",
              proposedSolution: "Automated invoice OCR and ERP sync",
              monetization: "$149/mo subscription",
              primaryGoal90Days: "Onboard 10 paying pharmacy branches",
              biggestChallenge: "ERP integration edge cases",
              industry: "Healthcare SaaS",
              geographicMarket: "India",
              currentTraction: "2 pharmacy pilots",
              founderBackground: "Ex-fintech engineer",
              founderSkills: ["TypeScript", "OCR"],
              supportAreas: "Sales outreach",
              projectLinks: {
                websiteUrl: "https://importedco.example.com",
                githubRepoUrl: "",
                demoUrl: "",
                docsUrl: "",
              },
              orgKnowledge: {
                companyIdentity: "ImportedCo",
                valueProposition: "Saves 12 hrs/week per pharmacy",
                targetICP: "Multi-branch pharmacy owners",
                brandVoice: "Practical and reliable",
                elevatorPitch: "ImportedCo automates pharmacy invoice matching.",
                pricingSummary: "$149/mo",
              },
              keyFacts: ["2 active pilots with pharmacy owners"],
              openQuestions: ["Confirm average monthly invoice volume"],
              summary: "Imported cleanly from prior AI chats.",
            },
          }),
          { status: 200 }
        );
      }

      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    render(
      <AiKeyAndImportPanel
        defaultOpen
        defaultTab="keys"
        isAuthenticated={false}
        onProjectImported={onProjectImported}
      />
    );

    const openaiInput = screen.getByLabelText("OpenAI API Key");
    fireEvent.change(openaiInput, { target: { value: "sk-demo-openai-key-994321" } });

    const verifyButtons = screen.getAllByRole("button", { name: /verify key/i });
    fireEvent.click(verifyButtons[1]!);

    await waitFor(() => {
      expect(screen.getByText(/Connected \(gpt-4o-mini\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Existing Founder GPT/i)).toBeInTheDocument();
    expect(window.localStorage.getItem("ai_cofounder_byok_session_v1")).toBeNull();
    expect(getStoredByokKeys().openai).toBe("sk-demo-openai-key-994321");

    // Switch to Import AI Project tab
    fireEvent.click(screen.getByRole("button", { name: /import ai project/i }));
    const notesBox = screen.getByLabelText(/previous ai project notes/i);
    fireEvent.change(notesBox, {
      target: { value: "Project: ImportedCo\nAutomates pharmacy invoices." },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /extract & prefill project/i })
    );

    await waitFor(() => {
      expect(onProjectImported).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/Imported Project: ImportedCo/i)).toBeInTheDocument();
  });
});
