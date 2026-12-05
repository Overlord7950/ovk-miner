"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface GeneratorVisualProps {
  generatorId: number;
  tier: number;
  iconKey: string;
  isActive?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

function getColorScheme(tier: number): { primary: string; secondary: string; accent: string; glow: string } {
  const schemes = [
    { primary: "#64748b", secondary: "#475569", accent: "#fbbf24", glow: "rgba(251, 191, 36, 0.3)" },
    { primary: "#3b82f6", secondary: "#2563eb", accent: "#60a5fa", glow: "rgba(96, 165, 250, 0.3)" },
    { primary: "#8b5cf6", secondary: "#7c3aed", accent: "#a78bfa", glow: "rgba(167, 139, 250, 0.3)" },
    { primary: "#f59e0b", secondary: "#d97706", accent: "#fbbf24", glow: "rgba(251, 191, 36, 0.3)" },
    { primary: "#ef4444", secondary: "#dc2626", accent: "#f87171", glow: "rgba(248, 113, 113, 0.3)" },
    { primary: "#ec4899", secondary: "#db2777", accent: "#f472b6", glow: "rgba(244, 114, 182, 0.3)" },
    { primary: "#14b8a6", secondary: "#0d9488", accent: "#2dd4bf", glow: "rgba(45, 212, 191, 0.3)" },
    { primary: "#f97316", secondary: "#ea580c", accent: "#fb923c", glow: "rgba(251, 146, 60, 0.3)" },
    { primary: "#06b6d4", secondary: "#0891b2", accent: "#22d3ee", glow: "rgba(34, 211, 238, 0.3)" },
    { primary: "#eab308", secondary: "#ca8a04", accent: "#facc15", glow: "rgba(250, 204, 21, 0.4)" },
  ];
  return schemes[Math.min(tier - 1, 9)];
}

function HandCrank({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="crankBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="30" y="35" width="40" height="40" rx="4" fill="url(#crankBody)" />
      <circle cx="50" cy="55" r="12" fill="#374151" />
      <g className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "50px 55px" }}>
        <circle cx="50" cy="55" r="8" fill={colors.secondary} />
        <rect x="48" y="30" width="4" height="20" rx="2" fill={colors.accent} />
        <circle cx="50" cy="28" r="6" fill={colors.primary} />
      </g>
      <circle cx="50" cy="55" r="3" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-pulse" : ""} />
      <rect x="70" y="50" width="15" height="10" rx="2" fill="#374151" />
      <circle cx="82" cy="55" r="2" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-blink" : ""} />
    </svg>
  );
}

function PedalGenerator({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="pedalBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="20" y="25" width="60" height="45" rx="5" fill="url(#pedalBody)" />
      <ellipse cx="50" cy="80" rx="25" ry="8" fill="#374151" />
      <g className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "35px 50px" }}>
        <circle cx="35" cy="50" r="15" fill="#374151" />
        <line x1="35" y1="35" x2="35" y2="65" stroke={colors.accent} strokeWidth="3" />
        <line x1="20" y1="50" x2="50" y2="50" stroke={colors.accent} strokeWidth="3" />
      </g>
      <g className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "65px 50px" }}>
        <circle cx="65" cy="50" r="12" fill="#374151" />
        <line x1="65" y1="38" x2="65" y2="62" stroke={colors.secondary} strokeWidth="2" />
        <line x1="53" y1="50" x2="77" y2="50" stroke={colors.secondary} strokeWidth="2" />
      </g>
      <rect x="42" y="30" width="16" height="8" rx="2" fill="#1f2937" />
      <circle cx="50" cy="34" r="2" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
    </svg>
  );
}

function SolarPanel({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="solarPanel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e3a5f" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      <polygon points="10,65 50,20 90,65" fill={colors.primary} />
      <rect x="15" y="35" width="70" height="45" rx="2" fill="url(#solarPanel)" />
      {[20, 35, 50, 65].map((x) => (
        <line key={x} x1={x} y1="35" x2={x} y2="80" stroke={colors.secondary} strokeWidth="1" />
      ))}
      {[45, 55, 65, 75].map((y) => (
        <line key={y} x1="15" y1={y} x2="85" y2={y} stroke={colors.secondary} strokeWidth="1" />
      ))}
      {isActive && (
        <>
          <circle cx="50" cy="10" r="8" fill={colors.accent} className="animate-pulse" />
          {[30, 60, 90, 120, 150].map((angle) => {
            const x = 50 + 15 * Math.cos((angle * Math.PI) / 180);
            const y = 10 + 15 * Math.sin((angle * Math.PI) / 180);
            return <line key={angle} x1="50" y1="10" x2={x} y2={y} stroke={colors.accent} strokeWidth="2" className="animate-pulse" />;
          })}
        </>
      )}
      <rect x="45" y="82" width="10" height="8" fill={colors.primary} />
      <circle cx="50" cy="88" r="2" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-blink" : ""} />
    </svg>
  );
}

function WindTurbine({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <rect x="47" y="40" width="6" height="50" fill={colors.primary} />
      <ellipse cx="50" cy="92" rx="15" ry="4" fill="#374151" />
      <circle cx="50" cy="40" r="8" fill={colors.secondary} />
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "50px 40px" }}>
        <rect x="47" y="10" width="6" height="30" rx="3" fill={colors.primary} />
        <rect x="47" y="10" width="6" height="30" rx="3" fill={colors.primary} transform="rotate(120 50 40)" />
        <rect x="47" y="10" width="6" height="30" rx="3" fill={colors.primary} transform="rotate(240 50 40)" />
      </g>
      <circle cx="50" cy="40" r="5" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-pulse" : ""} />
      <rect x="55" y="60" width="8" height="6" rx="1" fill="#374151" />
      <circle cx="61" cy="63" r="1.5" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-blink" : ""} />
    </svg>
  );
}

function DieselGenerator({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="dieselBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="10" y="30" width="80" height="50" rx="4" fill="url(#dieselBody)" />
      <rect x="15" y="35" width="30" height="25" rx="2" fill="#1f2937" />
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "30px 47px" }}>
        <circle cx="30" cy="47" r="10" fill="#374151" />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <line
            key={angle}
            x1="30"
            y1="47"
            x2={30 + 8 * Math.cos((angle * Math.PI) / 180)}
            y2={47 + 8 * Math.sin((angle * Math.PI) / 180)}
            stroke="#6b7280"
            strokeWidth="2"
          />
        ))}
      </g>
      <rect x="50" y="35" width="35" height="20" rx="2" fill="#374151" />
      {[55, 65, 75].map((x) => (
        <rect key={x} x={x} y="38" width="4" height="14" rx="1" fill={colors.secondary} />
      ))}
      {isActive && (
        <g>
          <ellipse cx="85" cy="25" rx="5" ry="8" fill="#6b7280" opacity="0.5" className="animate-float" />
          <ellipse cx="88" cy="20" rx="4" ry="6" fill="#6b7280" opacity="0.3" className="animate-float" style={{ animationDelay: "200ms" }} />
        </g>
      )}
      <rect x="15" y="65" width="70" height="10" rx="2" fill="#1f2937" />
      {[25, 40, 55, 70].map((x, i) => (
        <circle key={x} cx={x} cy="70" r="2" fill={isActive && i < 3 ? colors.accent : "#374151"} className={isActive && i < 3 ? "animate-blink" : ""} style={{ animationDelay: `${i * 100}ms` }} />
      ))}
    </svg>
  );
}

function GasTurbine({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="turbineBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="50" rx="35" ry="20" fill="url(#turbineBody)" />
      <rect x="15" y="40" width="70" height="20" fill={colors.secondary} />
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "30px 50px" }}>
        <circle cx="30" cy="50" r="12" fill="#1f2937" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            x1="30"
            y1="50"
            x2={30 + 10 * Math.cos((angle * Math.PI) / 180)}
            y2={50 + 10 * Math.sin((angle * Math.PI) / 180)}
            stroke={colors.accent}
            strokeWidth="2"
          />
        ))}
      </g>
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "70px 50px" }}>
        <circle cx="70" cy="50" r="12" fill="#1f2937" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            x1="70"
            y1="50"
            x2={70 + 10 * Math.cos((angle * Math.PI) / 180)}
            y2={50 + 10 * Math.sin((angle * Math.PI) / 180)}
            stroke={colors.accent}
            strokeWidth="2"
          />
        ))}
      </g>
      <rect x="45" y="35" width="10" height="30" rx="2" fill="#1f2937" />
      <circle cx="50" cy="50" r="4" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      {isActive && (
        <>
          <ellipse cx="90" cy="45" rx="8" ry="4" fill={colors.accent} opacity="0.3" className="animate-pulse" />
          <ellipse cx="92" cy="55" rx="6" ry="3" fill={colors.accent} opacity="0.2" className="animate-pulse" style={{ animationDelay: "100ms" }} />
        </>
      )}
    </svg>
  );
}

function HydroGenerator({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="hydroBase" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
        <linearGradient id="water" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <rect x="10" y="40" width="80" height="40" rx="4" fill="url(#hydroBase)" />
      <rect x="15" y="20" width="20" height="25" rx="2" fill="url(#water)" />
      {isActive && (
        <g>
          <rect x="17" y="22" width="4" height="21" fill="#60a5fa" opacity="0.6" className="animate-float" />
          <rect x="23" y="24" width="4" height="19" fill="#60a5fa" opacity="0.4" className="animate-float" style={{ animationDelay: "150ms" }} />
          <rect x="29" y="23" width="4" height="20" fill="#60a5fa" opacity="0.5" className="animate-float" style={{ animationDelay: "300ms" }} />
        </g>
      )}
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "50px 60px" }}>
        <circle cx="50" cy="60" r="15" fill="#1f2937" />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <path
            key={angle}
            d={`M 50 60 L ${50 + 12 * Math.cos((angle * Math.PI) / 180)} ${60 + 12 * Math.sin((angle * Math.PI) / 180)} A 6 6 0 0 1 ${50 + 12 * Math.cos(((angle + 30) * Math.PI) / 180)} ${60 + 12 * Math.sin(((angle + 30) * Math.PI) / 180)} Z`}
            fill={colors.accent}
          />
        ))}
      </g>
      <circle cx="50" cy="60" r="5" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      <rect x="70" y="45" width="15" height="20" rx="2" fill="#374151" />
      {[73, 78, 83].map((x, i) => (
        <circle key={x} cx={x} cy="55" r="2" fill={isActive ? (i === 0 ? colors.accent : i === 1 ? "#22c55e" : "#ef4444") : "#1f2937"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${i * 100}ms` }} />
      ))}
    </svg>
  );
}

function NuclearReactor({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="reactorBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
        <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.accent} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="80" rx="35" ry="10" fill="#374151" />
      <path d="M20 80 Q20 30 50 20 Q80 30 80 80 Z" fill="url(#reactorBody)" />
      <ellipse cx="50" cy="25" rx="15" ry="8" fill={colors.secondary} />
      {isActive && (
        <g>
          <ellipse cx="50" cy="15" rx="8" ry="12" fill="#6b7280" opacity="0.3" className="animate-float" />
          <ellipse cx="45" cy="10" rx="6" ry="10" fill="#6b7280" opacity="0.2" className="animate-float" style={{ animationDelay: "200ms" }} />
          <ellipse cx="55" cy="12" rx="5" ry="8" fill="#6b7280" opacity="0.2" className="animate-float" style={{ animationDelay: "400ms" }} />
        </g>
      )}
      <circle cx="50" cy="55" r="15" fill="#1f2937" />
      {isActive && <circle cx="50" cy="55" r="12" fill="url(#coreGlow)" className="animate-pulse" />}
      <g className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "50px 55px" }}>
        <circle cx="50" cy="55" r="8" fill="#374151" />
        <path d="M50 47 L54 55 L50 63 L46 55 Z" fill={colors.accent} />
        <path d="M42 51 L50 55 L42 59 L46 55 Z" fill={colors.accent} />
        <path d="M58 51 L50 55 L58 59 L54 55 Z" fill={colors.accent} />
      </g>
      <rect x="30" y="70" width="40" height="8" rx="2" fill="#374151" />
      {[35, 45, 55, 65].map((x, i) => (
        <circle key={x} cx={x} cy="74" r="2" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${i * 80}ms` }} />
      ))}
      {isActive && (
        <circle cx="50" cy="55" r="20" fill="none" stroke={colors.glow} strokeWidth="2" className="animate-glow" />
      )}
    </svg>
  );
}

function FusionReactor({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="fusionRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
        <radialGradient id="plasmaCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="30%" stopColor={colors.accent} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
        <filter id="fusionGlow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <ellipse cx="50" cy="50" rx="40" ry="15" fill="none" stroke="url(#fusionRing)" strokeWidth="6" className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "50px 50px" }} />
      <ellipse cx="50" cy="50" rx="15" ry="40" fill="none" stroke={colors.secondary} strokeWidth="4" className={isActive ? "animate-spin-reverse" : ""} style={{ transformOrigin: "50px 50px" }} />
      <circle cx="50" cy="50" r="25" fill="#1f2937" />
      {isActive && <circle cx="50" cy="50" r="18" fill="url(#plasmaCore)" className="animate-pulse" filter="url(#fusionGlow)" />}
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "50px 50px" }}>
        {[0, 72, 144, 216, 288].map((angle) => {
          const x = 50 + 10 * Math.cos((angle * Math.PI) / 180);
          const y = 50 + 10 * Math.sin((angle * Math.PI) / 180);
          return <circle key={angle} cx={x} cy={y} r="3" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${angle}ms` }} />;
        })}
      </g>
      <circle cx="50" cy="50" r="5" fill={isActive ? "#fff" : "#6b7280"} className={isActive ? "animate-pulse" : ""} />
      {isActive && (
        <circle cx="50" cy="50" r="35" fill="none" stroke={colors.glow} strokeWidth="3" filter="url(#fusionGlow)" className="animate-glow" />
      )}
    </svg>
  );
}

function ZeroPointGenerator({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="zpFrame" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="50%" stopColor={colors.secondary} />
          <stop offset="100%" stopColor={colors.primary} />
        </linearGradient>
        <radialGradient id="zpCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="20%" stopColor={colors.accent} />
          <stop offset="60%" stopColor={colors.primary} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
        <filter id="zpGlow">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <polygon points="50,5 95,50 50,95 5,50" fill="none" stroke="url(#zpFrame)" strokeWidth="3" className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "50px 50px" }} />
      <polygon points="50,15 85,50 50,85 15,50" fill="none" stroke={colors.secondary} strokeWidth="2" className={isActive ? "animate-spin-reverse" : ""} style={{ transformOrigin: "50px 50px" }} />
      <circle cx="50" cy="50" r="20" fill="#0f172a" />
      {isActive && <circle cx="50" cy="50" r="15" fill="url(#zpCore)" className="animate-pulse" filter="url(#zpGlow)" />}
      {isActive && (
        <g>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
            const innerX = 50 + 8 * Math.cos((angle * Math.PI) / 180);
            const innerY = 50 + 8 * Math.sin((angle * Math.PI) / 180);
            const outerX = 50 + 35 * Math.cos((angle * Math.PI) / 180);
            const outerY = 50 + 35 * Math.sin((angle * Math.PI) / 180);
            return (
              <line
                key={angle}
                x1={innerX}
                y1={innerY}
                x2={outerX}
                y2={outerY}
                stroke={colors.accent}
                strokeWidth="1"
                opacity="0.6"
                className="animate-pulse"
                style={{ animationDelay: `${angle * 2}ms` }}
              />
            );
          })}
        </g>
      )}
      <circle cx="50" cy="50" r="6" fill={isActive ? "#fff" : "#6b7280"} className={isActive ? "animate-pulse" : ""} />
      {[0, 90, 180, 270].map((angle) => {
        const x = 50 + 25 * Math.cos((angle * Math.PI) / 180);
        const y = 50 + 25 * Math.sin((angle * Math.PI) / 180);
        return (
          <circle
            key={angle}
            cx={x}
            cy={y}
            r="4"
            fill={isActive ? colors.accent : "#374151"}
            className={isActive ? "animate-blink" : ""}
            style={{ animationDelay: `${angle}ms` }}
          />
        );
      })}
      {isActive && (
        <>
          <circle cx="50" cy="50" r="30" fill="none" stroke={colors.glow} strokeWidth="2" filter="url(#zpGlow)" className="animate-glow" />
          <circle cx="50" cy="50" r="40" fill="none" stroke={colors.accent} strokeWidth="1" opacity="0.3" className="animate-ping" />
        </>
      )}
    </svg>
  );
}

export function GeneratorVisual({ generatorId, tier, iconKey, isActive = false, size = "md", className }: GeneratorVisualProps) {
  const colors = useMemo(() => getColorScheme(tier), [tier]);

  const sizeClasses = {
    sm: "w-12 h-12",
    md: "w-20 h-20",
    lg: "w-28 h-28",
  };

  const visualProps = { colors, isActive };

  const renderGenerator = () => {
    switch (iconKey) {
      case "hand_crank":
        return <HandCrank {...visualProps} />;
      case "pedal":
        return <PedalGenerator {...visualProps} />;
      case "solar":
        return <SolarPanel {...visualProps} />;
      case "wind":
        return <WindTurbine {...visualProps} />;
      case "diesel":
        return <DieselGenerator {...visualProps} />;
      case "gas_turbine":
        return <GasTurbine {...visualProps} />;
      case "hydro":
        return <HydroGenerator {...visualProps} />;
      case "nuclear":
        return <NuclearReactor {...visualProps} />;
      case "fusion":
        return <FusionReactor {...visualProps} />;
      case "zero_point":
        return <ZeroPointGenerator {...visualProps} />;
      default:
        return <HandCrank {...visualProps} />;
    }
  };

  return (
    <div className={cn(sizeClasses[size], "relative", isActive && "drop-shadow-lg", className)}>
      {renderGenerator()}
    </div>
  );
}
