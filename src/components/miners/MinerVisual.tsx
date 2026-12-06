"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";

interface MinerVisualProps {
  minerId: number;
  tier: number;
  isActive?: boolean;
  isPowerDeficit?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

export type RarityClass =
  | "common" | "uncommon" | "rare" | "super_rare"
  | "epic" | "legendary" | "mythic" | "cosmic"
  | "divine" | "immortal" | "supreme" | "galactic";

export function getRarityClass(minerId: number): RarityClass {
  if (minerId === 100) return "galactic";
  if (minerId >= 91) return "supreme";
  if (minerId >= 82) return "immortal";
  if (minerId >= 73) return "divine";
  if (minerId >= 64) return "cosmic";
  if (minerId >= 55) return "mythic";
  if (minerId >= 46) return "legendary";
  if (minerId >= 37) return "epic";
  if (minerId >= 28) return "super_rare";
  if (minerId >= 19) return "rare";
  if (minerId >= 10) return "uncommon";
  return "common";
}

export function getRarityLabel(rarity: RarityClass): string {
  const labels: Record<RarityClass, string> = {
    common: "Common",
    uncommon: "Uncommon",
    rare: "Rare",
    super_rare: "Super Rare",
    epic: "Epic",
    legendary: "Legendary",
    mythic: "Mythic",
    cosmic: "Cosmic",
    divine: "Divine",
    immortal: "Immortal",
    supreme: "Supreme",
    galactic: "Galactic",
  };
  return labels[rarity];
}

const RARITY_COLORS: Record<RarityClass, { body: string; accent: string; led: string; glow: string; border: string }> = {
  common: { body: "#6b7280", accent: "#9ca3af", led: "#22c55e", glow: "rgba(34,197,94,0.3)", border: "#9ca3af" },
  uncommon: { body: "#22c55e", accent: "#4ade80", led: "#86efac", glow: "rgba(34,197,94,0.4)", border: "#4ade80" },
  rare: { body: "#3b82f6", accent: "#60a5fa", led: "#93c5fd", glow: "rgba(59,130,246,0.4)", border: "#60a5fa" },
  super_rare: { body: "#8b5cf6", accent: "#a78bfa", led: "#c4b5fd", glow: "rgba(139,92,246,0.4)", border: "#a78bfa" },
  epic: { body: "#d946ef", accent: "#e879f9", led: "#f0abfc", glow: "rgba(217,70,239,0.5)", border: "#e879f9" },
  legendary: { body: "#f59e0b", accent: "#fbbf24", led: "#fcd34d", glow: "rgba(245,158,11,0.5)", border: "#fbbf24" },
  mythic: { body: "#ef4444", accent: "#f87171", led: "#fca5a5", glow: "rgba(239,68,68,0.5)", border: "#f87171" },
  cosmic: { body: "#06b6d4", accent: "#22d3ee", led: "#67e8f9", glow: "rgba(6,182,212,0.5)", border: "#22d3ee" },
  divine: { body: "#fef3c7", accent: "#fde68a", led: "#fef9c3", glow: "rgba(254,243,199,0.6)", border: "#fde68a" },
  immortal: { body: "#ec4899", accent: "#f472b6", led: "#f9a8d4", glow: "rgba(236,72,153,0.5)", border: "#f472b6" },
  supreme: { body: "#0ea5e9", accent: "#38bdf8", led: "#7dd3fc", glow: "rgba(14,165,233,0.6)", border: "#38bdf8" },
  galactic: { body: "#a855f7", accent: "#c084fc", led: "#e9d5ff", glow: "rgba(168,85,247,0.7)", border: "#c084fc" },
};

type MinerType = "usb" | "mini" | "gpu" | "asic" | "rack" | "server" | "container" | "mega";

function getMinerType(minerId: number): MinerType {
  if (minerId <= 9) return "usb";
  if (minerId <= 18) return "mini";
  if (minerId <= 27) return "gpu";
  if (minerId <= 45) return "asic";
  if (minerId <= 63) return "rack";
  if (minerId <= 81) return "server";
  if (minerId <= 99) return "container";
  return "mega";
}

function PixelUSB({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-usb">
      <div className="pxm-usb-plug" />
      <div className="pxm-usb-body" style={{ background: colors.body, borderColor: colors.border }}>
        <div className={cn("pxm-usb-led", animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151"), boxShadow: animate ? `0 0 4px ${deficit ? "#ef4444" : colors.led}` : "none" }} />
      </div>
    </div>
  );
}

function PixelMini({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-mini">
      <div className="pxm-mini-top" style={{ background: colors.accent }} />
      <div className="pxm-mini-body" style={{ background: colors.body }}>
        <div className={cn("pxm-mini-fan", animate && !deficit && "pxm-fan-spin")} />
        <div className="pxm-mini-vents">
          <span /><span /><span />
        </div>
      </div>
      <div className="pxm-mini-leds">
        <div className={cn(animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151") }} />
        <div className={cn(animate && !deficit && "pxm-led-blink-delay")} style={{ background: deficit ? "#ef4444" : (animate ? "#22c55e" : "#374151") }} />
      </div>
    </div>
  );
}

function PixelGPU({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-gpu">
      <div className="pxm-gpu-top" style={{ background: colors.accent }} />
      <div className="pxm-gpu-body" style={{ background: colors.body }}>
        <div className="pxm-gpu-fans">
          <div className={cn("pxm-gpu-fan", animate && !deficit && "pxm-fan-spin")}><span /><span /></div>
          <div className={cn("pxm-gpu-fan", animate && !deficit && "pxm-fan-spin")}><span /><span /></div>
        </div>
      </div>
      <div className="pxm-gpu-bottom">
        <div className="pxm-gpu-ports"><span /><span /><span /></div>
        <div className={cn("pxm-gpu-led", animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151"), boxShadow: animate ? `0 0 3px ${deficit ? "#ef4444" : colors.led}` : "none" }} />
      </div>
    </div>
  );
}

function PixelASIC({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-asic" style={{ boxShadow: animate && !deficit ? `0 0 8px ${colors.glow}` : "none" }}>
      <div className="pxm-asic-top" style={{ background: colors.accent }}>
        <span className="pxm-asic-label">ASIC</span>
      </div>
      <div className="pxm-asic-body" style={{ background: colors.body }}>
        <div className="pxm-asic-grille" />
        <div className={cn("pxm-asic-fan", animate && !deficit && "pxm-fan-spin")}><span /><span /><span /><span /></div>
        <div className={cn("pxm-asic-fan", animate && !deficit && "pxm-fan-spin")}><span /><span /><span /><span /></div>
      </div>
      <div className="pxm-asic-leds">
        {[0,1,2,3].map(i => (
          <div key={i} className={cn(animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? (i % 2 === 0 ? colors.led : "#22c55e") : "#374151"), animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

function PixelRack({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-rack">
      <div className="pxm-rack-frame" style={{ borderColor: colors.accent }}>
        {[0,1,2].map(i => (
          <div key={i} className="pxm-rack-unit" style={{ background: colors.body }}>
            <div className={cn("pxm-rack-led", animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151"), animationDelay: `${i * 200}ms` }} />
            <div className="pxm-rack-bar" style={{ background: deficit ? "#ef4444" : (animate ? colors.accent : "#374151"), width: animate ? "70%" : "30%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PixelServer({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-server" style={{ boxShadow: animate && !deficit ? `0 0 10px ${colors.glow}` : "none" }}>
      <div className="pxm-server-top" style={{ background: colors.accent }} />
      {[0,1,2,3].map(i => (
        <div key={i} className="pxm-server-blade" style={{ background: colors.body }}>
          <div className={cn("pxm-server-led", animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? (i % 3 === 0 ? colors.led : i % 3 === 1 ? "#22c55e" : "#fbbf24") : "#374151"), animationDelay: `${i * 100}ms` }} />
          <div className="pxm-server-slots"><span /><span /><span /></div>
        </div>
      ))}
    </div>
  );
}

function PixelContainer({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-container" style={{ boxShadow: animate && !deficit ? `0 0 12px ${colors.glow}` : "none" }}>
      <div className="pxm-cont-roof" style={{ background: colors.accent }} />
      <div className="pxm-cont-body" style={{ background: colors.body }}>
        <div className="pxm-cont-stripes" />
        <div className="pxm-cont-fans">
          <div className={cn("pxm-cont-fan", animate && !deficit && "pxm-fan-spin")} />
          <div className={cn("pxm-cont-fan", animate && !deficit && "pxm-fan-spin")} />
        </div>
        <div className="pxm-cont-panel">
          <span className={cn(animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151") }} />
          <span className={cn(animate && !deficit && "pxm-led-blink-delay")} style={{ background: deficit ? "#ef4444" : (animate ? "#22c55e" : "#374151") }} />
          <span className={cn(animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? "#fbbf24" : "#374151") }} />
        </div>
      </div>
      <div className="pxm-cont-base" />
    </div>
  );
}

function PixelMega({ colors, animate, deficit }: { colors: typeof RARITY_COLORS.common; animate: boolean; deficit: boolean }) {
  return (
    <div className="pxm pxm-mega" style={{ boxShadow: animate && !deficit ? `0 0 16px ${colors.glow}` : "none" }}>
      <div className="pxm-mega-core" style={{ background: colors.body, borderColor: colors.accent }}>
        <div className={cn("pxm-mega-ring", animate && !deficit && "pxm-ring-spin")} style={{ borderColor: colors.accent }} />
        <div className={cn("pxm-mega-center", animate && !deficit && "pxm-led-pulse")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151"), boxShadow: animate ? `0 0 8px ${deficit ? "#ef4444" : colors.led}` : "none" }} />
      </div>
      <div className="pxm-mega-nodes">
        {[0,1,2,3].map(i => (
          <div key={i} className={cn("pxm-mega-node", animate && !deficit && "pxm-led-blink")} style={{ background: deficit ? "#ef4444" : (animate ? colors.led : "#374151"), animationDelay: `${i * 250}ms` }} />
        ))}
      </div>
      {animate && !deficit && (
        <div className="pxm-mega-beams">
          {[0,1,2,3].map(i => (
            <div key={i} className="pxm-mega-beam" style={{ background: colors.accent }} />
          ))}
        </div>
      )}
    </div>
  );
}

export function MinerVisual({ minerId, tier, isActive = false, isPowerDeficit = false, size = "md", className }: MinerVisualProps) {
  const { settings } = useSettings();
  const rarity = useMemo(() => getRarityClass(minerId), [minerId]);
  const minerType = useMemo(() => getMinerType(minerId), [minerId]);
  const colors = useMemo(() => RARITY_COLORS[rarity], [rarity]);

  const animate = isActive && settings.animations;
  const deficit = isPowerDeficit;

  const sizeClass = {
    xs: "pxm-xs",
    sm: "pxm-sm",
    md: "pxm-md",
    lg: "pxm-lg",
  }[size];

  return (
    <div className={cn("pxm-wrapper", sizeClass, className)}>
      {minerType === "usb" && <PixelUSB colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "mini" && <PixelMini colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "gpu" && <PixelGPU colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "asic" && <PixelASIC colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "rack" && <PixelRack colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "server" && <PixelServer colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "container" && <PixelContainer colors={colors} animate={animate} deficit={deficit} />}
      {minerType === "mega" && <PixelMega colors={colors} animate={animate} deficit={deficit} />}
    </div>
  );
}
