import React from "react";
import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = "md",
  className,
  label,
}) => {
  const sizeMap = {
    sm: "w-5 h-5",
    md: "w-9 h-9",
    lg: "w-14 h-14",
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex flex-col items-center justify-center gap-3", className)}
    >
      <div
        aria-hidden="true"
        className={cn("relative preserve-3d flex items-center justify-center", sizeMap[size])}
      >
        <div className="absolute inset-0 rounded-full border-2 border-[#c9a84c]/30 border-t-[#e8c97a] animate-spin" />
        <div className="absolute inset-1 rounded-full border border-dashed border-[#c9a84c]/60 animate-orbit-reverse" />
        <div className="w-1.5 h-1.5 rounded-full bg-[#e8c97a] shadow-[0_0_12px_#e8c97a] animate-pulse" />
      </div>
      {label ? (
        <span className="text-xs font-medium text-[#d4cfc4] tracking-wide">{label}</span>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );
};
