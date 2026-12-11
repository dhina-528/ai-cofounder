"use client";

import React from "react";
import { useStartup } from "@/context/StartupContext";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export const WorkspaceHydrationGate: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isHydrated } = useStartup();

  if (!isHydrated) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] py-16">
        <LoadingSpinner size="md" label="Loading workspace..." />
      </div>
    );
  }

  return <>{children}</>;
};
