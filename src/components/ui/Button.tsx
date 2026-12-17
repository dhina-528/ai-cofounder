import React, { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "glow";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const baseStyles =
  "inline-flex items-center justify-center font-semibold uppercase tracking-[0.08em] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8c97a]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0d0b] disabled:opacity-50 disabled:cursor-not-allowed select-none rounded-[2px] active:scale-[0.99]";

const sizeStyles: Record<ButtonSize, string> = {
  sm: "text-[11px] px-3.5 py-2 gap-1.5 min-h-[34px]",
  md: "text-xs px-5 py-2.5 gap-2 min-h-[42px]",
  lg: "text-[13px] px-6 py-3.5 gap-2.5 min-h-[50px]",
};

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#c9a84c] hover:bg-[#e8c97a] text-[#17140c] border border-[#c9a84c] shadow-[0_12px_32px_rgba(201,168,76,0.18)] hover:shadow-[0_14px_38px_rgba(232,201,122,0.28)]",
  secondary:
    "bg-[#141410] hover:bg-[#1a1a15] text-[#f5f0e8] border border-[rgba(201,168,76,0.32)] hover:border-[#c9a84c]",
  outline:
    "bg-transparent hover:bg-[#c9a84c]/10 text-[#e8c97a] border border-[rgba(201,168,76,0.38)] hover:border-[#e8c97a]",
  ghost:
    "bg-transparent hover:bg-[#1a1a15] text-[#928a79] hover:text-[#f5f0e8]",
  danger:
    "bg-rose-950/30 hover:bg-rose-950/50 text-rose-300 border border-rose-500/30",
  glow:
    "bg-gradient-to-r from-[#c9a84c] via-[#e8c97a] to-[#c9a84c] text-[#17140c] border border-[#e8c97a]/60 shadow-[0_0_28px_rgba(201,168,76,0.32)] hover:brightness-105",
};

/** Return Tailwind classes matching Button variants for styling links or custom elements. */
export function buttonVariants({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(baseStyles, sizeStyles[size], variantStyles[variant], className);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      children,
      variant = "primary",
      size = "md",
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={buttonVariants({ variant, size, className })}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-current" />
        ) : (
          leftIcon
        )}
        {children !== undefined && children !== null && (
          <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
            {children}
          </span>
        )}
        {!isLoading && rightIcon}
      </button>
    );
  }
);

Button.displayName = "Button";
