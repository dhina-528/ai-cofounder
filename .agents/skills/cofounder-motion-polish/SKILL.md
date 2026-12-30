---
name: cofounder-motion-polish
description: Guides GPU-composited motion polish, 60-120fps pointer interactions, reduced-motion accessibility, and optional Kling AI looping video assets for the cofounder.ai Obsidian-Gold UI. Use when adding or refactoring CSS animations, Tailwind motion tokens, scroll/card entrances, interactive tilt/glare cards, or ambient hero video backgrounds.
---

# cofounder.ai Motion Polish

Keep motion restrained, architectural, and GPU-composited to match the Obsidian-Gold palette (`#0d0d0b` obsidian, `#141410` card, `#c9a84c` brushed gold, `#e8c97a` highlight gold).

## 1. Obsidian-Gold Motion System Rules

- **Easing curve:** Use `cubic-bezier(0.22, 1, 0.36, 1)` (available as `.smooth-spring` in `src/app/globals.css`) for entrances, hovers, and spring-like transitions. Avoid bouncy or rubbery overshoot curves.
- **Compositor-only properties:** Animate only `transform` (prefer `translate3d`, `scale`, `rotateX`/`rotateY`) and `opacity`. Do not animate layout or paint-heavy properties (`width`, `height`, `top`, `left`, `margin`, `padding`, `filter`, or `box-shadow`).
- **Reuse existing motion primitives** in `src/app/globals.css`:
  - `.animate-aura-drift` — slow 14s ambient radial gold aura drift (`auraDrift`)
  - `.animate-card-enter` — crisp fade + `translate3d(0, 14px, 0)` entrance (`cardEnterStagger`)
  - `.animate-gold-border-pulse` — subtle hairline glow opacity pulse (`goldBorderPulse`)
  - `.sheen-sweep-3d` — diagonal specular shimmer (`shimmerSweep3d`)
- **Surface tokens:** Use `--line` (`rgba(201, 168, 76, 0.16)`) and `--line-strong` (`rgba(201, 168, 76, 0.32)`) for hairline gold borders and crisp hover transitions.
- **Modal portals:** Fixed overlays inside `<main className="relative z-10">` must use `createPortal(..., document.body)` with `z-[70]` to sit cleanly above `Navbar` (`z-40`).

## 2. Avoid React State in `mousemove` / `requestAnimationFrame` Loops

Never call `setState` inside `onMouseMove`, `onScroll`, or a `requestAnimationFrame` tick—it triggers React re-renders every frame and causes jank.

Follow the CSS custom properties pattern used in `Tilt3DCard` (`src/components/ui/Spatial3D.tsx`):

1. Store target and lerped values in refs (`targetRef`, `currentRef`).
2. Inside `stepAnimation()` (`requestAnimationFrame`), write directly to the DOM node via CSS custom properties and `transform`:

```ts
el.style.transform = `perspective(${perspective}px) rotateX(${cur.rx.toFixed(
  2
)}deg) rotateY(${cur.ry.toFixed(2)}deg) translate3d(0, 0, ${tz.toFixed(2)}px)`;
el.style.setProperty("--gx", `${cur.gx.toFixed(1)}%`);
el.style.setProperty("--gy", `${cur.gy.toFixed(1)}%`);
el.style.setProperty("--glare-opacity", cur.hovered.toFixed(3));
```

3. Consume those variables in the specular glare overlay:

```tsx
style={{
  opacity: "var(--glare-opacity, 0)",
  background: `radial-gradient(420px circle at var(--gx, 50%) var(--gy, 50%), ${glareColor}, transparent 62%)`,
}}
```

4. **Scope `will-change`:** Set `el.style.willChange = "transform"` only while active/hovering and clear it (`el.style.willChange = "auto"`) when the animation settles to free GPU layer memory.

## 3. Mandatory `prefers-reduced-motion: reduce` Support

Every new animation or looping media asset must respect user motion preferences:

- **CSS keyframes:** Register every new `.animate-*` utility class in the `@media (prefers-reduced-motion: reduce)` block in `src/app/globals.css` with `animation: none !important;`.
- **JS/canvas loops:** Guard `requestAnimationFrame`, pointer tilt, and scroll observers with `window.matchMedia("(prefers-reduced-motion: reduce)").matches` (matching `prefersReducedMotion()` in `Spatial3D.tsx`).
- **Ambient video loops:** Pause or omit `<video>` autoplay when `prefers-reduced-motion: reduce` is active, displaying the static poster image instead (for example via `<video>` with `poster`, conditional rendering, or pausing inside `useEffect`).

## 4. Optional Kling AI Video-Asset Workflow

Only use Kling AI for ambient background loops (e.g., subtle obsidian-gold hero atmosphere) when requested or clearly justified.

1. **Inspect account and credits first:** Call `who_am_i` and `query_membership_and_credits` before proposing any generation job.
2. **Get explicit user approval:** Present the exact prompt, duration, aspect ratio, model, and credit cost to the user and wait for explicit confirmation before submitting a generation request.
3. **Embed safely:**
   - Store the approved asset and matching static poster frame under `public/` (keep file sizes lean for web delivery).
   - Render with `autoPlay`, `muted`, `loop`, `playsInline`, and `poster="/path/to/poster.jpg"`.
   - Disable/pause video playback and show the static poster fallback when `prefers-reduced-motion: reduce` matches or if video playback fails.
   - **Fast-start MP4:** Remux web videos with `-movflags +faststart` and exclude their `public/` folder in `src/middleware.ts`.

## 5. Verification Checklist

Run these checks from the repository root after motion edits:

- [ ] `npm run lint` — no ESLint or React hook warnings/errors.
- [ ] `npm test` — Vitest suite passes.
- [ ] `npm run build` — production Next.js build succeeds cleanly.
- [ ] Confirm any new keyframe utilities are listed under `@media (prefers-reduced-motion: reduce)` in `src/app/globals.css`.
- [ ] Confirm no `setState` calls run inside `mousemove` or `requestAnimationFrame` handlers.
- [ ] If a looping `<video>` was added, confirm `muted`, `loop`, `playsInline`, static `poster` fallback, and reduced-motion pause/fallback behavior.
