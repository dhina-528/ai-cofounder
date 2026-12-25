"use client";

import React, { HTMLAttributes, forwardRef, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "hoverable" | "elevated" | "accent-border";
  hasReflection?: boolean;
  glow?: "none" | "violet" | "cyan" | "subtle";
  enable3D?: boolean;
}

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  (
    {
      className,
      children,
      variant = "default",
      hasReflection = false,
      glow = "none",
      enable3D,
      onMouseMove,
      onMouseLeave,
      style,
      ...props
    },
    ref
  ) => {
    const use3D = enable3D ?? (variant === "hoverable" || variant === "elevated");
    const innerRef = useRef<HTMLDivElement | null>(null);
    const frameRef = useRef<number | null>(null);
    const targetRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: 0 });
    const currentRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: 0 });

    useEffect(() => {
      return () => {
        if (frameRef.current !== null) {
          cancelAnimationFrame(frameRef.current);
        }
      };
    }, []);

    const assignRef = (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    };

    const stepAnimation = () => {
      const el = innerRef.current;
      if (!el) {
        frameRef.current = null;
        return;
      }

      const cur = currentRef.current;
      const tgt = targetRef.current;
      const ease = 0.16;

      cur.rx += (tgt.rx - cur.rx) * ease;
      cur.ry += (tgt.ry - cur.ry) * ease;
      cur.gx += (tgt.gx - cur.gx) * ease;
      cur.gy += (tgt.gy - cur.gy) * ease;
      cur.hovered += (tgt.hovered - cur.hovered) * ease;

      const tz = cur.hovered * 5;
      el.style.transform = `perspective(1200px) rotateX(${cur.rx.toFixed(
        2
      )}deg) rotateY(${cur.ry.toFixed(2)}deg) translate3d(0, 0, ${tz.toFixed(2)}px)`;
      el.style.setProperty("--gx", `${cur.gx.toFixed(2)}%`);
      el.style.setProperty("--gy", `${cur.gy.toFixed(2)}%`);
      el.style.setProperty("--glare-opacity", cur.hovered.toFixed(3));

      const settled =
        Math.abs(tgt.rx - cur.rx) < 0.04 &&
        Math.abs(tgt.ry - cur.ry) < 0.04 &&
        Math.abs(tgt.gx - cur.gx) < 0.1 &&
        Math.abs(tgt.gy - cur.gy) < 0.1 &&
        Math.abs(tgt.hovered - cur.hovered) < 0.01;

      if (!settled) {
        frameRef.current = requestAnimationFrame(stepAnimation);
      } else {
        cur.rx = tgt.rx;
        cur.ry = tgt.ry;
        cur.gx = tgt.gx;
        cur.gy = tgt.gy;
        cur.hovered = tgt.hovered;
        el.style.setProperty("--gx", `${tgt.gx.toFixed(2)}%`);
        el.style.setProperty("--gy", `${tgt.gy.toFixed(2)}%`);
        el.style.setProperty("--glare-opacity", tgt.hovered.toFixed(3));
        if (tgt.hovered === 0) {
          el.style.transform =
            "perspective(1200px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0px)";
        }
        el.style.willChange = "";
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
      if (!use3D || prefersReducedMotion()) return;
      const el = innerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      targetRef.current = {
        rx: -(py - 0.5) * 6,
        ry: (px - 0.5) * 6,
        gx: px * 100,
        gy: py * 100,
        hovered: 1,
      };
      el.style.willChange = "transform";
      ensureLoop();
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseLeave?.(e);
      if (!use3D || prefersReducedMotion()) return;
      targetRef.current = { rx: 0, ry: 0, gx: 50, gy: 50, hovered: 0 };
      if (innerRef.current) {
        innerRef.current.style.willChange = "transform";
      }
      ensureLoop();
    };

    const baseStyles =
      "relative rounded-[2px] bg-[#141410]/95 backdrop-blur-xl border border-[rgba(201,168,76,0.16)] text-[#f5f0e8] transition-[border-color,box-shadow,background-color] duration-300 smooth-spring";

    const variantStyles = {
      default: "shadow-[0_18px_50px_rgba(0,0,0,0.34)]",
      hoverable:
        "shadow-[0_18px_50px_rgba(0,0,0,0.34)] hover:border-[rgba(201,168,76,0.42)] hover:bg-[#1a1a15] hover:shadow-[0_26px_70px_rgba(0,0,0,0.52)]",
      elevated:
        "bg-[#141410] border-[rgba(201,168,76,0.32)] shadow-[0_28px_80px_rgba(0,0,0,0.48)]",
      "accent-border":
        "bg-gradient-to-b from-[#1a1a15] to-[#141410] border-[rgba(201,168,76,0.38)] shadow-[0_28px_80px_rgba(0,0,0,0.45)]",
    };

    const glowStyles = {
      none: "",
      subtle: "shadow-[0_0_0_1px_rgba(201,168,76,0.22),0_24px_64px_rgba(0,0,0,0.42)]",
      violet: "shadow-[0_0_32px_-8px_rgba(201,168,76,0.25)]",
      cyan: "shadow-[0_0_32px_-8px_rgba(232,201,122,0.25)]",
    };

    return (
      <div
        ref={assignRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          {
            ...(use3D
              ? {
                  transformStyle: "preserve-3d",
                  "--gx": "50%",
                  "--gy": "50%",
                  "--glare-opacity": "0",
                }
              : {}),
            ...style,
          } as React.CSSProperties
        }
        className={cn(
          baseStyles,
          variantStyles[variant],
          glowStyles[glow],
          hasReflection && "overflow-hidden",
          className
        )}
        {...props}
      >
        {/* Brushed-brass top specular hairline */}
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#e8c97a]/40 to-transparent pointer-events-none" />

        {/* Dynamic cursor 3D specular highlight */}
        {use3D && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{
              opacity: "var(--glare-opacity, 0)",
              background:
                "radial-gradient(380px circle at var(--gx, 50%) var(--gy, 50%), rgba(232, 201, 122, 0.11), transparent 60%)",
            }}
          />
        )}

        {/* Subtle warm ambient corner sheen */}
        {hasReflection && (
          <div className="absolute -top-24 -right-24 w-60 h-60 bg-gradient-to-br from-[#e8c97a]/10 via-[#c9a84c]/5 to-transparent rounded-full blur-2xl pointer-events-none" />
        )}

        {children}
      </div>
    );
  }
);

GlassCard.displayName = "GlassCard";
