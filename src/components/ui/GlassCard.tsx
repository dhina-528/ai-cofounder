import React, { HTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "hoverable" | "elevated" | "accent-border";
  hasReflection?: boolean;
  glow?: "none" | "violet" | "cyan" | "subtle";
}

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  (
    {
      className,
      children,
      variant = "default",
      hasReflection = false,
      glow = "none",
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "relative rounded-[2px] bg-[#141410]/95 backdrop-blur-xl border border-[rgba(201,168,76,0.16)] text-[#f5f0e8] transition-all duration-300";

    const variantStyles = {
      default: "shadow-[0_18px_50px_rgba(0,0,0,0.34)]",
      hoverable:
        "shadow-[0_18px_50px_rgba(0,0,0,0.34)] hover:border-[rgba(201,168,76,0.42)] hover:bg-[#1a1a15] hover:-translate-y-0.5",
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
        ref={ref}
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
