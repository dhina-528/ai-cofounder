<div align="center">

  <img src="./public/images/logo.svg" alt="AI Co-Founder Logo" width="80" height="80" />

  # CoFounder.AI
  ### *From Raw Startup Hypothesis to Validated 90-Day Execution*

  <p align="center">
    <b>An AI executive partner and 6-agent specialist squad for solo founders, startups, and small businesses: strategic roadmapping, customer discovery, ruthless scope reduction, unit economics, and human-in-the-loop execution.</b>
  </p>

  <p align="center">
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js_15-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 15" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React_19-20232a?style=for-the-badge&logo=react&logoColor=61dafb" alt="React 19" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-007acc?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma_6-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma 6" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS_v3-38bdf8?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" /></a>
    <a href="https://sdk.vercel.ai/"><img src="https://img.shields.io/badge/Vercel_AI_SDK-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel AI SDK" /></a>
  </p>

  <br />

  <img src="./public/images/hero-dashboard.webp" alt="CoFounder.AI Dashboard Preview" width="100%" style="border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);" />

</div>

---

## The Problem & Vision

> **90% of early-stage ventures fail not from poor code, but from building things nobody wants, falling into scope creep, and losing execution discipline.**

Solo founders juggle strategy, customer discovery, product architecture, growth, finance, and compliance at once. **CoFounder.AI** pairs a persistent AI co-founder with a coordinated 6-agent specialist squad that plans, prioritizes, challenges assumptions, drafts deliverables, tracks runway, and queues external actions for founder approval.

---

## Architecture Overview

```text
                ┌───────────────────────────────────────────────────────────┐
                │            Founder Intake, AI-Clone & Org Memory          │
                └─────────────────────────────┬─────────────────────────────┘
                                              │
                                              ▼
                ┌───────────────────────────────────────────────────────────┐
                │          Dynamic 90-Day Execution & Health Engine         │
                │   5-Pillar Readiness · Runway Diagnosis · Task Graph      │
                └─────────────────────────────┬─────────────────────────────┘
                                              │
       ┌──────────────┬──────────────┬────────┴───────┬──────────────┬──────────────┐
       ▼              ▼              ▼                ▼              ▼              ▼
  ⚡ ALEX         🔍 SCOUT       🚀 PULSE         🛠️ NEXUS       💰 FINN        ⚖️ LEGALIS
  Strategy &      Discovery &    Marketing &      Product &      Finance &      Legal &
  Operations      Research       Growth           Architecture   Runway         Compliance
       │              │              │                │              │              │
       └──────────────┴──────────────┴────────┬───────┴──────────────┴──────────────┘
                                              │
                                              ▼
                ┌───────────────────────────────────────────────────────────┐
                │     Artifacts Vault · HITL Approval Queue · Automations   │
                │   Markdown PRDs · Telegram/Discord/Email · Usage Ledger   │
                └───────────────────────────────────────────────────────────┘
```

---

## Key Capabilities

### 1. Dual-Mode Operation: Instant Demo & Full-Stack Persistence
- **Demo Mode**: Explore `/dashboard`, `/planner`, `/agents`, `/artifacts`, `/knowledge`, and `/chat` immediately using browser `localStorage` (`ai_cofounder_data_v2`) and deterministic `local_heuristic` responses—no database or API keys required.
- **Authenticated Workspace Mode**: Sign in via Credentials, Google, or GitHub (`NextAuth v5` + `PrismaAdapter`) to persist multi-workspace state in PostgreSQL, run live multi-provider AI workflows, meter token usage, and import any prior browser demo workspace via `/api/workspaces/import`.

### 2. The 6-Agent Executive Squad & Orchestration
Each specialist agent has a dedicated persona, permission scope, model tier, and standing routines:

| Agent | Key | Role | Core Focus |
| :--- | :--- | :--- | :--- |
| **⚡ ALEX** | `ALEX` | Chief Strategy & Operations Officer | Daily founder briefings, 90-day milestones, blocker triage, multi-agent coordination |
| **🔍 SCOUT** | `SCOUT` | Market Research & Customer Discovery Lead | Mom Test scripts, competitor intelligence, validation experiments |
| **🚀 PULSE** | `PULSE` | Marketing & Growth Strategist | Positioning, GTM campaigns, cold outreach, launch playbooks *(external sends require HITL approval)* |
| **🛠️ NEXUS** | `NEXUS` | Product & Technology Architect | Ruthless MVP scope cuts, PRDs, RICE/ICE/MoSCoW prioritization |
| **💰 FINN** | `FINN` | Finance & Business Strategist | Burn rate, runway estimates, pricing tiers, unit economics |
| **⚖️ LEGALIS** | `LEGALIS` | Legal & Compliance Research Specialist | Compliance checklists, ToS/Privacy drafts *(with mandatory non-legal-advice disclaimer)* |

- **Multi-Agent Orchestration**: Run sequential collaborative workflows across selected agents (`POST /api/workspaces/[workspaceId]/agents/orchestrate`) that synthesize findings into a proposed `Decision` and generated `Artifact`s.
- **Platform Skills & Legacy Catalog**: Execute 10 structured skills (`business-plan`, `pitch-deck-outline`, `competitor-report`, `customer-interview-script`, `landing-page-brief`, `investor-outreach-email`, `pricing-comparison`, `mvp-specification`, `marketing-calendar`, `weekly-startup-report`) plus 6 catalog skills directly into the Artifacts Vault.

### 3. Command Center, 90-Day Roadmap & Readiness Scoring
- **5-Pillar Evidence Readiness** (`src/lib/readiness.ts`): Scores Mom-Test Discovery, MVP Core Loop, Waitlist & Outbound, Revenue/Proof Artifacts, and Sprint Discipline (`0–100`).
- **Runway & Default-Alive Unit Economics** (`RunwayCard`): Calculates net monthly burn, estimated runway months, and breakeven horizon from cash on hand, burn, MRR, and MoM growth.
- **90-Day Milestone Planner**: Tracks Month 1–3 phases, task dependencies (`TaskDependency`) with cycle detection, blocker impact analysis, and adaptive rescheduling (`/api/workspaces/[workspaceId]/planner/reschedule`).

### 4. Ten Integrated Business Operations Modules
Navigate across all working rooms via the sidebar or **`⌘K` / `Ctrl+K` Command Palette**:

| Module | Route | Purpose |
| :--- | :--- | :--- |
| **Overview** | `/dashboard` | Mission control, 5-pillar readiness, runway card, blockers, SWOT intelligence |
| **Execution Roadmap** | `/planner` | 90-day milestones, task board, dependency graph, adaptive rescheduling |
| **Autonomous Agents** | `/agents` | Virtual office, agent roster, skills library, terminal, decision feed, HITL approvals, specialist studio |
| **Deliverables Hub** | `/artifacts` | Filterable Markdown/checklist/JSON/SVG artifacts with safe rendering & export |
| **AI-Clone & Org** | `/knowledge` | Founder decision principles, veto rules, org KB, memory entries, channel settings |
| **AI Co-Founder Chat** | `/chat` | Streaming multi-agent chat with tool calls (`createTask`, `saveMemory`, `queueApprovalAction`) |
| **Intelligence** | `/intelligence` | Structured SWOT, market positioning, competitor intel, and risk/opportunity matrices |
| **Product Studio** | `/product` | Feature backlog scored with RICE, ICE, and MoSCoW frameworks |
| **Finance & Runway** | `/finance` | Income/expense ledger, recurring items, budgets, burn & runway analytics |
| **CRM & Feedback** | `/crm` | Lead pipeline (`NEW` → `WON`/`LOST`) and customer interview/feedback log |
| **Growth & Fundraise** | `/growth` | Marketing campaigns, pre/post-launch checklists, and investor CRM |
| **Decisions Log** | `/decisions` | Proposed/approved/rejected strategic decisions with evidence & outcome tracking |
| **HITL Approvals** | `/approvals` | Human-in-the-loop review queue for outbound Telegram, Discord, Email, and schedule actions |
| **Automations** | `/automations` | Scheduled agent routines, daily briefings, and proactive overdue/blocker alerts |
| **Integrations** | `/integrations` | AES-256-GCM encrypted credentials for Telegram, Discord, Email (Resend), GitHub, Slack, Notion, Calendar |
| **Reports & Cost** | `/reports` | Execution metrics, agent success rates, CRM conversion, and LLM token/USD usage metering |

---

## Tech Stack & AI Infrastructure

- **Framework**: [Next.js 15](https://nextjs.org/) (App Router, Route Handlers, Middleware) & [React 19](https://react.dev/)
- **Language**: [TypeScript 5](https://www.typescriptlang.org/) (`strict: true`)
- **Database & ORM**: [PostgreSQL 16](https://www.postgresql.org/) & [Prisma 6](https://www.prisma.io/)
- **Authentication**: [NextAuth v5](https://authjs.dev/) (`@auth/prisma-adapter`, JWT sessions, Credentials + Google/GitHub OAuth, workspace RBAC: `OWNER` / `EDITOR` / `VIEWER`)
- **AI SDK & Routing**: [Vercel AI SDK](https://sdk.vercel.ai/) (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`)
  - Task-tier routing across Google Gemini (`gemini-2.5-flash`, `gemini-2.5-pro`), OpenAI (`gpt-4o-mini`, `gpt-4o`), and Anthropic (`claude-3-5-haiku-latest`, `claude-3-7-sonnet-latest`).
  - Automatic cross-provider failover, Zod-validated structured outputs, token/cost tracking (`UsageRecord`), and `local_heuristic` fallback.
- **Security & Reliability**:
  - AES-256-GCM secret encryption (`src/lib/crypto.ts`) for stored integration tokens/webhooks.
  - Pluggable rate limiting (`src/lib/rate-limit.ts`): Upstash Redis REST sliding window → PostgreSQL transaction → in-memory fallback.
  - CSP & security headers (`next.config.ts` & `src/middleware.ts`), `AuditEvent` trail, and `<workspace_context>` prompt-injection delimiters.
- **Testing**: [Vitest](https://vitest.dev/) + Testing Library (unit & component) and [Playwright](https://playwright.dev/) (E2E).

---

## Project Structure

```text
AI_CoFounder/
├── prisma/
│   ├── schema.prisma                # Full multi-tenant schema (users, workspaces, agents, CRM, finance, etc.)
│   └── migrations/                  # 0001_init, 0002_phase2_dependencies, 0003_unified_platform
├── public/images/                   # Brand logo, hero dashboard preview, ambient assets
├── src/
│   ├── auth.ts                      # NextAuth v5 configuration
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
│   ├── unit/                        # Vitest unit & API route tests
│   ├── components/                  # React Testing Library & accessibility tests
│   └── e2e/                         # Playwright smoke tests
├── docker-compose.yml               # Local PostgreSQL 16 service
└── .env.example                     # Environment variable template
```

---

## Getting Started

### Prerequisites
- **Node.js** 18.18+ (20+ recommended)
- **PostgreSQL 16** (or **Docker** to run `docker-compose.yml`)

### 1. Install Dependencies

```bash
git clone <your-repo-url>
cd AI_CoFounder
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env.local` and populate the required values:

```bash
cp .env.example .env.local
```

Key variables in `.env.local`:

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

# Optional LLM Providers (server falls back to local_heuristic in demo mode if unset)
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

### 3. Start Database & Run Migrations

```bash
docker compose up -d
npm run db:generate
npm run db:migrate
```

### 4. Launch Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Available Scripts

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

---

## Core API Endpoints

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

---

## Design System

CoFounder.AI uses an **Editorial Obsidian-Gold** visual system (`tailwind.config.ts`, `src/app/globals.css`):

| Token | Value | Purpose |
| :--- | :--- | :--- |
| **Obsidian Canvas** | `#0d0d0b` / `#090907` | Root canvas and deep inset surfaces |
| **Obsidian Surface** | `#141410` / `#1a1a15` | Elevated cards, drawers, and command palette |
| **Brushed Gold** | `#c9a84c` / `#e8c97a` | Primary accents, active borders, readiness highlights |
| **Ivory Typography** | `#fbf7ef` / `#f5f0e8` / `#928a79` | Headlines, body text, and muted metadata |
| **Font Stack** | `Cormorant Garamond`, `Instrument Sans`, `JetBrains Mono` | Editorial display headings, UI copy, and telemetry |

---

## License

Private repository (`"private": true` in `package.json`). No standalone `LICENSE` file is currently included.
