"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { getLevelInfo } from "@/lib/game/progression";

interface LevelBarProps {
  exp: number | null | undefined;
  level: number | null | undefined;
  compact?: boolean;
  className?: string;
}

export function LevelBar({ exp, level, compact = false, className }: LevelBarProps) {
  const info = getLevelInfo(Number(exp ?? 0));
  const shownLevel = Math.max(info.level, Number(level ?? 1));

  if (compact) {
    return (
      <Link href="/missions" className={cn("px-chip lvl-chip", className)} title={`Уровень ${shownLevel} · ${info.intoLevel}/${info.needed} EXP`}>
        <Star className="w-3.5 h-3.5 text-px-yellow" />
        <span className="font-pixel text-[9px] text-px-text">{shownLevel}</span>
        <span className="lvl-chip-bar" aria-hidden>
          <span style={{ width: `${info.progress * 100}%` }} />
        </span>
      </Link>
    );
  }

  return (
    <Link href="/missions" className={cn("lvl-panel", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <Star className="w-4 h-4 text-px-yellow" />
          <span className="px-label !text-px-text">Уровень {shownLevel}</span>
        </span>
        <span className="px-label">
          {info.isMax ? "MAX" : `${info.intoLevel}/${info.needed} EXP`}
        </span>
      </div>
      <div className="px-bar mt-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(info.progress * 100)}>
        <div className="px-bar-fill" style={{ width: `${info.progress * 100}%`, background: "var(--px-purple)" }} />
      </div>
      {!info.isMax && (
        <div className="px-label mt-1">Награда за {info.level + 1} ур.: {info.nextReward} OVK</div>
      )}
    </Link>
  );
}
