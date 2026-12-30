---
name: cofounder-release-resilience
description: Verifies offline PostgreSQL resilience, public video streaming, Next.js 15 builds, Playwright E2E stability, and GitHub main releases for CoFounder.AI. Use when hardening API routes, adding public media assets, debugging localhost/E2E failures, or preparing a commit and push to main.
---

# CoFounder.AI Release & Resilience Runbook

## Instructions

### Step 1: Audit API Routes & Health Probes
- Wrap database-backed handlers with `withDatabaseGuard` from `src/lib/db-errors.ts` and preserve `401`/`403`/`409`.
- Confirm `GET /api/health` returns `200 ok` and `GET /api/health?check=db` reports `database: "connected" | "unavailable"` and `mode: "full-stack" | "demo-fallback"`.

### Step 2: Validate Public Media Delivery
- Confirm static directories under `public/` (e.g., `images/`, `videos/`) are excluded in `src/middleware.ts` `config.matcher`.
- Remux MP4 assets with `ffmpeg -y -i input.mp4 -c copy -movflags +faststart output.mp4` so `<video preload="metadata">` resolves duration immediately.

### Step 3: Run Full Verification (PowerShell 5.1)
1. Free ports `3000` / `3100` if stale listeners exist.
2. Run:
   `npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run test:e2e; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`
3. Keep `playwright.config.ts` capped at `workers: process.env.CI ? 1 : 2` on Windows.

### Step 4: Persistent Preview & Git Release
- Start any persistent `npm run start` (`IsDaemon: true`) from the coordinator process (not inside a short-lived subagent).
- Update `README.md` concisely when shipping user-facing features, verify `git status --short`, commit to `main`, and push to `origin/main`.
