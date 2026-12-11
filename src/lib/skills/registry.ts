import { AgentKey } from "@prisma/client";

export interface SkillDefinition {
  key: string;
  displayName: string;
  category:
    | "strategy"
    | "research"
    | "product"
    | "finance"
    | "marketing"
    | "operations"
    | "fundraising";
  agentKey: AgentKey;
  description: string;
  instructions: string;
  inputFields: Array<{
    name: string;
    label: string;
    placeholder: string;
    required?: boolean;
  }>;
}

export const SKILL_REGISTRY: SkillDefinition[] = [
  {
    key: "business-plan",
    displayName: "Business Plan Generator",
    category: "strategy",
    agentKey: AgentKey.ALEX,
    description:
      "Generates an investor-ready structured business plan grounded in your workspace context, distinguishing confirmed facts from assumptions.",
    instructions:
      "Produce a comprehensive Business Plan with Executive Summary, Problem & Solution, Target Market, Business Model, Go-To-Market, Execution Plan, Financial Assumptions, and Key Risks.",
    inputFields: [
      {
        name: "focusArea",
        label: "Strategic Focus / Horizon",
        placeholder: "e.g., 12-month B2B SaaS launch plan",
      },
    ],
  },
  {
    key: "pitch-deck-outline",
    displayName: "Pitch Deck Outline",
    category: "fundraising",
    agentKey: AgentKey.ALEX,
    description:
      "Creates a 12-slide seed/pre-seed pitch deck outline with slide-by-slide talking points and proof-point gaps.",
    instructions:
      "Create a 12-slide pitch deck outline (Title, Problem, Solution, Why Now, Market Size Methodology, Product, Traction/Validation, Business Model, GTM, Competition, Team, Ask). Flag any missing metrics clearly.",
    inputFields: [
      {
        name: "targetRound",
        label: "Target Round",
        placeholder: "e.g., Pre-seed $500k",
      },
    ],
  },
  {
    key: "competitor-report",
    displayName: "Competitor Analysis Report",
    category: "research",
    agentKey: AgentKey.SCOUT,
    description:
      "Maps direct and indirect competitors, positioning wedges, and differentiation opportunities without fabricating metrics.",
    instructions:
      "Analyze known competitors or user-provided alternatives, compare positioning, strengths, weaknesses, and identify a defensible wedge. Clearly mark unverified estimates.",
    inputFields: [
      {
        name: "knownCompetitors",
        label: "Known Competitors (comma-separated)",
        placeholder: "e.g., Notion, Linear, Asana",
      },
    ],
  },
  {
    key: "customer-interview-script",
    displayName: "Customer Interview Script (Mom Test)",
    category: "research",
    agentKey: AgentKey.SCOUT,
    description:
      "Generates unbiased discovery interview questions focused on past behavior, workarounds, and willingness-to-pay.",
    instructions:
      "Write a 30-minute Mom Test customer discovery script with warm-up, past-behavior probes, workaround/budget questions, and closing next-step asks.",
    inputFields: [
      {
        name: "persona",
        label: "Target Interviewee Persona",
        placeholder: "e.g., Seed-stage SaaS CTO",
        required: true,
      },
    ],
  },
  {
    key: "landing-page-brief",
    displayName: "Landing Page Copy & Brief",
    category: "marketing",
    agentKey: AgentKey.PULSE,
    description:
      "Creates high-converting hero headlines, value propositions, social proof structure, and CTA copy.",
    instructions:
      "Write a complete landing page brief: Hero H1/Subheadline, Problem Agitation, Solution Pillars, How It Works, FAQ, and Primary CTA.",
    inputFields: [
      {
        name: "primaryCta",
        label: "Primary Call to Action",
        placeholder: "e.g., Join Early Access Waitlist",
      },
    ],
  },
  {
    key: "investor-outreach-email",
    displayName: "Investor Outreach Email Draft",
    category: "fundraising",
    agentKey: AgentKey.PULSE,
    description:
      "Drafts concise, high-signal cold/warm investor outreach emails (requires founder approval before sending).",
    instructions:
      "Draft 2 concise investor outreach email variants (Warm Intro Forwardable + Cold High-Signal) plus subject lines. Remind founder to review before sending.",
    inputFields: [
      {
        name: "investorFocus",
        label: "Investor / Fund Focus",
        placeholder: "e.g., Early-stage AI & Developer Tools",
      },
    ],
  },
  {
    key: "pricing-comparison",
    displayName: "Pricing Strategy & Tier Comparison",
    category: "finance",
    agentKey: AgentKey.FINN,
    description:
      "Designs value-based pricing tiers, packaging, and unit-economics hypotheses.",
    instructions:
      "Design 3 pricing tiers (Starter, Growth, Scale) with value metrics, feature gating, gross-margin hypotheses, and pricing validation experiments.",
    inputFields: [
      {
        name: "targetArpu",
        label: "Target Monthly Price Anchor ($)",
        placeholder: "e.g., $49/mo",
      },
    ],
  },
  {
    key: "mvp-specification",
    displayName: "MVP Specification & Scope Cut",
    category: "product",
    agentKey: AgentKey.NEXUS,
    description:
      "Defines the minimal atomic product loop, out-of-scope list, data model, and 14-day build plan.",
    instructions:
      "Produce an MVP Specification: Core Atomic Loop, Must-Have Features, Explicit Out-of-Scope Cuts, Technical Stack, and 2-Week Build Milestones.",
    inputFields: [
      {
        name: "timeboxWeeks",
        label: "Target Build Timebox (weeks)",
        placeholder: "e.g., 2 weeks",
      },
    ],
  },
  {
    key: "marketing-calendar",
    displayName: "30-Day Marketing & Content Calendar",
    category: "marketing",
    agentKey: AgentKey.PULSE,
    description:
      "Builds a 4-week distribution and content calendar across organic, community, and outbound channels.",
    instructions:
      "Create a 4-week marketing calendar with weekly themes, channels, specific content/outreach deliverables, and success metrics.",
    inputFields: [
      {
        name: "channels",
        label: "Priority Channels",
        placeholder: "e.g., LinkedIn, X, Product Hunt, Cold Email",
      },
    ],
  },
  {
    key: "weekly-startup-report",
    displayName: "Weekly Startup Execution Report",
    category: "operations",
    agentKey: AgentKey.ALEX,
    description:
      "Synthesizes current tasks, milestone progress, blockers, and next week's top 3 priorities.",
    instructions:
      "Generate a Weekly Startup Report covering: Completed Progress, Active Blockers, Milestone Health, Key Learnings, and Top 3 Priorities for Next Week.",
    inputFields: [
      {
        name: "highlights",
        label: "Additional Founder Notes",
        placeholder: "Optional context from this week",
      },
    ],
  },
];

export function getSkillByKey(key: string): SkillDefinition | undefined {
  return SKILL_REGISTRY.find((s) => s.key === key);
}
