export interface CofounderPersona {
  id: string;
  name: string;
  initials: string;
  gender: "women" | "men";
  tagline: string;
  bio: string;
  trait: string;
  accentGradient: string;
  leadAgentKey: AssistantAgentKey;
  recommendedSquad: AssistantAgentKey[];
}

export type AssistantAgentKey =
  | "ALEX"
  | "SCOUT"
  | "PULSE"
  | "NEXUS"
  | "FINN"
  | "LEGALIS";

export type AssistantAnimationArchetype =
  | "gyroscope"
  | "radar"
  | "thruster"
  | "cube"
  | "ledger"
  | "shield"
  | "node";

export interface AssistantCofounderSpec {
  key: AssistantAgentKey;
  agentId: string;
  displayName: string;
  shortTitle: string;
  role: string;
  department: string;
  emoji: string;
  color: string;
  glowColor: string;
  archetype: AssistantAnimationArchetype;
  animationLabel: string;
  projectAssignmentSummary: string;
  takeoverDirective: string;
  takeoverModules: string[];
}

export interface ProjectAiAssignment {
  cofounderId: string;
  assignedAgentKeys: AssistantAgentKey[];
  projectName?: string;
  assignedAt: string;
}

export const AI_ASSIGNMENT_STORAGE_KEY = "ai_cofounder_assignment_v1";

export const COFOUNDER_PERSONAS: CofounderPersona[] = [
  {
    id: "jordan",
    name: "Jordan Ellis",
    initials: "JE",
    gender: "men",
    tagline: "Fluid, boundary-crossing, and deeply intuitive.",
    bio: "Jordan brings together worlds that don't usually talk — the connective tissue your vision needs.",
    trait: "Deeply technical — so you don't have to be",
    accentGradient: "from-[#e8c97a]/30 via-[#2a2414] to-[#0d0d0b]",
    leadAgentKey: "NEXUS",
    recommendedSquad: ["ALEX", "SCOUT", "PULSE", "NEXUS", "FINN", "LEGALIS"],
  },
  {
    id: "layla",
    name: "Layla Qur",
    initials: "LQ",
    gender: "women",
    tagline: "Incisive, compassionate, and tireless.",
    bio: "Layla works while you sleep and always has a plan — the relentless execution partner you need.",
    trait: "Turns ambiguity into a 90-day sprint",
    accentGradient: "from-[#c9a84c]/30 via-[#221d12] to-[#0d0d0b]",
    leadAgentKey: "ALEX",
    recommendedSquad: ["ALEX", "SCOUT", "PULSE", "NEXUS", "FINN", "LEGALIS"],
  },
  {
    id: "marcus",
    name: "Marcus Vance",
    initials: "MV",
    gender: "men",
    tagline: "Calm under pressure, razor-sharp on unit economics.",
    bio: "Marcus stress-tests pricing, retention, and capital allocation before you spend a dollar.",
    trait: "Former operator instincts on demand",
    accentGradient: "from-[#d4b663]/25 via-[#1f1c14] to-[#0d0d0b]",
    leadAgentKey: "FINN",
    recommendedSquad: ["ALEX", "FINN", "SCOUT", "NEXUS", "PULSE", "LEGALIS"],
  },
  {
    id: "elena",
    name: "Elena Rostova",
    initials: "ER",
    gender: "women",
    tagline: "Editorial taste, zero-fluff GTM precision.",
    bio: "Elena crafts positioning, launch narratives, and high-converting funnels that feel unmistakable.",
    trait: "Brand & distribution strategist",
    accentGradient: "from-[#e8c97a]/25 via-[#262013] to-[#0d0d0b]",
    leadAgentKey: "PULSE",
    recommendedSquad: ["PULSE", "SCOUT", "ALEX", "NEXUS", "FINN", "LEGALIS"],
  },
  {
    id: "devon",
    name: "Devon Park",
    initials: "DP",
    gender: "men",
    tagline: "Systems-minded, fast-shipping, allergic to bloat.",
    bio: "Devon cuts scope down to the sharpest wedge and ships working prototypes in days.",
    trait: "Ruthless MVP scope architect",
    accentGradient: "from-[#c9a84c]/25 via-[#1d1a11] to-[#0d0d0b]",
    leadAgentKey: "NEXUS",
    recommendedSquad: ["NEXUS", "ALEX", "SCOUT", "FINN", "PULSE", "LEGALIS"],
  },
  {
    id: "nadia",
    name: "Nadia Chen",
    initials: "NC",
    gender: "women",
    tagline: "Analytical clarity meets customer empathy.",
    bio: "Nadia synthesizes discovery interviews into clear product bets and repeatable sales loops.",
    trait: "Customer discovery & PMF specialist",
    accentGradient: "from-[#e8c97a]/30 via-[#241e12] to-[#0d0d0b]",
    leadAgentKey: "SCOUT",
    recommendedSquad: ["SCOUT", "ALEX", "NEXUS", "PULSE", "FINN", "LEGALIS"],
  },
];

export const ASSISTANT_COFOUNDERS: AssistantCofounderSpec[] = [
  {
    key: "ALEX",
    agentId: "vanguard-strategy",
    displayName: "Anu",
    shortTitle: "Strategy Core",
    role: "Chief Strategy & Operations Officer",
    department: "strategy",
    emoji: "⚡",
    color: "#8b5cf6",
    glowColor: "rgba(139, 92, 246, 0.36)",
    archetype: "gyroscope",
    animationLabel: "3D Orbital Gyroscope",
    projectAssignmentSummary: "Orchestrates 90-day milestones, daily triage & blocker sweeps",
    takeoverDirective:
      "Anu assuming strategic command — calibrating your 90-day milestones, prioritizing founder focus, and synchronizing all specialist channels.",
    takeoverModules: ["Mission Control", "90-Day Roadmap", "Blocker Triage", "Decision Feed"],
  },
  {
    key: "SCOUT",
    agentId: "scout-validation",
    displayName: "Kavin",
    shortTitle: "Discovery Radar",
    role: "Market Research & Customer Discovery",
    department: "validation",
    emoji: "🔍",
    color: "#06b6d4",
    glowColor: "rgba(6, 182, 212, 0.36)",
    archetype: "radar",
    animationLabel: "3D Sonar Discovery Sphere",
    projectAssignmentSummary: "Maps ICP pain signals, Mom Test scripts & competitor wedges",
    takeoverDirective:
      "Kavin scanning live market surface — locking onto ICP pain signals, generating non-leading Mom Test scripts, and mapping competitor wedges.",
    takeoverModules: ["Market Intel", "ICP Matrix", "Discovery Scripts", "Competitor Sweep"],
  },
  {
    key: "PULSE",
    agentId: "pulse-growth",
    displayName: "Yazhini",
    shortTitle: "Growth Thruster",
    role: "Marketing & Growth Strategist",
    department: "growth",
    emoji: "🚀",
    color: "#ec4899",
    glowColor: "rgba(236, 72, 153, 0.36)",
    archetype: "thruster",
    animationLabel: "3D Kinetic Wave Rings",
    projectAssignmentSummary: "Builds GTM positioning, outbound campaigns & launch loops",
    takeoverDirective:
      "Yazhini igniting distribution engines — shaping conversion copy, queuing outbound sequences, and priming launch channels for founder approval.",
    takeoverModules: ["GTM Engine", "Landing Copy", "Outbound Queue", "Launch Playbook"],
  },
  {
    key: "NEXUS",
    agentId: "nexus-product",
    displayName: "Arjun",
    shortTitle: "Blueprint Cube",
    role: "Product & Technology Architect",
    department: "product",
    emoji: "🛠️",
    color: "#10b981",
    glowColor: "rgba(16, 185, 129, 0.36)",
    archetype: "cube",
    animationLabel: "3D Isometric Matrix Cube",
    projectAssignmentSummary: "Cuts MVP bloat, defines PRDs & ships core loop architecture",
    takeoverDirective:
      "Arjun reconstructing product architecture — stripping scope creep, locking the single-loop MVP spec, and wiring build milestones.",
    takeoverModules: ["MVP Spec", "Scope Triage", "Architecture", "Sprint Velocity"],
  },
  {
    key: "FINN",
    agentId: "finn-finance",
    displayName: "Nila",
    shortTitle: "Runway Ledger",
    role: "Finance & Business Strategist",
    department: "finance",
    emoji: "💰",
    color: "#f59e0b",
    glowColor: "rgba(245, 158, 11, 0.36)",
    archetype: "ledger",
    animationLabel: "3D Kinetic Ledger Bars",
    projectAssignmentSummary: "Calibrates burn rate, runway horizon, pricing & unit economics",
    takeoverDirective:
      "Nila balancing capital telemetry — stress-testing burn rate, runway months, pricing tiers, and unit-economics breakeven.",
    takeoverModules: ["Runway Model", "Unit Economics", "Pricing Tiers", "Burn Guardrails"],
  },
  {
    key: "LEGALIS",
    agentId: "legalis-legal",
    displayName: "Tamizh",
    shortTitle: "Shield Matrix",
    role: "Legal & Compliance Research",
    department: "legal",
    emoji: "⚖️",
    color: "#6366f1",
    glowColor: "rgba(99, 102, 241, 0.36)",
    archetype: "shield",
    animationLabel: "3D Crystalline Hex-Shield",
    projectAssignmentSummary: "Prepares compliance checklists, IP & policy research drafts",
    takeoverDirective:
      "Tamizh deploying compliance perimeter — auditing policy checklists, entity readiness, and IP protection drafts (informational research only).",
    takeoverModules: ["Compliance Grid", "Privacy & ToS", "IP Checklist", "Risk Guard"],
  },
];

export function resolveAssistantSpec(identifier?: string | null): AssistantCofounderSpec {
  if (!identifier) return ASSISTANT_COFOUNDERS[0];
  const upper = identifier.trim().toUpperCase();
  const byKey = ASSISTANT_COFOUNDERS.find((a) => a.key === upper);
  if (byKey) return byKey;

  const lower = identifier.trim().toLowerCase();
  const byId = ASSISTANT_COFOUNDERS.find(
    (a) =>
      a.agentId === lower ||
      lower.includes(a.key.toLowerCase()) ||
      a.displayName.toLowerCase() === lower
  );
  if (byId) return byId;

  if (lower.includes("vanguard") || lower.includes("anu")) return ASSISTANT_COFOUNDERS[0];
  if (lower.includes("scout") || lower.includes("kavin")) return ASSISTANT_COFOUNDERS[1];
  if (lower.includes("pulse") || lower.includes("yazhini")) return ASSISTANT_COFOUNDERS[2];
  if (lower.includes("nexus") || lower.includes("arjun")) return ASSISTANT_COFOUNDERS[3];
  if (lower.includes("finn") || lower.includes("nila")) return ASSISTANT_COFOUNDERS[4];
  if (lower.includes("legalis") || lower.includes("tamizh")) return ASSISTANT_COFOUNDERS[5];

  return ASSISTANT_COFOUNDERS[0];
}

export function getCofounderPersona(id?: string | null): CofounderPersona {
  if (!id) return COFOUNDER_PERSONAS[0];
  return (
    COFOUNDER_PERSONAS.find((p) => p.id.toLowerCase() === id.trim().toLowerCase()) ||
    COFOUNDER_PERSONAS[0]
  );
}

export function saveProjectAiAssignment(assignment: ProjectAiAssignment): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_ASSIGNMENT_STORAGE_KEY, JSON.stringify(assignment));
  } catch {
    // ignore storage quota failures
  }
}

export function loadProjectAiAssignment(): ProjectAiAssignment | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_ASSIGNMENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProjectAiAssignment>;
    if (!parsed || typeof parsed.cofounderId !== "string") return null;
    const validKeys = new Set<AssistantAgentKey>([
      "ALEX",
      "SCOUT",
      "PULSE",
      "NEXUS",
      "FINN",
      "LEGALIS",
    ]);
    const assignedAgentKeys: AssistantAgentKey[] = Array.isArray(parsed.assignedAgentKeys)
      ? parsed.assignedAgentKeys.filter((k): k is AssistantAgentKey =>
          validKeys.has(k as AssistantAgentKey)
        )
      : ["ALEX", "SCOUT", "PULSE", "NEXUS", "FINN", "LEGALIS"];
    return {
      cofounderId: parsed.cofounderId,
      assignedAgentKeys:
        assignedAgentKeys.length > 0
          ? assignedAgentKeys
          : ["ALEX", "SCOUT", "PULSE", "NEXUS", "FINN", "LEGALIS"],
      projectName: typeof parsed.projectName === "string" ? parsed.projectName : undefined,
      assignedAt:
        typeof parsed.assignedAt === "string"
          ? parsed.assignedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export const ASSISTANT_TAKEOVER_EVENT = "ai-assistant-takeover";

export interface AssistantTakeoverDetail {
  agentKey: AssistantAgentKey | null;
  color: string;
}

export function dispatchAssistantTakeover(
  agentKeyOrId: string | null
): void {
  if (typeof window === "undefined") return;
  const spec = agentKeyOrId ? resolveAssistantSpec(agentKeyOrId) : null;
  const detail: AssistantTakeoverDetail = {
    agentKey: spec ? spec.key : null,
    color: spec ? spec.color : "#e8c97a",
  };
  window.dispatchEvent(
    new CustomEvent<AssistantTakeoverDetail>(ASSISTANT_TAKEOVER_EVENT, { detail })
  );
}
