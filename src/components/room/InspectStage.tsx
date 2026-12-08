"use client";

import { cn } from "@/lib/utils";

interface InspectStageProps {
  children: React.ReactNode;
  caption: string;
  tone?: "ok" | "warn" | "off";
  className?: string;
}

export function InspectStage({ children, caption, tone = "ok", className }: InspectStageProps) {
  return (
    <div className={cn("inspect-stage", `inspect-stage-${tone}`, className)}>
      <div className="inspect-stage-grid" aria-hidden />
      <div className="inspect-stage-sprite">{children}</div>
      <div className="inspect-stage-plinth" aria-hidden />
      <span className="inspect-stage-caption">{caption}</span>
    </div>
  );
}
