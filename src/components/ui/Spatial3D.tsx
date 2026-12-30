"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  ASSISTANT_TAKEOVER_EVENT,
  type AssistantTakeoverDetail,
} from "@/lib/cofounder-personas";

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b];
    }
  }
  return [232, 201, 122];
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface Tilt3DCardProps extends React.HTMLAttributes<HTMLDivElement> {
  intensity?: number;
  glareColor?: string;
  borderSheenColor?: string;
  perspective?: number;
  lift?: number;
  disabled?: boolean;
}

/**
 * Smooth 60-120fps mouse-reactive 3D perspective card with spring-lerped tilt and specular glare.
 */
export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  children,
  className,
  intensity = 8,
  glareColor = "rgba(232, 201, 122, 0.16)",
  borderSheenColor = "rgba(232, 201, 122, 0.52)",
  perspective = 1100,
  lift = 4,
  disabled = false,
  onMouseMove,
  onMouseLeave,
  style,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const targetRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, px: 0, py: 0, hovered: 0 });
  const currentRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, px: 0, py: 0, hovered: 0 });

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const stepAnimation = () => {
    const el = cardRef.current;
    if (!el) {
      frameRef.current = null;
      return;
    }

    const cur = currentRef.current;
    const tgt = targetRef.current;
    const ease = 0.14;

    cur.rx += (tgt.rx - cur.rx) * ease;
    cur.ry += (tgt.ry - cur.ry) * ease;
    cur.gx += (tgt.gx - cur.gx) * ease;
    cur.gy += (tgt.gy - cur.gy) * ease;
    cur.px += (tgt.px - cur.px) * ease;
    cur.py += (tgt.py - cur.py) * ease;
    cur.hovered += (tgt.hovered - cur.hovered) * ease;

    const tz = cur.hovered * lift;
    el.style.transform = `perspective(${perspective}px) rotateX(${cur.rx.toFixed(
      2
    )}deg) rotateY(${cur.ry.toFixed(2)}deg) translate3d(0, 0, ${tz.toFixed(2)}px)`;
    el.style.setProperty("--gx", `${cur.gx.toFixed(2)}%`);
    el.style.setProperty("--gy", `${cur.gy.toFixed(2)}%`);
    el.style.setProperty("--px", cur.px.toFixed(3));
    el.style.setProperty("--py", cur.py.toFixed(3));
    el.style.setProperty("--glare-opacity", disabled ? "0" : cur.hovered.toFixed(3));

    const settled =
      Math.abs(tgt.rx - cur.rx) < 0.04 &&
      Math.abs(tgt.ry - cur.ry) < 0.04 &&
      Math.abs(tgt.gx - cur.gx) < 0.1 &&
      Math.abs(tgt.gy - cur.gy) < 0.1 &&
      Math.abs(tgt.px - cur.px) < 0.005 &&
      Math.abs(tgt.py - cur.py) < 0.005 &&
      Math.abs(tgt.hovered - cur.hovered) < 0.01;

    if (!settled) {
      frameRef.current = requestAnimationFrame(stepAnimation);
    } else {
      cur.rx = tgt.rx;
      cur.ry = tgt.ry;
      cur.gx = tgt.gx;
      cur.gy = tgt.gy;
      cur.px = tgt.px;
      cur.py = tgt.py;
      cur.hovered = tgt.hovered;
      el.style.setProperty("--gx", `${tgt.gx.toFixed(2)}%`);
      el.style.setProperty("--gy", `${tgt.gy.toFixed(2)}%`);
      el.style.setProperty("--px", tgt.px.toFixed(3));
      el.style.setProperty("--py", tgt.py.toFixed(3));
      el.style.setProperty("--glare-opacity", disabled ? "0" : tgt.hovered.toFixed(3));
      if (tgt.hovered === 0) {
        el.style.transform = `perspective(${perspective}px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0px)`;
      }
      el.style.willChange = "auto";
      frameRef.current = null;
    }
  };

  const ensureLoop = () => {
    if (frameRef.current === null && typeof requestAnimationFrame !== "undefined") {
      frameRef.current = requestAnimationFrame(stepAnimation);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    if (disabled || prefersReducedMotion()) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const nx = (px - 0.5) * 2; // -1 to 1
    const ny = (py - 0.5) * 2; // -1 to 1

    targetRef.current = {
      rx: -ny * intensity,
      ry: nx * intensity,
      gx: px * 100,
      gy: py * 100,
      px: nx,
      py: ny,
      hovered: 1,
    };
    el.style.willChange = "transform";
    ensureLoop();
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    if (disabled || prefersReducedMotion()) return;
    targetRef.current = { rx: 0, ry: 0, gx: 50, gy: 50, px: 0, py: 0, hovered: 0 };
    if (cardRef.current) {
      cardRef.current.style.willChange = "transform";
    }
    ensureLoop();
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        {
          transformStyle: "preserve-3d",
          "--gx": "50%",
          "--gy": "50%",
          "--px": "0",
          "--py": "0",
          "--glare-opacity": "0",
          ...style,
        } as React.CSSProperties
      }
      className={cn("relative", className)}
      {...props}
    >
      {/* Dynamic cursor-tracked 3D specular sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-10"
        style={{
          opacity: disabled ? 0 : "var(--glare-opacity, 0)",
          background: `radial-gradient(420px circle at var(--gx, 50%) var(--gy, 50%), ${glareColor}, transparent 62%)`,
        }}
      />
      {/* Dynamic cursor-tracked 1px hairline border sheen via CSS vars */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-10 p-[1px]"
        style={{
          opacity: disabled ? 0 : "var(--glare-opacity, 0)",
          background: `radial-gradient(280px circle at var(--gx, 50%) var(--gy, 50%), ${borderSheenColor}, transparent 68%)`,
          WebkitMask:
            "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />
      {children}
    </div>
  );
};

export interface SpatialPerspectiveFrameProps
  extends React.HTMLAttributes<HTMLDivElement> {
  perspective?: number;
  maxTilt?: number;
  maxShift?: number;
  depthZ?: number;
  disabled?: boolean;
  stageClassName?: string;
}

/**
 * Multi-plane 3D perspective stage that drives spring-lerped pointer parallax
 * via CSS custom properties (`--px`, `--py`, `--parallax-x`, `--parallax-y`)
 * with zero React state churn and scoped `will-change`.
 */
export const SpatialPerspectiveFrame: React.FC<SpatialPerspectiveFrameProps> = ({
  children,
  className,
  stageClassName,
  perspective = 1400,
  maxTilt = 2.4,
  maxShift = 10,
  depthZ = 0,
  disabled = false,
  onMouseMove,
  onMouseLeave,
  style,
  ...props
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef({ px: 0, py: 0, active: 0 });
  const currentRef = useRef({ px: 0, py: 0, active: 0 });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const stepParallax = () => {
    const frameEl = frameRef.current;
    const stageEl = stageRef.current;
    if (!frameEl || !stageEl) {
      rafRef.current = null;
      return;
    }

    const cur = currentRef.current;
    const tgt = targetRef.current;
    const ease = 0.12;

    cur.px += (tgt.px - cur.px) * ease;
    cur.py += (tgt.py - cur.py) * ease;
    cur.active += (tgt.active - cur.active) * ease;

    const shiftX = cur.px * maxShift;
    const shiftY = cur.py * maxShift;
    const rx = -cur.py * maxTilt;
    const ry = cur.px * maxTilt;

    frameEl.style.setProperty("--px", cur.px.toFixed(3));
    frameEl.style.setProperty("--py", cur.py.toFixed(3));
    frameEl.style.setProperty("--parallax-x", `${shiftX.toFixed(2)}px`);
    frameEl.style.setProperty("--parallax-y", `${shiftY.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-active", cur.active.toFixed(3));

    stageEl.style.transform = `perspective(${perspective}px) rotateX(${rx.toFixed(
      2
    )}deg) rotateY(${ry.toFixed(2)}deg) translate3d(${(shiftX * 0.2).toFixed(
      2
    )}px, ${(shiftY * 0.2).toFixed(2)}px, ${depthZ}px)`;

    const settled =
      Math.abs(tgt.px - cur.px) < 0.004 &&
      Math.abs(tgt.py - cur.py) < 0.004 &&
      Math.abs(tgt.active - cur.active) < 0.01;

    if (!settled) {
      rafRef.current = requestAnimationFrame(stepParallax);
    } else {
      cur.px = tgt.px;
      cur.py = tgt.py;
      cur.active = tgt.active;
      frameEl.style.setProperty("--px", tgt.px.toFixed(3));
      frameEl.style.setProperty("--py", tgt.py.toFixed(3));
      frameEl.style.setProperty("--parallax-x", `${(tgt.px * maxShift).toFixed(2)}px`);
      frameEl.style.setProperty("--parallax-y", `${(tgt.py * maxShift).toFixed(2)}px`);
      frameEl.style.setProperty("--frame-active", tgt.active.toFixed(3));
      if (tgt.active === 0) {
        stageEl.style.transform = `perspective(${perspective}px) rotateX(0deg) rotateY(0deg) translate3d(0px, 0px, ${depthZ}px)`;
      }
      stageEl.style.willChange = "auto";
      rafRef.current = null;
    }
  };

  const ensureLoop = () => {
    if (rafRef.current === null && typeof requestAnimationFrame !== "undefined") {
      rafRef.current = requestAnimationFrame(stepParallax);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    if (disabled || prefersReducedMotion()) return;
    const frameEl = frameRef.current;
    const stageEl = stageRef.current;
    if (!frameEl || !stageEl) return;
    const rect = frameEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));

    targetRef.current = { px: nx, py: ny, active: 1 };
    stageEl.style.willChange = "transform";
    ensureLoop();
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    if (disabled || prefersReducedMotion()) return;
    targetRef.current = { px: 0, py: 0, active: 0 };
    if (stageRef.current) {
      stageRef.current.style.willChange = "transform";
    }
    ensureLoop();
  };

  return (
    <div
      ref={frameRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        {
          "--px": "0",
          "--py": "0",
          "--parallax-x": "0px",
          "--parallax-y": "0px",
          "--frame-active": "0",
          ...style,
        } as React.CSSProperties
      }
      className={cn("relative perspective-stage", className)}
      {...props}
    >
      <div
        ref={stageRef}
        className={cn("relative preserve-3d-layer", stageClassName)}
        style={{
          transform: `perspective(${perspective}px) rotateX(0deg) rotateY(0deg) translate3d(0px, 0px, ${depthZ}px)`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

export interface ParallaxDepthStackProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Z-plane offset in pixels along the viewer axis (negative recedes, positive lifts). */
  depth?: number;
  /** Multiplier applied to inherited `--parallax-x` / `--parallax-y` offsets. */
  parallaxStrength?: number;
  /** Optional subtle ambient GPU-composited float (disabled under reduced-motion). */
  float?: boolean;
  /** Optional CSS animation-delay for staggered multi-plane float rhythm. */
  floatDelayMs?: number;
}

/**
 * Pure CSS-variable depth plane meant to sit inside `SpatialPerspectiveFrame`.
 * Animates via GPU-composited `translate3d` with zero JS listeners or React state.
 */
export const ParallaxDepthStack: React.FC<ParallaxDepthStackProps> = ({
  children,
  className,
  depth = 16,
  parallaxStrength = 1,
  float = false,
  floatDelayMs = 0,
  style,
  ...props
}) => {
  const depthStyle: React.CSSProperties = {
    transform: `translate3d(calc(var(--parallax-x, 0px) * ${parallaxStrength.toFixed(
      2
    )}), calc(var(--parallax-y, 0px) * ${parallaxStrength.toFixed(
      2
    )}), ${depth}px)`,
    ...style,
  };

  return (
    <div
      className={cn("preserve-3d-layer", className)}
      style={depthStyle}
      {...props}
    >
      {float ? (
        <div
          className="preserve-3d-layer animate-depth-float motion-reduce:animate-none"
          style={floatDelayMs ? { animationDelay: `${floatDelayMs}ms` } : undefined}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );
};

export interface Reveal3DProps extends React.HTMLAttributes<HTMLDivElement> {
  delayMs?: number;
  offsetY?: number;
  rotateX?: number;
}

/**
 * Smooth 3D entrance reveal on scroll (falls back cleanly when IntersectionObserver is unavailable).
 */
export const Reveal3D: React.FC<Reveal3DProps> = ({
  children,
  className,
  delayMs = 0,
  offsetY = 22,
  rotateX = 7,
  style,
  ...props
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(true);

  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      typeof IntersectionObserver === "undefined" ||
      prefersReducedMotion()
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.98) {
      return;
    }

    setVisible(false);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionProperty: "opacity, transform",
        transitionDuration: "720ms",
        transitionDelay: `${delayMs}ms`,
        transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        opacity: visible ? 1 : 0,
        transform: visible
          ? "perspective(1100px) translate3d(0, 0, 0) rotateX(0deg) scale(1)"
          : `perspective(1100px) translate3d(0, ${offsetY}px, -24px) rotateX(${rotateX}deg) scale(0.985)`,
        ...style,
      }}
      className={cn(className)}
      {...props}
    >
      {children}
    </div>
  );
};

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  hue: "gold" | "ivory" | "violet";
}

/**
 * Interactive 3D projected dual polyhedron, orbiting satellites, shockwaves,
 * horizon grid, constellation canvas, and site-wide assistant takeover HUD overlay.
 */
export const Ambient3DBackdrop: React.FC<{ className?: string }> = ({
  className,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [takeoverHud, setTakeoverHud] = useState<AssistantTakeoverDetail | null>(
    null
  );

  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let rafId: number | null = null;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let scrollFactor = 0;
    let activeRgb: [number, number, number] = [232, 201, 122];
    let targetRgb: [number, number, number] = [232, 201, 122];
    let boostEnergy = 0;

    interface Shockwave {
      radius: number;
      maxRadius: number;
      alpha: number;
      rgb: [number, number, number];
    }
    const shockwaves: Shockwave[] = [];

    const onTakeover = (ev: Event) => {
      const custom = ev as CustomEvent<AssistantTakeoverDetail>;
      if (custom.detail?.color) {
        const nextRgb = hexToRgbTuple(custom.detail.color);
        targetRgb = nextRgb;
        boostEnergy = custom.detail.agentKey ? 1 : 0;
        setTakeoverHud(custom.detail.agentKey ? custom.detail : null);
        if (custom.detail.agentKey) {
          shockwaves.push({
            radius: 24,
            maxRadius: Math.max(width, height) * 0.85,
            alpha: 0.72,
            rgb: nextRgb,
          });
        }
      }
    };

    // Outer 3D Icosahedron vertices & edges
    const phi = (1 + Math.sqrt(5)) / 2;
    const rawVerts: Array<[number, number, number]> = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
    ];
    const icoEdges: Array<[number, number]> = [
      [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
      [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
      [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
      [4, 9], [9, 8], [8, 6], [6, 2], [2, 4],
      [0, 1], [1, 9], [9, 5], [5, 4], [4, 11], [11, 2], [2, 10], [10, 6], [6, 7], [7, 8], [8, 1],
    ];

    // Inner counter-rotating 3D Octahedron core
    const octVerts: Array<[number, number, number]> = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    ];
    const octEdges: Array<[number, number]> = [
      [0, 2], [0, 3], [0, 4], [0, 5],
      [1, 2], [1, 3], [1, 4], [1, 5],
      [2, 4], [4, 3], [3, 5], [5, 2],
    ];

    const COUNT = Math.min(78, Math.max(36, Math.floor(width / 20)));
    const particles: Particle3D[] = Array.from({ length: COUNT }, (_, i) => ({
      x: (Math.random() - 0.5) * 1550,
      y: (Math.random() - 0.5) * 980,
      z: Math.random() * 880 + 100,
      vx: (Math.random() - 0.5) * 0.34,
      vy: (Math.random() - 0.5) * 0.28,
      vz: (Math.random() - 0.5) * 0.55,
      radius: 1.6 + (i % 3) * 0.8,
      hue: i % 5 === 0 ? "violet" : i % 3 === 0 ? "ivory" : "gold",
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const onPointerMove = (e: MouseEvent) => {
      targetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    const onScroll = () => {
      scrollFactor = Math.min(1, window.scrollY / 1600);
    };

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("mousemove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(ASSISTANT_TAKEOVER_EVENT, onTakeover);

    let t = 0;
    const render = () => {
      t += 0.013 + boostEnergy * 0.011;
      pointerX += (targetX - pointerX) * 0.07;
      pointerY += (targetY - pointerY) * 0.07;
      activeRgb = [
        activeRgb[0] + (targetRgb[0] - activeRgb[0]) * 0.09,
        activeRgb[1] + (targetRgb[1] - activeRgb[1]) * 0.09,
        activeRgb[2] + (targetRgb[2] - activeRgb[2]) * 0.09,
      ];
      const [ar, ag, ab] = activeRgb.map((v) => Math.round(v));

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5 + pointerX * 56;
      const cy = height * 0.46 + pointerY * 36 - scrollFactor * 55;
      const focal = 560;

      // 1. 3D Perspective Horizon Floor Grid with subtle wave motion
      ctx.save();
      const horizonY = height * 0.70 - scrollFactor * 60 + pointerY * 16;
      const gridCols = 16;
      const gridRows = 9;
      for (let i = -gridCols; i <= gridCols; i++) {
        const topX = cx + i * 32;
        const botX = cx + i * 175;
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(botX, height + 40);
        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.075 + boostEnergy * 0.065).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      for (let r = 0; r < gridRows; r++) {
        const phase = (r / gridRows + (t * 0.16) % (1 / gridRows));
        const p = Math.pow(Math.min(1, phase), 1.8);
        const y = horizonY + p * (height - horizonY + 40);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.035 + p * (0.085 + boostEnergy * 0.06)).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();

      // 2. Dual Counter-Rotating 3D Polyhedrons (Outer Icosahedron + Inner Octahedron)
      const icoRadius = Math.min(width, height) * (0.21 + boostEnergy * 0.035);
      const icoCx = width * 0.5 + pointerX * 38;
      const icoCy = height * 0.42 + pointerY * 28 - scrollFactor * 35;
      const rotY = t * 0.52 + pointerX * 0.45;
      const rotX = t * 0.34 + pointerY * 0.35;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const project3d = (vx: number, vy: number, vz: number, rScale: number, cY: number, sY: number, cX: number, sX: number) => {
        const x1 = vx * cY - vz * sY;
        const z1 = vx * sY + vz * cY;
        const y2 = vy * cX - z1 * sX;
        const z2 = vy * sX + z1 * cX;
        const scale = focal / (focal + z2 * rScale * 0.4 + 260);
        return {
          x: icoCx + x1 * rScale * scale,
          y: icoCy + y2 * rScale * scale,
          z: z2,
        };
      };

      const projVerts = rawVerts.map(([vx, vy, vz]) =>
        project3d(vx, vy, vz, icoRadius, cosY, sinY, cosX, sinX)
      );

      ctx.save();
      for (const [aIdx, bIdx] of icoEdges) {
        const a = projVerts[aIdx];
        const b = projVerts[bIdx];
        const depthAlpha = Math.max(0.08, Math.min(0.38, 0.17 + boostEnergy * 0.11 - (a.z + b.z) * 0.03));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${depthAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.25 + boostEnergy * 0.5;
        ctx.stroke();
      }
      for (const v of projVerts) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, 2.5 + boostEnergy * 1.1, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.45 + boostEnergy * 0.25).toFixed(2)})`;
        ctx.fill();
      }

      // Inner counter-rotating Octahedron core
      const octScale = icoRadius * 0.92;
      const projOct = octVerts.map(([vx, vy, vz]) =>
        project3d(vx, vy, vz, octScale, Math.cos(-rotY * 1.4), Math.sin(-rotY * 1.4), Math.cos(-rotX * 1.2), Math.sin(-rotX * 1.2))
      );
      for (const [aIdx, bIdx] of octEdges) {
        const a = projOct[aIdx];
        const b = projOct[bIdx];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(251, 247, 239, ${(0.12 + boostEnergy * 0.14).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      // 3. 3D Orbital Wireframe Rings & Orbiting Light Satellites
      ctx.save();
      ctx.translate(cx, cy);
      for (let r = 0; r < 3; r++) {
        ctx.save();
        const angle = t * (r % 2 === 0 ? 0.45 : -0.32) + r * 0.7;
        const radius = Math.min(width, height) * (0.28 + r * 0.12);
        const squash = 0.34 + r * 0.11;
        ctx.rotate(angle);
        ctx.scale(1, squash);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          r === 0
            ? `rgba(${ar}, ${ag}, ${ab}, ${(0.18 + boostEnergy * 0.16).toFixed(2)})`
            : r === 1
            ? `rgba(${ar}, ${ag}, ${ab}, ${(0.12 + boostEnergy * 0.12).toFixed(2)})`
            : "rgba(139, 92, 246, 0.13)";
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Orbiting glowing satellite along each 3D ring
        const satTheta = t * (1.1 + r * 0.35) * (r % 2 === 0 ? 1 : -1);
        const sx = Math.cos(satTheta) * radius;
        const sy = Math.sin(satTheta) * radius;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2 + boostEnergy * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.72 + boostEnergy * 0.25).toFixed(2)})`;
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 4. Radial 3D Shockwave Ripples on Assistant Takeover
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += 16;
        sw.alpha *= 0.945;
        if (sw.alpha < 0.02 || sw.radius > sw.maxRadius) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.62);
        ctx.beginPath();
        ctx.arc(0, 0, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${sw.rgb[0]}, ${sw.rgb[1]}, ${sw.rgb[2]}, ${sw.alpha.toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Project 3D Constellation Particles & Mesh Links
      const projected: Array<{ sx: number; sy: number; scale: number; alpha: number; hue: Particle3D["hue"] }> = [];

      for (const p of particles) {
        p.x += p.vx * (1 + boostEnergy * 0.8);
        p.y += p.vy * (1 + boostEnergy * 0.8);
        p.z += p.vz * (1 + boostEnergy * 0.8);

        if (p.z < 100 || p.z > 1050) p.vz *= -1;
        if (Math.abs(p.x) > 850) p.vx *= -1;
        if (Math.abs(p.y) > 580) p.vy *= -1;

        const scale = focal / (focal + p.z);
        const sx = cx + p.x * scale;
        const sy = cy + p.y * scale;
        const alpha = Math.max(0.16, Math.min(0.84, 1 - p.z / 1080));

        projected.push({ sx, sy, scale, alpha, hue: p.hue });

        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.0, p.radius * scale * 1.55), 0, Math.PI * 2);
        ctx.fillStyle =
          p.hue === "gold"
            ? `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(2)})`
            : p.hue === "violet"
            ? `rgba(139, 92, 246, ${(alpha * 0.88).toFixed(2)})`
            : `rgba(245, 240, 232, ${(alpha * 0.76).toFixed(2)})`;
        ctx.fill();
      }

      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const a = projected[i];
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const distSq = dx * dx + dy * dy;
          if (distSq < 24000) {
            const lineAlpha = (1 - distSq / 24000) * (0.18 + boostEnergy * 0.12);
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener(ASSISTANT_TAKEOVER_EVENT, onTakeover);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 z-0 opacity-95",
          className
        )}
      />
      {/* Site-Wide Assistant Takeover Scanning Beam & Corner Tactical HUD */}
      {takeoverHud?.agentKey && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
        >
          {/* Sweeping horizontal laser scanline */}
          <div
            className="w-full h-24 animate-scan-sweep"
            style={{
              background: `linear-gradient(180deg, transparent, ${takeoverHud.color}22, transparent)`,
              borderBottom: `1px solid ${takeoverHud.color}55`,
            }}
          />
          {/* Pulsing 4-corner viewport HUD brackets */}
          <div
            className="fixed top-4 left-4 w-8 h-8 border-t-2 border-l-2 animate-glow-breathe"
            style={{ borderColor: takeoverHud.color }}
          />
          <div
            className="fixed top-4 right-4 w-8 h-8 border-t-2 border-r-2 animate-glow-breathe"
            style={{ borderColor: takeoverHud.color }}
          />
          <div
            className="fixed bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 animate-glow-breathe"
            style={{ borderColor: takeoverHud.color }}
          />
          <div
            className="fixed bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 animate-glow-breathe"
            style={{ borderColor: takeoverHud.color }}
          />
        </div>
      )}
    </>
  );
};
