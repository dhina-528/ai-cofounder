<div align="center">

  <img src="./public/images/logo.svg" alt="CoFounder.AI Obsidian-Gold Chamfered Monolith Logo" width="84" height="84" />

  # CoFounder.AI
  ### *From Raw Startup Hypothesis to Validated 90-Day Execution*

  <p align="center">
    <b>An AI executive partner and 6-agent specialist squad for solo founders, startups, and small businesses: tailored startup intake, live project monitoring, voice-enabled multi-agent chat, unit economics, and human-in-the-loop execution.</b>
  </p>

  <p align="center">
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js_15-0d0d0b?style=for-the-badge&logo=next.js&logoColor=e8c97a" alt="Next.js 15" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React_19-141410?style=for-the-badge&logo=react&logoColor=61dafb" alt="React 19" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript_5-141410?style=for-the-badge&logo=typescript&logoColor=3178c6" alt="TypeScript 5" /></a>
    <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma_6-141410?style=for-the-badge&logo=prisma&logoColor=c9a84c" alt="Prisma 6" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS_v3-141410?style=for-the-badge&logo=tailwind-css&logoColor=38bdf8" alt="Tailwind CSS" /></a>
    <a href="https://sdk.vercel.ai/"><img src="https://img.shields.io/badge/Vercel_AI_SDK_7-0d0d0b?style=for-the-badge&logo=vercel&logoColor=fbf7ef" alt="Vercel AI SDK 7" /></a>
  </p>

  <p align="center">
    <a href="#-architecture--persistence-modes">Architecture</a> •
    <a href="#-startup-intake--live-project-monitoring">Intake &amp; Monitoring</a> •
    <a href="#-voice-input-stt--gemini-neural-tts">Voice STT &amp; TTS</a> •
    <a href="#-the-6-agent-executive-squad">6-Agent Squad</a> •
    <a href="#-routes--api-reference">Routes &amp; API</a> •
    <a href="#-design-system--typography">Design System</a> •
    <a href="#-getting-started">Getting Started</a>
  </p>

  <br />

  <img src="./public/images/hero-dashboard.webp" alt="CoFounder.AI Obsidian-Gold Dashboard Preview" width="100%" />

</div>

---

## 💡 The Problem & Vision

> **90% of early-stage ventures fail not from poor code, but from building things nobody wants, falling into scope creep, and losing execution discipline.**

Solo founders juggle strategy, customer discovery, product architecture, growth, finance, and compliance at once. **CoFounder.AI** pairs a persistent AI co-founder with a coordinated 6-agent specialist squad that structures a 90-day plan, monitors live project telemetry, speaks and listens in multi-agent consultations, tracks runway, and queues external actions for founder approval.

> [!TIP]
> **Two Ways to Run:** Explore **Demo Mode** immediately in your browser (`localStorage` + `local_heuristic` fallback, zero setup) or sign in for **Full-Stack Mode** (PostgreSQL 16 + Prisma 6 + NextAuth v5 + multi-provider AI + AES-256-GCM encrypted integrations). Authenticated users can import browser demo state directly into PostgreSQL via `POST /api/workspaces/import`.

---

## 🏛️ Architecture & Persistence Modes

```mermaid
flowchart TB
    subgraph Intake["1 · Founder Intake, Context & Telemetry"]
        direction LR
        A1["4-Step Onboarding<br/>(/onboarding)"]
        A2["AI-Clone Rules &<br/>Org Knowledge"]
        A3["SSRF-Safe Live Monitor<br/>(Web · GitHub · Health)"]
    end

    subgraph Engine["2 · Execution & Readiness Engine"]
        direction LR
        E1["90-Day Milestone Planner<br/>(Acyclic Task DAG)"]
        E2["5-Pillar Evidence<br/>Readiness (0–100)"]
        E3["Runway & Default-Alive<br/>Unit Economics"]
    end

    subgraph Squad["3 · 6-Agent Executive Squad & Voice"]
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
    Outputs -.->|"Memory & Decisions"| Intake

    style Intake fill:#141410,stroke:#c9a84c,color:#fbf7ef
    style Engine fill:#141410,stroke:#c9a84c,color:#fbf7ef
    style Squad fill:#1a1a15,stroke:#e8c97a,color:#fbf7ef
    style Outputs fill:#141410,stroke:#c9a84c,color:#fbf7ef
```

### Dual Persistence & Auth Architecture
- **Demo Mode (`src/middleware.ts`, `src/context/StartupContext.tsx`)**: Core workspace routes (`/` landing page, `/dashboard`, `/planner`, `/agents`, `/artifacts`, `/knowledge`, `/chat`, `/onboarding`) run immediately without login using `localStorage` (`ai_cofounder_data_v2`) and `local_heuristic` synthesis.
- **Full-Stack Mode (`src/auth.ts`, `prisma/schema.prisma`)**: NextAuth v5 (`Credentials`, plus optional `Google` and `GitHub` OAuth via `@auth/prisma-adapter`) backed by PostgreSQL 16 and Prisma 6 (`0001_init`, `0002_phase2_dependencies`, `0003_unified_platform`), workspace RBAC (`OWNER`, `EDITOR`, `VIEWER`), `UsageRecord` token/cost tracking, and `AuditEvent` logging.

---

## 🧭 Startup Intake & Live Project Monitoring

### 1. 4-Step Startup Intake & Tailored Plan Synthesis
- **Wizard (`src/app/onboarding/page.tsx`)**: Captures venture thesis, market/stage/business model, founder profile/bandwidth/90-day goal, plus optional project URLs (`websiteUrl`, `githubRepoUrl`, `demoUrl`, `docsUrl`, `monitoringHealthEndpoint`) and a GitHub access token.
- **Live AI Preview (`POST /api/onboarding/analyze` → `src/lib/ai/startup-analyzer.ts`)**: `analyzeStartupAndTailorPlan` generates a Zod-validated executive diagnosis, calibrated readiness score (clamped `15–85`), 3 milestones, 6–8 tasks with acyclic `dependsOnTempIds`, blockers, org knowledge, and competitor hypotheses—falling back seamlessly to `buildHeuristicStartupAnalysis` (`local_heuristic`) when no LLM key is configured.
- **Workspace Persistence (`POST /api/workspaces/[workspaceId]/onboarding`)**: Replaces starter plans atomically, updates agent system prompts with startup context, and persists non-secret onboarding data.

### 2. Encrypted Credentials & Secret Hygiene
- **Secret Stripping (`src/lib/workspace-serializer.ts`)**: `stripSecretsFromOnboardingData` removes `githubAccessToken`, `monitoringApiKey`, `hasGithubAccessToken`, and `hasMonitoringApiKey` before storing `Workspace.onboardingData`.
- **AES-256-GCM at Rest (`src/lib/crypto.ts`)**: Monitoring credentials are encrypted with `ENCRYPTION_KEY` and persisted on `Integration(provider: "GITHUB")` (`encryptedSecret` for the GitHub PAT and `configJson.monitoringApiKeyEncrypted` for the health-endpoint bearer key). Only boolean availability flags (`hasGithubAccessToken`, `hasMonitoringApiKey`) are serialized back to the browser.

### 3. SSRF-Safe Live Project Monitor & AI Context Injection
- **Dashboard Card & API (`src/components/dashboard/ProjectMonitorCard.tsx`, `GET/POST /api/workspaces/[workspaceId]/monitor`)**: Lets founders configure project URLs, monitoring cadence (`manual`, `daily`, `realtime`), and encrypted credentials, then trigger live checks and inspect website latency/title, GitHub open issues/latest commit, and health-endpoint telemetry.
- **SSRF-Safe Probe Engine (`src/lib/monitoring/project-monitor.ts`)**: `runProjectMonitor` executes concurrent 6.5s-timeout checks (`MONITOR_TIMEOUT_MS = 6500`) using `parseGithubRepoSlug` and `sanitizeExternalUrl` (blocking non-HTTP/HTTPS schemes, `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, `.local`, `.internal`, RFC1918 private ranges, and cloud metadata `169.254.0.0/16`).
- **Snapshots, Alerts & Context Injection**:
  - `POST /api/workspaces/[workspaceId]/monitor` persists snapshots into `StartupProfile.healthBreakdownJson`, logs `Memory(category: EXECUTION, sourceType: "project_monitor")`, and creates `Notification(type: "project_monitor_alert")` when `overallStatus === "degraded"`.
  - `retrieveWorkspaceContext` (`src/lib/ai/context.ts`) injects project URLs and the latest `monitoringSnapshot` summary into AI prompts wrapped with `sanitizeUntrustedText`, alongside project link awareness in `src/lib/ai/startup-analyzer.ts`.

---

## 🎙️ Voice Input (STT) & Gemini Neural TTS

CoFounder.AI supports hands-free founder consultations in `src/components/chat/ChatWindow.tsx` and `src/components/chat/ChatMessage.tsx`:

- **Voice Input (STT)**: Browser `SpeechRecognition` / `webkitSpeechRecognition` microphone toggle streams speech transcripts directly into the chat composer.
- **Gemini Neural TTS (`src/lib/ai/voice.ts`, `POST /api/ai/tts`)**:
  - Per-agent voice personas via `AGENT_VOICE_MAP`:
    - `vanguard-strategy` (Alex Vanguard) → **`Charon`** (*Executive Baritone*)
    - `scout-validation` (Scout) → **`Kore`** (*Analytical & Crisp*)
    - `pulse-growth` (Pulse) → **`Puck`** (*Energetic Outbound*)
    - `nexus-product` (Nexus) → **`Orus`** (*Architect Steady*)
    - `finn-finance` (FINN) → **`Fenrir`** (*CFO Measured*)
    - `legalis-ops` (LEGALIS) → **`Aoede`** (*Counsel Clear*)
  - `src/app/api/ai/tts/route.ts` (rate-limited to 30 req/min) strips Markdown with `stripMarkdownForSpeech` (max 1,400 chars), calls **`gemini-2.5-flash-preview-tts`** (`responseModalities: ["AUDIO"]`), and wraps raw 24 kHz 16-bit mono PCM (`pcm16ToWavBuffer`) in a 44-byte RIFF/WAV header (`audio/wav`).
  - **Graceful Fallback**: If `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY` is unset or Gemini fails, `/api/ai/tts` returns `mode: "browser_tts"` and `ChatWindow.tsx` falls back to `window.speechSynthesis`.
- **Chat Controls & CSP Headers**:
  - `Listen` / `Stop` per-message controls, `Auto-Voice` toggle, active voice persona badge, and `URL.createObjectURL` Blob URL playback with automatic revocation on end/error/unmount.
  - `next.config.ts` permits `media-src 'self' data: blob:` in `Content-Security-Policy` and sets `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.

---

## 👥 The 6-Agent Executive Squad

Defined in `src/lib/agents/defaults.ts` (server `AgentConfig` seeds) and `src/lib/agent-data.ts` (workspace client defaults), each specialist runs with dedicated prompts, model tiers, and standing routines:

| Agent | Key / Slug | Role | Core Focus & Governance |
| :--- | :--- | :--- | :--- |
| **⚡ Alex Vanguard** | `ALEX` (`vanguard-strategy`) | Chief Strategy & Operations Officer | Daily briefings, 90-day milestones, blocker triage, multi-agent orchestration |
| **🔍 Scout** | `SCOUT` (`scout-validation`) | Market Research & Customer Discovery Lead | Mom Test scripts, competitor intelligence, validation experiments without fabricated stats |
| **🚀 Pulse** | `PULSE` (`pulse-growth`) | Marketing & Growth Strategist | Positioning, GTM campaigns, cold outreach *(external sends require HITL approval)* |
| **🛠️ Nexus** | `NEXUS` (`nexus-product`) | Product & Technology Architect | Ruthless MVP scope cuts, PRDs, RICE/ICE/MoSCoW prioritization |
| **💰 FINN** | `FINN` (`finn-finance`) | Finance & Business Strategist | Burn rate, runway estimates, pricing tiers, unit economics |
| **⚖️ LEGALIS** | `LEGALIS` (`legalis-legal`) | Legal & Compliance Research Specialist | Compliance checklists, ToS/Privacy drafts *(mandatory non-legal-advice disclaimer)* |

### Multi-Agent Orchestration & Skills
- **Sequential Orchestration (`POST /api/workspaces/[workspaceId]/agents/orchestrate`, `src/lib/agents/orchestrator.ts`)**: Chains selected agents (default `ALEX → SCOUT → NEXUS → FINN → PULSE`) so each specialist builds on prior findings and proposes a `Decision`.
- **10 Platform Skills (`SKILL_REGISTRY` in `src/lib/skills/registry.ts`)**: `business-plan`, `pitch-deck-outline`, `competitor-report`, `customer-interview-script`, `landing-page-brief`, `investor-outreach-email`, `pricing-comparison`, `mvp-specification`, `marketing-calendar`, and `weekly-startup-report` — alongside 6 legacy skills in `skillCatalog` (`src/lib/skills/index.ts`).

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

- **Evidence Readiness & Runway (`src/lib/readiness.ts`, `src/lib/finance/analytics.ts`)**: Computes 5-pillar readiness scores (`Early Hypothesis` → `Investor Ready`), net monthly burn, runway months, and Default-Alive breakeven simulation while separating recorded actuals from estimates.
- **Adaptive 90-Day Planner (`src/lib/ai/adaptive-planner.ts`, `POST /api/workspaces/[workspaceId]/planner/reschedule`)**: Tracks Month 1–3 milestones, `TaskDependency` links with cycle detection, and adaptive rescheduling around blockers.

---

## 🗺️ Routes & API Reference

### Verified Application Routes (20 Pages)

| Entry & Intake (4) | Core Workspace Rooms (8) | Business Operations & Governance (8) |
| :--- | :--- | :--- |
| `/` — Editorial Obsidian-Gold landing page | `/dashboard` — Mission control, readiness, live monitor, runway | `/intelligence` — SWOT, positioning, competitor & risk matrix |
| `/login` — Sign-in (Credentials, Google, GitHub) | `/planner` — 90-day roadmap, task dependencies, rescheduling | `/product` — Feature backlog with RICE, ICE & MoSCoW scoring |
| `/register` — Founder registration | `/agents` — Virtual office, roster, skills, terminal, studio | `/finance` — Income/expense ledger, budgets & burn analytics |
| `/onboarding` — 4-step startup intake & plan synthesizer | `/artifacts` — Markdown/JSON/checklist deliverables vault | `/crm` — Lead pipeline (`NEW` → `WON`) & customer feedback |
| | `/knowledge` — AI-Clone rules, org KB, memory entries | `/growth` — Campaigns, launch checklists & investor CRM |
| | `/chat` — Voice-enabled multi-agent chat & Neural TTS | `/decisions` — Decision intelligence log & outcome tracking |
| | | `/approvals` — Human-in-the-loop review for external actions |
| | | `/automations` — Scheduled routines, briefings & alerts |
| | | `/integrations` — Encrypted Telegram, Discord, Email & app configs |
| | | `/reports` — Execution metrics, CRM conversion & AI cost usage |

> *Navigate any workspace module via the sidebar or the **`⌘K` / `Ctrl+K`** Command Palette. (Total: 4 entry routes + 16 `(workspace)` routes = 20 page routes.)*

<details>
<summary><b>Verified API Endpoints (<code>src/app/api/</code>)</b></summary>

- **System, Auth, Onboarding & AI**:
  - `GET /api/health` — Service health & timestamp check
  - `GET /api/ai/status` — Configured LLM provider availability (`google`, `openai`, `anthropic`)
  - `POST /api/ai/chat` — Authenticated streaming AI co-founder chat with tool-calling (`createTask`, `saveMemory`, `queueApprovalAction`)
  - `POST /api/ai/tts` — Gemini Neural TTS (`gemini-2.5-flash-preview-tts` PCM16-to-WAV) with `browser_tts` fallback
  - `POST /api/chat` — Demo/legacy workspace chat with `local_heuristic` fallback
  - `POST /api/onboarding/analyze` — Live AI onboarding diagnostic & 90-day plan preview
  - `GET/POST /api/auth/[...nextauth]` & `POST /api/auth/register` — NextAuth v5 handlers & registration
  - `POST /api/cron/run` & `POST /api/cron/routines` — Bearer-authenticated (`CRON_SECRET`) scheduled routine triggers
- **Workspaces & Sub-Resources**:
  - `GET/POST /api/workspaces` & `POST /api/workspaces/import` — Workspace management & browser-demo import
  - `GET/PATCH/DELETE /api/workspaces/[workspaceId]` — Workspace state, AI-Clone, Org Knowledge, and channel config updates
  - `GET /api/workspaces/[workspaceId]/dashboard` — Aggregated startup health, tasks, milestones, executions, and alerts
  - `GET/POST /api/workspaces/[workspaceId]/onboarding` — Startup & founder profile retrieval and onboarding persistence
  - `GET/POST /api/workspaces/[workspaceId]/monitor` — Live website/GitHub/health-endpoint checks & encrypted monitoring keys
  - `GET/DELETE /api/workspaces/[workspaceId]/chat` & `GET /api/workspaces/[workspaceId]/conversations` — Workspace chat threads & history (messages posted via `POST /api/ai/chat` or `POST /api/chat`)
  - `roadmap`, `milestones`, `planner/reschedule`, `tasks`, `tasks/[taskId]`, `tasks/dependencies`, `blockers`, `blockers/[blockerId]`
  - `agents`, `agents/[agentId]`, `agents/[agentId]/run`, `agents/execute`, `agents/orchestrate`
  - `skills`, `skills/[skillId]/run`, `artifacts`, `artifacts/[artifactId]`
  - `approvals` (`GET`/`POST`/`PATCH`), `pending-actions`, `pending-actions/[actionId]`, `decisions`
  - `intelligence`, `intelligence/plan`, `product`, `finance`, `crm`, `growth`, `knowledge`, `automations`, `integrations`, `integrations/test`, `notifications`, `reports`

</details>

---

## 🔐 AI Routing & Security

```mermaid
sequenceDiagram
    autonumber
    actor Founder
    participant API as Next.js Route Handler
    participant RL as Rate Limiter (Upstash / Postgres)
    participant Router as AI SDK Task-Tier Router
    participant DB as PostgreSQL (Prisma)

    Founder->>API: Request (Chat / Agent / Skill / Monitor)
    API->>RL: Check user/IP sliding window
    RL-->>API: Allowed
    API->>DB: Verify RBAC (OWNER/EDITOR/VIEWER) & load context
    Note over API,Router: Untrusted data sanitized (sanitizeUntrustedText)
    API->>Router: Task-tier call (Google → OpenAI → Anthropic)
    Router-->>API: Streamed text, audio WAV, or Zod-validated JSON
    API->>DB: Record UsageRecord (tokens & USD) + AuditEvent
    API-->>Founder: Response (or local_heuristic in Demo Mode)
```

### Task-Tier Model Routing (`src/lib/ai/providers.ts`)
`TASK_MODEL_ROUTING` routes by task tier across configured providers (with Google fallback candidates `gemini-3.5-flash-lite` and `gemini-3-flash-preview`, plus default overrides via `AI_GOOGLE_MODEL`, `AI_OPENAI_MODEL`, and `AI_ANTHROPIC_MODEL`):

| Provider | `chat` / `summarization` | `research` / `creative` | `strategic` / `analytical` |
| :--- | :--- | :--- | :--- |
| **Google Gemini** | `gemini-2.5-flash` | `gemini-2.5-flash` | `gemini-2.5-pro` |
| **OpenAI** | `gpt-4o-mini` | `gpt-4o-mini` | `gpt-4o` |
| **Anthropic** | `claude-3-5-haiku-latest` | `claude-3-5-sonnet-latest` | `claude-3-7-sonnet-latest` |

- **Encryption & Security Headers**: Channel credentials and monitoring tokens use **AES-256-GCM** (`ENCRYPTION_KEY`, `src/lib/crypto.ts`). Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and CSP) are enforced in `next.config.ts` and `src/middleware.ts`.

---

## 🎨 Design System & Typography

CoFounder.AI uses a bespoke **Obsidian-Gold** editorial design system (`public/images/logo.svg`, `src/components/ui/BrandLogo.tsx`, `tailwind.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`):

- **Brand Emblem (`BrandLogo.tsx`, `public/images/logo.svg`)**: A chamfered `#0D0D0B` monolith frame uniting the Ivory **Founder C-Vector** and Brushed-Gold **AI A-Fulcrum** around a central `#E8C97A` diamond node.
- **Typography (`src/app/layout.tsx`, `tailwind.config.ts`)**:
  - **Display (`--font-display`)**: `Bricolage Grotesque` (weights 400–800)
  - **Body (`--font-sans`)**: `Plus Jakarta Sans` (weights 400–700)
  - **Telemetry & Code (`--font-mono`)**: `JetBrains Mono` (weights 400–700)
- **Color Tokens**:

| Swatch | Token | Hex | Purpose |
| :---: | :--- | :--- | :--- |
| ![#0d0d0b](https://img.shields.io/badge/%20-0d0d0b?style=flat-square) | **Obsidian Canvas** | `#090907` / `#0d0d0b` | Root canvas and deep inset surfaces |
| ![#141410](https://img.shields.io/badge/%20-141410?style=flat-square) | **Obsidian Surface** | `#141410` / `#1a1a15` | Elevated cards, drawers, and command palette |
| ![#c9a84c](https://img.shields.io/badge/%20-c9a84c?style=flat-square) | **Brushed Gold** | `#c9a84c` / `#e8c97a` / `#7a6330` | Primary accents, active borders, readiness highlights |
| ![#fbf7ef](https://img.shields.io/badge/%20-fbf7ef?style=flat-square) | **Ivory Typography** | `#fbf7ef` / `#f5f0e8` / `#d4cfc4` | `Bricolage Grotesque` headlines & `Plus Jakarta Sans` copy |
| ![#928a79](https://img.shields.io/badge/%20-928a79?style=flat-square) | **Muted Stone** | `#928a79` | Secondary labels & `JetBrains Mono` telemetry |

### Design & Architecture References
- **Figma Design Library & Screens**: [figma.com/design/amhlluz8yOXMFwNpPl1js5](https://www.figma.com/design/amhlluz8yOXMFwNpPl1js5)
- **FigJam Architecture Board**: [figma.com/board/QsIXnQGAhr7jeH1rt9VyVJ](https://www.figma.com/board/QsIXnQGAhr7jeH1rt9VyVJ?utm_source=other&utm_content=edit_in_figjam&oai_id=&request_id=9fc9b130-fa82-4ef3-b6a3-2ca427505cf9&architecture=true)

---

## 📂 Project Structure

<details>
<summary><b>Click to expand verified repository layout</b></summary>

```text
AI_CoFounder/
├── prisma/
│   ├── schema.prisma                # Multi-tenant schema (users, workspaces, agents, CRM, finance, etc.)
│   └── migrations/                  # 0001_init, 0002_phase2_dependencies, 0003_unified_platform
├── public/images/
│   ├── logo.svg                     # Obsidian-Gold chamfered monolith brand logo
│   └── hero-dashboard.webp          # Obsidian-Gold /dashboard preview
├── src/
│   ├── auth.ts                      # NextAuth v5 configuration (Credentials, Google, GitHub)
│   ├── middleware.ts                # Public/Demo routing, auth redirect & security headers
│   ├── app/
│   │   ├── layout.tsx               # Bricolage Grotesque, Plus Jakarta Sans & JetBrains Mono setup
│   │   ├── globals.css              # Obsidian-Gold theme tokens & atelier surface styles
│   │   ├── page.tsx                 # Editorial Obsidian-Gold landing page
│   │   ├── login/ & register/       # Authentication pages
│   │   ├── onboarding/              # 4-step startup intake & 90-day plan synthesizer
│   │   ├── (workspace)/             # 16 authenticated/demo workspace routes
│   │   └── api/                     # Auth, AI chat/status/tts, cron, health, onboarding, workspace APIs
│   ├── components/                  # BrandLogo, ProjectMonitorCard, ChatWindow/Message, landing & UI
│   ├── context/StartupContext.tsx   # Client state provider + API / localStorage sync
│   ├── lib/
│   │   ├── ai/                      # providers, context, startup-analyzer, voice, adaptive-planner, memory
│   │   ├── agents/                  # 6-agent defaults, executor, multi-agent orchestrator
│   │   ├── monitoring/              # SSRF-safe live monitor (project-monitor.ts)
│   │   ├── skills/                  # 10 SKILL_REGISTRY skills + 6 legacy skillCatalog skills & executor
│   │   ├── channels/ & integrations/# Telegram, Discord, Email dispatchers
│   │   ├── finance/                 # Burn, runway, and financial analytics
│   │   ├── security/                # Audit event logging
│   │   └── crypto.ts, rate-limit.ts, readiness.ts, validation.ts, workspace-serializer.ts
│   └── types/                       # TypeScript domain interfaces
├── tests/
│   ├── unit/                        # Vitest unit, security & API route tests
│   ├── components/                  # React Testing Library & accessibility tests
│   └── e2e/                         # Playwright smoke tests
├── docker-compose.yml               # Local PostgreSQL 16 service
├── next.config.ts                   # CSP (media-src blob:) & Permissions-Policy headers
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
git clone https://github.com/dhina-528/ai-cofounder.git
cd ai-cofounder
npm install
cp .env.example .env.local
```

<details>
<summary><b>Verified Environment Variables (<code>.env.example</code> &amp; <code>src/</code>)</b></summary>

```env
# PostgreSQL (matches docker-compose.yml)
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_cofounder?schema=public"

# NextAuth v5 (generate with: npx auth secret)
AUTH_SECRET=""
AUTH_TRUST_HOST="true"

# Optional OAuth Providers
AUTH_GOOGLE_ID=""
AUTH_GOOGLE_SECRET=""
AUTH_GITHUB_ID=""
AUTH_GITHUB_SECRET=""

# Optional LLM & Neural Voice Providers (falls back to local_heuristic / browser_tts if unset)
GEMINI_API_KEY=""
GOOGLE_GENERATIVE_AI_API_KEY=""   # Alternative Google Gemini key env var
AI_GOOGLE_MODEL=""                # Optional override (default: gemini-2.5-flash)
OPENAI_API_KEY=""
AI_OPENAI_MODEL=""                # Optional override (default: gpt-4o-mini)
ANTHROPIC_API_KEY=""
AI_ANTHROPIC_MODEL=""             # Optional override (default: claude-3-5-haiku-latest)

# Optional Upstash Redis Rate Limiting (falls back to Postgres / in-memory)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# AES-256-GCM encryption key for integration & monitoring secrets (32-byte base64 or 64-char hex)
ENCRYPTION_KEY=""

# Shared secret for /api/cron/run and /api/cron/routines
CRON_SECRET=""

# Canonical public base URL for metadataBase in src/app/layout.tsx
NEXT_PUBLIC_APP_URL="http://localhost:3000"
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

## 🛠️ NPM Scripts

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

## 📄 License

Private repository (`"private": true` in `package.json`). No standalone `LICENSE` file is currently included.
