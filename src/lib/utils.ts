import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getPriorityBadgeColor(priority: string): string {
  switch (priority) {
    case "urgent":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    case "high":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    case "medium":
      return "bg-[#c9a84c]/15 text-[#e8c97a] border-[rgba(201,168,76,0.3)]";
    case "low":
    default:
      return "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.18)]";
  }
}

export function getStatusBadgeColor(status: string): string {
  switch (status) {
    case "completed":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    case "in_progress":
      return "bg-[#c9a84c]/15 text-[#e8c97a] border-[rgba(201,168,76,0.32)]";
    case "delayed":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    case "planned":
    default:
      return "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.18)]";
  }
}
