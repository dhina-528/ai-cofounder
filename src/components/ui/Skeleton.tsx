import React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonBlockProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Height Tailwind utility class, e.g. "h-4", "h-8", "h-24". */
  heightClass?: string;
  /** Width Tailwind utility class, e.g. "w-full", "w-1/2". */
  widthClass?: string;
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  className,
  heightClass = "h-4",
  widthClass = "w-full",
  ...props
}) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[2px] bg-[#1a1a15] border border-[rgba(201,168,76,0.08)] animate-pulse motion-reduce:animate-none",
        heightClass,
        widthClass,
        className
      )}
      {...props}
    />
  );
};

export interface SkeletonCardProps extends React.HTMLAttributes<HTMLDivElement> {
  lines?: number;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  className,
  lines = 3,
  ...props
}) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.16)] p-5 space-y-3",
        className
      )}
      {...props}
    >
      <SkeletonBlock heightClass="h-3" widthClass="w-1/3" />
      <SkeletonBlock heightClass="h-6" widthClass="w-2/3" />
      <div className="space-y-2 pt-1">
        {Array.from({ length: lines }).map((_, idx) => (
          <SkeletonBlock
            key={idx}
            heightClass="h-3.5"
            widthClass={idx === lines - 1 ? "w-4/5" : "w-full"}
          />
        ))}
      </div>
    </div>
  );
};

export interface SkeletonGridProps extends React.HTMLAttributes<HTMLDivElement> {
  count?: number;
  label?: string;
}

export const SkeletonGrid: React.FC<SkeletonGridProps> = ({
  className,
  count = 3,
  label = "Loading workspace module...",
  ...props
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn("space-y-4", className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: count }).map((_, idx) => (
          <SkeletonCard key={idx} lines={2} />
        ))}
      </div>
      <SkeletonCard lines={4} />
    </div>
  );
};
