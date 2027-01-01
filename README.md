# CoFounder.AI

CoFounder.AI is an AI-assisted workspace for founders. It brings startup planning, specialist AI agents, project monitoring, business operations, and approval workflows into one application.

<p align="center">
  <img src="./public/images/logo.svg" alt="CoFounder.AI logo" width="72" height="72" />
</p>

![CoFounder.AI dashboard](./public/images/hero-dashboard.webp)

## Overview

The application supports two modes:

| Mode | Use it for | Data and services |
| --- | --- | --- |
| Demo | Exploring the core workspace locally | Browser storage and a built-in heuristic AI fallback |
| Full stack | Using accounts and server-persisted workspaces | PostgreSQL, Prisma, Auth.js, and optional AI and OAuth providers |

Core capabilities include:

- Startup onboarding, tailored 90-day plans, and an Obsidian-Gold 3D spatial workspace powered by GPU-composited depth primitives (`SpatialPerspectiveFrame` and `ParallaxDepthStack`)
- **5-Minute Launch Film & Interactive World (`#launch-film` & `/launch`)**: Streamed 1080p launch film (`/videos/launch-film.mp4`) with 5-act chapter markers, English WebVTT subtitles (`/videos/launch-film.vtt`), **Launch Story** manifesto (*Zero Equity · Zero Drama · All Execution*), and an optional **Genie 4 Interactive Live World** preview (`POST`/`DELETE /api/ai/genie-session`, `models/genie-4`). Use the shareable `/launch` cinema route with `?act=1..5` deep-links and `?tab=story|world` switching
- **Bring-Your-Own-Key (BYOK) AI**: Connect **Google Gemini**, **OpenAI**, or **Anthropic Claude** (`claude-haiku-4-5`, `claude-sonnet-4-5`, `claude-sonnet-4-6`) API keys (`/onboarding`, `/integrations`, `/knowledge`) stored strictly in browser `sessionStorage` in Demo Mode or encrypted with AES-256-GCM in PostgreSQL per workspace when signed in
- **Existing AI Project Importer** (`POST /api/ai/import-project`): Parse ChatGPT `conversations.json` exports, Markdown/notes, public websites/GitHub repos, and discovered OpenAI Assistants/Vector Stores/Files to auto-prefill onboarding or sync workspace knowledge & memory
- Milestones, task dependencies, blockers, and readiness tracking
- Six named 3D specialist assistants (**Anu**, **Kavin**, **Yazhini**, **Arjun**, **Nila**, **Tamizh**) for strategy, research, growth, product, finance, and legal research with sequential assignment animations and workspace takeover
- Pluggable vector memory retrieval (`gemini-embedding-001` / OpenAI / local deterministic fallback; optional Qdrant or Pinecone, in-memory fallback when unset), live multi-tab presence (`BroadcastChannel` + optional WebSocket endpoint), and AI chat with RAG context, browser speech recognition, and Gemini TTS voice
- Website, GitHub repository, and health-endpoint monitoring
- Finance, CRM, product, growth, knowledge, and reporting workspaces
- Human review and approval workflows for external actions

## Technology

- Next.js 15 and React 19
- TypeScript
- PostgreSQL and Prisma 6
- Auth.js (NextAuth.js v5)
- Vercel AI SDK with optional Google Gemini, OpenAI, and Anthropic providers
- Tailwind CSS
- Vitest, React Testing Library, and Playwright

## Quick start: demo mode

### Prerequisites

- Node.js 18.18 or later (Node.js 20+ recommended)

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Demo mode stores workspace data in the browser and uses the built-in `local_heuristic` AI fallback when no provider key is configured. A database and OAuth credentials are not required for this mode.

If PostgreSQL is unreachable during sign-in, registration, or an active workspace session, workspace and auth APIs return HTTP `503` (`DATABASE_UNAVAILABLE`) and `/login` offers **Live Demo Mode**, while signed-in workspaces automatically switch to **Offline Demo Fallback** mode (persisting edits to `localStorage` with a **Retry DB Sync** control in the sidebar and platform modules). Database connectivity can also be probed via `GET /api/health?check=db` (add `&strict=1` to return `503` when PostgreSQL is offline).

Browser demo data can be imported into an account through `POST /api/workspaces/import`.

## Full-stack setup

### Prerequisites

- Node.js 18.18 or later (Node.js 20+ recommended)
- PostgreSQL 16, or Docker to run the included database service

### 1. Install and configure

```bash
git clone https://github.com/dhina-528/ai-cofounder.git
cd ai-cofounder
npm install
cp .env.example .env.local
```

In Windows PowerShell, replace the last command with:

```powershell
Copy-Item .env.example .env.local
```

Set `DATABASE_URL` to your PostgreSQL database. Generate an `AUTH_SECRET` with:

```bash
npx auth secret
```

Add the generated value to `.env.local`. Credentials-based sign-in does not require OAuth; Google and GitHub sign-in are available when their provider credentials are configured.

### 2. Start PostgreSQL and run migrations

To use the included Docker Compose database:

```bash
docker compose up -d
```

If PostgreSQL is already running, skip that command and ensure `DATABASE_URL` points to it. Then generate the Prisma client, apply migrations, and start the app:

```bash
npm run db:generate
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configuration

`.env.example` contains the local database and authentication settings. The following variables configure optional integrations and deployment behavior:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for full-stack mode |
| `AUTH_SECRET` | Secret used by Auth.js |
| `AUTH_TRUST_HOST` | Trust the configured host when running behind a proxy |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Optional Google OAuth credentials |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | Optional GitHub OAuth credentials |
| `GOOGLE_GENERATIVE_AI_API_KEY` or `GEMINI_API_KEY` | Optional Gemini AI and voice features |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | Optional AI providers |
| `AI_GOOGLE_MODEL`, `AI_OPENAI_MODEL`, `AI_ANTHROPIC_MODEL` | Optional model overrides |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional Upstash rate limiting |
| `ENCRYPTION_KEY` | AES-256-GCM key for integration and monitoring secrets; use a 32-byte base64 or 64-character hexadecimal value |
| `CRON_SECRET` | Shared secret for scheduled routine API endpoints |
| `NEXT_PUBLIC_APP_URL` | Public application URL used for metadata |

AI provider keys and Redis are optional. Without an AI key, supported flows use the local heuristic fallback; without Upstash credentials, rate limiting falls back to the configured server-side storage mechanisms.

## Application areas

| Area | Routes | Purpose |
| --- | --- | --- |
| Entry and onboarding | `/`, `/launch`, `/login`, `/register`, `/onboarding` | Landing page, shareable launch cinema (`?act=1..5`, `?tab=story|world`), authentication, and startup intake |
| Planning and collaboration | `/dashboard`, `/planner`, `/agents`, `/chat`, `/knowledge`, `/artifacts` | Workspace overview, plans, agents, conversations, knowledge, and deliverables |
| Business operations | `/intelligence`, `/product`, `/finance`, `/crm`, `/growth`, `/decisions`, `/approvals`, `/automations`, `/integrations`, `/reports`, `/settings` | Research, operations, governance, reporting, profile, team roles, and projects |

Workspace modules are accessible from the application sidebar. Use `Ctrl+K` (or `⌘K` on macOS) to open the command palette.

## Security notes

- Workspace access is role-based (`OWNER`, `EDITOR`, and `VIEWER`), with owner-only guards on integration credentials, monitoring tokens, and starter-plan resets; security-relevant activity is recorded in audit events.
- Credentials sign-in enforces per-email rate limiting. Production mode requires `ENCRYPTION_KEY` to be a 64-character hex string or 32-byte base64 key.
- Persisted integration tokens, monitoring credentials, and workspace BYOK AI keys are encrypted with AES-256-GCM in PostgreSQL; Demo Mode BYOK keys stay strictly in browser `sessionStorage` and are never written to `localStorage` or returned in API responses.
- Both the project monitor and the project importer enforce DNS-pinned SSRF protection blocking private and local network addresses, and monitoring API keys require `https://`.
- External actions (and adaptive reschedule shifts affecting founder-approved milestones) are routed through human approval workflows in the unified `/approvals` inbox.
- Automated outbound dispatch is enabled for **Discord**, **Telegram**, and **Resend Email**; **GitHub** tokens support repository monitoring; **Slack**, **Notion**, and **Google Calendar** store encrypted configuration until OAuth/dispatch connectors are enabled.

## Known limitations

- Real-time collaboration uses multi-tab `BroadcastChannel` + `localStorage` presence (or an optional configured WebSocket server) without a bundled Yjs CRDT server.
- Local vector memory fallback uses an in-memory map (non-persistent across server restarts); configure `QDRANT_URL` or `PINECONE_INDEX_HOST`/`PINECONE_API_KEY` for persistent vector search.
- Inbound provider webhook endpoints and full OAuth connectors for Slack/Notion/Google Calendar are not yet enabled.
- Multi-agent orchestration currently runs sequentially (up to 6 agents) with transient retry rather than parallel DAG execution.
- Live PostgreSQL, external AI provider, and third-party channel dispatch calls require valid credentials and a running database/service instance to execute end-to-end.

Review the application configuration and deployment environment before exposing an instance publicly. Use unique production secrets and configure only the integrations required for your deployment.

## Development and tests

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit and component tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:migrate` | Apply deployed Prisma migrations |

Build the application before running `npm run test:e2e`. Playwright starts the production server on port `3100`. A `Dockerfile` and `.github/workflows/ci-cd.yml` workflow are also included for CI (`tsc --noEmit`, lint, Vitest, Next.js build, and Docker image build verification).

## Project structure

```text
prisma/                 Database schema and migrations
public/                 Static assets
src/
  app/                  Pages, layouts, and API route handlers
  components/           React components
  context/              Client-side workspace state
  lib/                  AI, agents, monitoring, security, and business logic
  types/                Shared TypeScript types
tests/
  unit/                 Unit and API tests
  components/           Component and accessibility tests
  e2e/                  Playwright browser tests
```

## License

This repository is marked private in `package.json` and does not include a standalone `LICENSE` file.
