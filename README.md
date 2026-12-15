<div align="center">

  <img src="./public/images/logo.svg" alt="AI Co-Founder Logo" width="84" height="84" />

  # CoFounder.AI
  ### *From Raw Startup Hypothesis to Validated 90-Day Execution*

  <p align="center">
    <b>An AI executive partner and 6-agent specialist squad for solo founders, startups, and small businesses: strategic roadmapping, customer discovery, ruthless scope reduction, unit economics, and human-in-the-loop execution.</b>
  </p>

  <p align="center">
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js_15-0d0d0b?style=for-the-badge&logo=next.js&logoColor=e8c97a" alt="Next.js 15" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React_19-141410?style=for-the-badge&logo=react&logoColor=61dafb" alt="React 19" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript_5-141410?style=for-the-badge&logo=typescript&logoColor=3178c6" alt="TypeScript 5" /></a>
    <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma_6-141410?style=for-the-badge&logo=prisma&logoColor=c9a84c" alt="Prisma 6" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS_v3-141410?style=for-the-badge&logo=tailwind-css&logoColor=38bdf8" alt="Tailwind CSS" /></a>
    <a href="https://sdk.vercel.ai/"><img src="https://img.shields.io/badge/Vercel_AI_SDK-0d0d0b?style=for-the-badge&logo=vercel&logoColor=fbf7ef" alt="Vercel AI SDK" /></a>
  </p>

  <p align="center">
    <a href="#-architecture--agent-flow">Architecture</a> •
    <a href="#-the-6-agent-executive-squad">6-Agent Squad</a> •
    <a href="#-workspace-modules">Workspace Modules</a> •
    <a href="#-ai-routing--security">AI & Security</a> •
    <a href="#-getting-started">Getting Started</a> •
    <a href="#-design-system">Design System</a>
  </p>

  <br />

  <img src="./public/images/hero-dashboard.webp" alt="CoFounder.AI Dashboard Preview" width="100%" style="border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);" />

</div>

---

## 💡 The Problem & Vision

> **90% of early-stage ventures fail not from poor code, but from building things nobody wants, falling into scope creep, and losing execution discipline.**

Solo founders juggle strategy, customer discovery, product architecture, growth, finance, and compliance at once. **CoFounder.AI** pairs a persistent AI co-founder with a coordinated 6-agent specialist squad that plans, prioritizes, challenges assumptions, drafts deliverables, tracks runway, and queues external actions for founder approval.

> [!TIP]
> **Two Ways to Run:** Explore **Demo Mode** immediately in your browser (`localStorage` + `local_heuristic` fallback, zero setup) or sign in for **Full-Stack Mode** (PostgreSQL + Prisma + NextAuth v5 + live multi-provider AI + encrypted integrations).

---

## 🏛️ Architecture & Agent Flow

```mermaid
flowchart TB
    subgraph Intake["1 · Founder Context & Memory"]
        direction LR
        A1["4-Step Onboarding"]
        A2["AI-Clone Rules & Vetoes"]
        A3["Org Knowledge & Memory"]
    end

    subgraph Engine["2 · Execution & Health Engine"]
        direction LR
        E1["90-Day Milestone Planner"]
        E2["5-Pillar Evidence Readiness"]
        E3["Runway & Unit Economics"]
    end

    subgraph Squad["3 · 6-Agent Executive Squad"]
        direction LR
        S1["⚡ ALEX<br/>Strategy & Ops"]
        S2["🔍 SCOUT<br/>Discovery & Intel"]
        S3["🚀 PULSE<br/>Growth & GTM"]
        S4["🛠️ NEXUS<br/>Product & Scope"]
        S5["💰 FINN<br/>Finance & Runway"]
        S6["⚖️ LEGALIS<br/>Legal Research"]
    end

    subgraph Outputs["4 · Deliverables & Governance"]
        direction LR
        O1["Artifacts Vault<br/>(MD / JSON / Checklist)"]
        O2["HITL Approval Queue<br/>(Telegram · Discord · Email)"]
        O3["Usage Ledger &<br/>Audit Trail"]
    end

    Intake --> Engine
    Engine --> Squad
    Squad --> Outputs
    Outputs -.->|"Feedback & Decisions"| Intake

    style Intake fill:#141410,stroke:#c9a84c,color:#fbf7ef
    style Engine fill:#141410,stroke:#c9a84c,color:#fbf7ef
    style Squad fill:#1a1a15,stroke:#e8c97a,color:#fbf7ef
    style Outputs fill:#141410,stroke:#c9a84c,color:#fbf7ef
```

---

## 👥 The 6-Agent Executive Squad

Each specialist agent operates with its own system prompt, permission scope, model tier, and standing routines:

| Agent | Key | Role | Core Focus |
| :--- | :--- | :--- | :--- |
| **⚡ ALEX** | `ALEX` | Chief Strategy & Operations Officer | Daily briefings, 90-day milestones, blocker triage, multi-agent orchestration |
| **🔍 SCOUT** | `SCOUT` | Market Research & Customer Discovery Lead | Mom Test scripts, competitor intelligence, validation experiments |
| **🚀 PULSE** | `PULSE` | Marketing & Growth Strategist | Positioning, GTM campaigns, cold outreach, launch playbooks *(external sends require HITL approval)* |
| **🛠️ NEXUS** | `NEXUS` | Product & Technology Architect | Ruthless MVP scope cuts, PRDs, RICE/ICE/MoSCoW prioritization |
| **💰 FINN** | `FINN` | Finance & Business Strategist | Burn rate, runway estimates, pricing tiers, unit economics |
| **⚖️ LEGALIS** | `LEGALIS` | Legal & Compliance Research Specialist | Compliance checklists, ToS/Privacy drafts *(includes mandatory non-legal-advice disclaimer)* |

### Multi-Agent Orchestration & Skills
- **Sequential Orchestration** (`POST /api/workspaces/[workspaceId]/agents/orchestrate`): Chains selected agents (`ALEX → SCOUT → NEXUS → FINN → PULSE`) so each specialist builds on prior findings and synthesizes a proposed `Decision`.
- **10 Platform Skills** (`SKILL_REGISTRY`): `business-plan`, `pitch-deck-outline`, `competitor-report`, `customer-interview-script`, `landing-page-brief`, `investor-outreach-email`, `pricing-comparison`, `mvp-specification`, `marketing-calendar`, and `weekly-startup-report` (plus 6 legacy catalog skills).

---

## 📊 Readiness, Runway & Core Engine

```mermaid
flowchart LR
    subgraph Readiness["5-Pillar Evidence Readiness (0–100)"]
        R1["Mom-Test Discovery · 25 pts"]
        R2["MVP Core Loop · 25 pts"]
        R3["Waitlist & Outbound · 20 pts"]
        R4["Revenue / Proof Artifacts · 15 pts"]
        R5["Sprint Discipline · 15 pts"]
    end

    subgraph Runway["Runway & Default-Alive Model"]
        F1["Cash on Hand + Monthly Burn"]
        F2["MRR + MoM Growth %"]
        F1 --> D["Net Burn · Runway Months · Breakeven Horizon"]
        F2 --> D
    end

    style Readiness fill:#141410,stroke:#c9a84c,color:#fbf7ef
    style Runway fill:#141410,stroke:#e8c97a,color:#fbf7ef
    style D fill:#1a1a15,stroke:#c9a84c,color:#e8c97a
```

- **90-Day Milestone Planner**: Tracks Month 1–3 phases, `TaskDependency` links with cycle detection, blocker impact analysis, and adaptive rescheduling (`/api/workspaces/[workspaceId]/planner/reschedule`).
- **Browser Demo Import**: Authenticated users can import an existing browser `localStorage` demo workspace directly into PostgreSQL via `/api/workspaces/import`.

---

## 🗂️ Workspace Modules

Navigate across all **16 working rooms & business modules** via the sidebar or **`⌘K` / `Ctrl+K` Command Palette**:

<table>
  <thead>
    <tr>
      <th>Core Working Rooms</th>
      <th>Business Operations &amp; Governance</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        • <b><a href="/dashboard">/dashboard</a></b> — Mission control, readiness, runway, blockers<br/>
        • <b><a href="/planner">/planner</a></b> — 90-day roadmap, task dependencies, rescheduling<br/>
        • <b><a href="/agents">/agents</a></b> — Virtual office, roster, skills, terminal, studio<br/>
        • <b><a href="/artifacts">/artifacts</a></b> — Markdown/JSON/checklist deliverables vault<br/>
        • <b><a href="/knowledge">/knowledge</a></b> — AI-Clone rules, org KB, memory entries<br/>
        • <b><a href="/chat">/chat</a></b> — Streaming multi-agent chat with tool calls<br/>
        • <b><a href="/onboarding">/onboarding</a></b> — 4-step startup intake &amp; plan synthesizer
      </td>
      <td>
        • <b><a href="/intelligence">/intelligence</a></b> — SWOT, positioning, competitor &amp; risk matrix<br/>
        • <b><a href="/product">/product</a></b> — Feature backlog with RICE, ICE &amp; MoSCoW scoring<br/>
        • <b><a href="/finance">/finance</a></b> — Income/expense ledger, budgets &amp; burn analytics<br/>
        • <b><a href="/crm">/crm</a></b> — Lead pipeline (<code>NEW</code> → <code>WON</code>) &amp; customer feedback<br/>
        • <b><a href="/growth">/growth</a></b> — Campaigns, launch checklists &amp; investor CRM<br/>
        • <b><a href="/decisions">/decisions</a></b> — Decision intelligence log &amp; outcome tracking<br/>
        • <b><a href="/approvals">/approvals</a></b> — Human-in-the-loop review for external actions<br/>
        • <b><a href="/automations">/automations</a></b> — Scheduled routines, briefings &amp; proactive alerts<br/>
        • <b><a href="/integrations">/integrations</a></b> — Encrypted Telegram, Discord, Email &amp; app configs<br/>
        • <b><a href="/reports">/reports</a></b> — Execution metrics, CRM conversion &amp; AI cost usage
      </td>
    </tr>
  </tbody>
</table>

---

## 🔐 AI Routing & Security

```mermaid
sequenceDiagram
    autonumber
    actor Founder
    participant API as Next.js Route Handler
    participant RL as Rate Limiter (Upstash / Postgres)
    participant Router as Vercel AI SDK Router
    participant DB as PostgreSQL (Prisma)

    Founder->>API: Request (Chat / Agent / Skill)
    API->>RL: Check user/IP sliding window
    RL-->>API: Allowed
    API->>DB: Verify RBAC (OWNER/EDITOR/VIEWER) & load context
    Note over API,Router: Untrusted data wrapped in &lt;workspace_context&gt;
    API->>Router: Task-tier call (Google → OpenAI → Anthropic)
    Router-->>API: Streamed text or Zod-validated JSON
    API->>DB: Record UsageRecord (tokens & USD) + AuditEvent
    API-->>Founder: Response (or local_heuristic in Demo Mode)
```

- **Multi-Provider Failover**: Routes across Google Gemini (`gemini-2.5-flash`, `gemini-2.5-pro`), OpenAI (`gpt-4o-mini`, `gpt-4o`), and Anthropic (`claude-3-5-haiku-latest`, `claude-3-7-sonnet-latest`).
- **Encryption & Secrets**: Channel tokens and webhook URLs are encrypted at rest with **AES-256-GCM** (`ENCRYPTION_KEY`, `src/lib/crypto.ts`).
- **Security Headers & Cron Auth**: CSP and security headers enforced in `next.config.ts` and `src/middleware.ts`; scheduled cron endpoints require `CRON_SECRET` bearer tokens.

---

## 📂 Project Structure

<details>
<summary><b>Click to expand full repository layout</b></summary>

```text
AI_CoFounder/
├── prisma/
│   ├── schema.prisma                # Multi-tenant schema (users, workspaces, agents, CRM, finance, etc.)
│   └── migrations/                  # 0001_init, 0002_phase2_dependencies, 0003_unified_platform
├── public/images/                   # Brand logo, hero dashboard preview, ambient assets
├── src/
│   ├── auth.ts                      # NextAuth v5 configuration (Credentials, Google, GitHub)
│   ├── middleware.ts                # Route protection & security headers
│   ├── app/
│   │   ├── page.tsx                 # Editorial Obsidian-Gold landing page (Tech / SMB modes)
│   │   ├── login/ & register/       # Authentication pages
│   │   ├── onboarding/              # 4-step startup intake & 90-day plan synthesizer
│   │   ├── (workspace)/             # 17 authenticated/demo workspace routes
│   │   └── api/                     # Auth, AI chat/status, cron, health, and workspace REST APIs
│   ├── components/                  # UI primitives, landing sections, and workspace modules
│   ├── context/StartupContext.tsx   # Client state provider + API/localStorage sync
│   ├── lib/
│   │   ├── ai/                      # Providers, failover router, context retrieval, memory, planners
│   │   ├── agents/                  # 6-agent defaults, executor, multi-agent orchestrator
│   │   ├── skills/                  # 10 platform skills + legacy skill catalog & executor
│   │   ├── channels/ & integrations/# Telegram, Discord, Email (Resend) dispatchers
│   │   ├── finance/                 # Burn, runway, and financial analytics
│   │   ├── security/                # Audit event logging
│   │   └── crypto.ts, rate-limit.ts, readiness.ts, validation.ts
│   └── types/                       # TypeScript domain interfaces
├── tests/
│   ├── unit/                        # Vitest unit, security & API route tests
│   ├── components/                  # React Testing Library & accessibility tests
│   └── e2e/                         # Playwright smoke tests
├── docker-compose.yml               # Local PostgreSQL 16 service
└── .env.example                     # Environment variable template
```

</details>

---

## ⚡ Getting Started

### Prerequisites
- **Node.js** 18.18+ (20+ recommended)
- **PostgreSQL 16** (or **Docker** for `docker-compose.yml`)

### 1. Install & Configure Environment

```bash
git clone <your-repo-url>
cd AI_CoFounder
npm install
cp .env.example .env.local
```

<details>
<summary><b>Environment variables reference (<code>.env.local</code>)</b></summary>

```env
# PostgreSQL (matches docker-compose.yml)
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_cofounder?schema=public"

# NextAuth v5 (generate with: npx auth secret)
AUTH_SECRET="your-auth-secret"
AUTH_TRUST_HOST="true"

# Optional OAuth Providers
AUTH_GOOGLE_ID=""
AUTH_GOOGLE_SECRET=""
AUTH_GITHUB_ID=""
AUTH_GITHUB_SECRET=""

# Optional LLM Providers (Demo Mode falls back to local_heuristic if unset)
GEMINI_API_KEY=""
OPENAI_API_KEY=""
ANTHROPIC_API_KEY=""

# Optional Upstash Redis Rate Limiting (falls back to Postgres / in-memory)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# AES-256-GCM encryption key for integration secrets (32-byte base64 or 64-char hex)
ENCRYPTION_KEY=""

# Shared secret for /api/cron/run and /api/cron/routines
CRON_SECRET=""
```

</details>

### 2. Start Database & Launch App

```bash
docker compose up -d
npm run db:generate
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## 🛠️ Scripts & API Reference

<details>
<summary><b>Available NPM Scripts</b></summary>

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production Next.js bundle |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint checks |
| `npm test` | Run Vitest unit & component tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright E2E smoke tests |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:migrate` | Deploy Prisma migrations |

</details>

<details>
<summary><b>Core API Endpoints</b></summary>

- `GET /api/health` — Service health & timestamp check
- `GET /api/ai/status` — Configured LLM provider availability (`google`, `openai`, `anthropic`)
- `POST /api/chat` — Demo/legacy workspace chat with streaming & `local_heuristic` fallback
- `POST /api/ai/chat` — Authenticated streaming AI co-founder chat with tool-calling (`createTask`, `saveMemory`, `queueApprovalAction`)
- `GET/POST /api/workspaces` & `POST /api/workspaces/import` — Workspace management & browser-demo import
- `GET /api/workspaces/[workspaceId]/dashboard` — Aggregated startup health, tasks, milestones, executions, and alerts
- `POST /api/workspaces/[workspaceId]/agents/[agentId]/run` & `POST .../agents/orchestrate` — Single-agent and multi-agent execution
- `GET /api/workspaces/[workspaceId]/skills` & `POST .../skills/[skillId]/run` — Platform skill discovery & execution
- `GET/POST/PATCH/DELETE /api/workspaces/[workspaceId]/approvals` — Human-in-the-loop action review & channel dispatch
- `POST /api/cron/run` & `POST /api/cron/routines` — Bearer-authenticated (`CRON_SECRET`) scheduled routine & briefing triggers

</details>

---

## 🎨 Design System

CoFounder.AI uses an **Editorial Obsidian-Gold** visual system (`tailwind.config.ts`, `src/app/globals.css`):

| Swatch | Token | Hex | Purpose |
| :---: | :--- | :--- | :--- |
| ![#0d0d0b](https://img.shields.io/badge/%20-0d0d0b?style=flat-square) | **Obsidian Canvas** | `#0d0d0b` / `#090907` | Root canvas and deep inset surfaces |
| ![#141410](https://img.shields.io/badge/%20-141410?style=flat-square) | **Obsidian Surface** | `#141410` / `#1a1a15` | Elevated cards, drawers, and command palette |
| ![#c9a84c](https://img.shields.io/badge/%20-c9a84c?style=flat-square) | **Brushed Gold** | `#c9a84c` / `#e8c97a` | Primary accents, active borders, readiness highlights |
| ![#fbf7ef](https://img.shields.io/badge/%20-fbf7ef?style=flat-square) | **Ivory Typography** | `#fbf7ef` / `#f5f0e8` | Editorial headings (`Cormorant Garamond`) & body (`Instrument Sans`) |
| ![#928a79](https://img.shields.io/badge/%20-928a79?style=flat-square) | **Muted Stone** | `#928a79` | Secondary labels & `JetBrains Mono` telemetry |

---

## 📄 License

Private repository (`"private": true` in `package.json`). No standalone `LICENSE` file is currently included.
