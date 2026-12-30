---
description: Core repository guardrails for CoFounder.AI (Next.js 15, Obsidian-Gold UI, offline DB resilience, Windows PowerShell).
---

# CoFounder.AI Workspace Rules

- **Target branch & cleanliness:** Make changes on the repo root `main` branch (`C:/Users/KiTE/OneDrive/Desktop/AI_CoFounder`). Keep temporary scripts/captures out of git.
- **Offline DB contract:** Never let Prisma connectivity failures return HTTP `500`. Use `withDatabaseGuard` / `isDatabaseUnavailableError` (`src/lib/db-errors.ts`) to return HTTP `503` with `code: "DATABASE_UNAVAILABLE"`, preserving `401`, `403`, and `409`.
- **BYOK secret isolation:** In Demo Mode, store user API keys strictly in `window.sessionStorage` (never `localStorage`). Never return plaintext keys from API routes.
- **Modal stacking:** Portal overlays rendered inside `<main className="relative z-10">` onto `document.body` (`z-[70]`) so they render above the sticky `Navbar` (`z-40`).
- **Public media:** Exclude new `public/<dir>/` asset directories from `src/middleware.ts` `config.matcher` so unauthenticated visitors receive `200`/`206` instead of `/login` redirects.
- **Next.js 15 route handlers:** Type `request: Request` as required (never `request?: Request`).
- **Windows PowerShell 5.1:** Do not use `&&` or `||`; use `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`.
