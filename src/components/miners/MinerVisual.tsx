"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";

interface MinerVisualProps {
  minerId: number;
  tier: number;
  isActive?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const TIER_COLORS: Record<number, { body: string; accent: string; led: string; glow: string }> = {
  1: { body: "#4b5563", accent: "#6b7280", led: "#22c55e", glow: "rgba(34,197,94,0.4)" },
  2: { body: "#2563eb", accent: "#3b82f6", led: "#60a5fa", glow: "rgba(96,165,250,0.4)" },
  3: { body: "#7c3aed", accent: "#8b5cf6", led: "#a78bfa", glow: "rgba(167,139,250,0.4)" },
  4: { body: "#d97706", accent: "#f59e0b", led: "#fbbf24", glow: "rgba(251,191,36,0.4)" },
  5: { body: "#dc2626", accent: "#ef4444", led: "#f87171", glow: "rgba(248,113,113,0.4)" },
  6: { body: "#db2777", accent: "#ec4899", led: "#f472b6", glow: "rgba(244,114,182,0.4)" },
  7: { body: "#0d9488", accent: "#14b8a6", led: "#2dd4bf", glow: "rgba(45,212,191,0.4)" },
  8: { body: "#ea580c", accent: "#f97316", led: "#fb923c", glow: "rgba(251,146,60,0.5)" },
  9: { body: "#0891b2", accent: "#06b6d4", led: "#22d3ee", glow: "rgba(34,211,238,0.5)" },
  10: { body: "#ca8a04", accent: "#eab308", led: "#facc15", glow: "rgba(250,204,21,0.6)" },
};

type MinerType = "usb" | "mini" | "gpu" | "asic" | "rack" | "server" | "container" | "mega";

function getMinerType(tier: number, id: number): MinerType {
  if (tier === 1 && id <= 5) return "usb";
  if (tier <= 2) return "mini";
  if (tier <= 3) return "gpu";
  if (tier <= 4) return "asic";
  if (tier <= 6) return "rack";
  if (tier <= 8) return "server";
  if (tier <= 9) return "container";
  return "mega";
}

function PixelUSB({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-usb">
      <div className="pxm-usb-plug" />
      <div className="pxm-usb-body" style={{ background: colors.body }}>
        <div className={cn("pxm-usb-led", animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151", boxShadow: animate ? `0 0 4px ${colors.led}` : "none" }} />
      </div>
    </div>
  );
}

function PixelMini({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-mini">
      <div className="pxm-mini-top" style={{ background: colors.accent }} />
      <div className="pxm-mini-body" style={{ background: colors.body }}>
        <div className={cn("pxm-mini-fan", animate && "pxm-fan-spin")} />
        <div className="pxm-mini-vents">
          <span /><span /><span />
        </div>
      </div>
      <div className="pxm-mini-leds">
        <div className={cn(animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151" }} />
        <div className={cn(animate && "pxm-led-blink-delay")} style={{ background: animate ? "#ef4444" : "#374151" }} />
      </div>
    </div>
  );
}

function PixelGPU({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-gpu">
      <div className="pxm-gpu-top" style={{ background: colors.accent }} />
      <div className="pxm-gpu-body" style={{ background: colors.body }}>
        <div className="pxm-gpu-fans">
          <div className={cn("pxm-gpu-fan", animate && "pxm-fan-spin")}><span /><span /></div>
          <div className={cn("pxm-gpu-fan", animate && "pxm-fan-spin")}><span /><span /></div>
        </div>
      </div>
      <div className="pxm-gpu-bottom">
        <div className="pxm-gpu-ports"><span /><span /><span /></div>
        <div className={cn("pxm-gpu-led", animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151", boxShadow: animate ? `0 0 3px ${colors.led}` : "none" }} />
      </div>
    </div>
  );
}

function PixelASIC({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-asic" style={{ boxShadow: animate ? `0 0 8px ${colors.glow}` : "none" }}>
      <div className="pxm-asic-top" style={{ background: colors.accent }}>
        <span className="pxm-asic-label">ASIC</span>
      </div>
      <div className="pxm-asic-body" style={{ background: colors.body }}>
        <div className="pxm-asic-grille" />
        <div className={cn("pxm-asic-fan", animate && "pxm-fan-spin")}><span /><span /><span /><span /></div>
        <div className={cn("pxm-asic-fan", animate && "pxm-fan-spin")}><span /><span /><span /><span /></div>
      </div>
      <div className="pxm-asic-leds">
        {[0,1,2,3].map(i => (
          <div key={i} className={cn(animate && "pxm-led-blink")} style={{ background: animate ? (i % 2 === 0 ? colors.led : "#22c55e") : "#374151", animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

function PixelRack({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-rack">
      <div className="pxm-rack-frame" style={{ borderColor: colors.accent }}>
        {[0,1,2].map(i => (
          <div key={i} className="pxm-rack-unit" style={{ background: colors.body }}>
            <div className={cn("pxm-rack-led", animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151", animationDelay: `${i * 200}ms` }} />
            <div className="pxm-rack-bar" style={{ background: animate ? colors.accent : "#374151", width: animate ? "70%" : "30%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PixelServer({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-server" style={{ boxShadow: animate ? `0 0 10px ${colors.glow}` : "none" }}>
      <div className="pxm-server-top" style={{ background: colors.accent }} />
      {[0,1,2,3].map(i => (
        <div key={i} className="pxm-server-blade" style={{ background: colors.body }}>
          <div className={cn("pxm-server-led", animate && "pxm-led-blink")} style={{ background: animate ? (i % 3 === 0 ? colors.led : i % 3 === 1 ? "#22c55e" : "#ef4444") : "#374151", animationDelay: `${i * 100}ms` }} />
          <div className="pxm-server-slots"><span /><span /><span /></div>
        </div>
      ))}
    </div>
  );
}

function PixelContainer({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-container" style={{ boxShadow: animate ? `0 0 12px ${colors.glow}` : "none" }}>
      <div className="pxm-cont-roof" style={{ background: colors.accent }} />
      <div className="pxm-cont-body" style={{ background: colors.body }}>
        <div className="pxm-cont-stripes" />
        <div className="pxm-cont-fans">
          <div className={cn("pxm-cont-fan", animate && "pxm-fan-spin")} />
          <div className={cn("pxm-cont-fan", animate && "pxm-fan-spin")} />
        </div>
        <div className="pxm-cont-panel">
          <span className={cn(animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151" }} />
          <span className={cn(animate && "pxm-led-blink-delay")} style={{ background: animate ? "#22c55e" : "#374151" }} />
          <span className={cn(animate && "pxm-led-blink")} style={{ background: animate ? "#ef4444" : "#374151" }} />
        </div>
      </div>
      <div className="pxm-cont-base" />
    </div>
  );
}

function PixelMega({ colors, animate }: { colors: typeof TIER_COLORS[1]; animate: boolean }) {
  return (
    <div className="pxm pxm-mega" style={{ boxShadow: animate ? `0 0 16px ${colors.glow}` : "none" }}>
      <div className="pxm-mega-core" style={{ background: colors.body, borderColor: colors.accent }}>
        <div className={cn("pxm-mega-ring", animate && "pxm-ring-spin")} style={{ borderColor: colors.accent }} />
        <div className={cn("pxm-mega-center", animate && "pxm-led-pulse")} style={{ background: animate ? colors.led : "#374151", boxShadow: animate ? `0 0 8px ${colors.led}` : "none" }} />
      </div>
      <div className="pxm-mega-nodes">
        {[0,1,2,3].map(i => (
          <div key={i} className={cn("pxm-mega-node", animate && "pxm-led-blink")} style={{ background: animate ? colors.led : "#374151", animationDelay: `${i * 250}ms` }} />
        ))}
      </div>
      {animate && (
        <div className="pxm-mega-beams">
          {[0,1,2,3].map(i => (
            <div key={i} className="pxm-mega-beam" style={{ background: colors.accent }} />
          ))}
        </div>
      )}
    </div>
  );
}

export function MinerVisual({ minerId, tier, isActive = false, size = "md", className }: MinerVisualProps) {
  const { settings } = useSettings();
  const minerType = useMemo(() => getMinerType(tier, minerId), [tier, minerId]);
  const colors = useMemo(() => TIER_COLORS[tier] || TIER_COLORS[1], [tier]);

  const animate = isActive && settings.animations;

  const sizeClass = {
    xs: "pxm-xs",
    sm: "pxm-sm",
    md: "pxm-md",
    lg: "pxm-lg",
  }[size];

  return (
    <div className={cn("pxm-wrapper", sizeClass, className)}>
      {minerType === "usb" && <PixelUSB colors={colors} animate={animate} />}
      {minerType === "mini" && <PixelMini colors={colors} animate={animate} />}
      {minerType === "gpu" && <PixelGPU colors={colors} animate={animate} />}
      {minerType === "asic" && <PixelASIC colors={colors} animate={animate} />}
      {minerType === "rack" && <PixelRack colors={colors} animate={animate} />}
      {minerType === "server" && <PixelServer colors={colors} animate={animate} />}
      {minerType === "container" && <PixelContainer colors={colors} animate={animate} />}
      {minerType === "mega" && <PixelMega colors={colors} animate={animate} />}
    </div>
  );
}
