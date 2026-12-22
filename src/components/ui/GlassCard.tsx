"use client";

import React, { HTMLAttributes, forwardRef, useRef, useState } from "react";
import { cn } from "@/lib/utils";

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
    const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number; active: boolean }>({
      rx: 0,
      ry: 0,
      gx: 50,
      gy: 50,
      active: false,
    });

    const assignRef = (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseMove?.(e);
      if (!use3D) return;
      if (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      const el = innerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      setTilt({
        rx: -(py - 0.5) * 6,
        ry: (px - 0.5) * 6,
        gx: px * 100,
        gy: py * 100,
        active: true,
      });
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseLeave?.(e);
      if (!use3D) return;
      setTilt((prev) => ({ ...prev, rx: 0, ry: 0, active: false }));
    };

    const baseStyles =
      "relative rounded-[2px] bg-[#141410]/95 backdrop-blur-xl border border-[rgba(201,168,76,0.16)] text-[#f5f0e8] transition-[transform,border-color,box-shadow,background-color] duration-500 smooth-spring";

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

    const computedTransform = use3D
      ? `perspective(1200px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(
          2
        )}deg) translate3d(0, 0, ${tilt.active ? 5 : 0}px)`
      : undefined;

    return (
      <div
        ref={assignRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          ...(computedTransform ? { transform: computedTransform, transformStyle: "preserve-3d" } : {}),
          ...style,
        }}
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
            className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-500"
            style={{
              opacity: tilt.active ? 1 : 0,
              background: `radial-gradient(380px circle at ${tilt.gx}% ${tilt.gy}%, rgba(232, 201, 122, 0.11), transparent 60%)`,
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
