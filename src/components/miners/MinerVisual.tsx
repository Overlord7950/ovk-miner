"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface MinerVisualProps {
  minerId: number;
  tier: number;
  isActive?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

type MinerStyle = "usb" | "mini" | "gpu" | "asic" | "rack" | "container" | "datacenter" | "planetary";

function getMinerStyle(tier: number, id: number): MinerStyle {
  if (tier <= 1 && id <= 5) return "usb";
  if (tier <= 2) return "mini";
  if (tier <= 3) return "gpu";
  if (tier <= 4) return "asic";
  if (tier <= 6) return "rack";
  if (tier <= 8) return "container";
  if (tier <= 9) return "datacenter";
  return "planetary";
}

function getColorScheme(tier: number): { primary: string; secondary: string; accent: string; glow: string } {
  const schemes = [
    { primary: "#64748b", secondary: "#475569", accent: "#22c55e", glow: "rgba(34, 197, 94, 0.3)" },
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

function USBMiner({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="usbBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="30" y="25" width="40" height="50" rx="4" fill="url(#usbBody)" />
      <rect x="38" y="15" width="24" height="15" rx="2" fill="#374151" />
      <rect x="42" y="18" width="6" height="8" fill="#1f2937" />
      <rect x="52" y="18" width="6" height="8" fill="#1f2937" />
      <circle cx="50" cy="55" r="6" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-pulse" : ""} />
      {isActive && (
        <circle cx="50" cy="55" r="10" fill="none" stroke={colors.accent} strokeWidth="2" opacity="0.5" className="animate-ping" />
      )}
    </svg>
  );
}

function MiniRig({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="miniBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="15" y="30" width="70" height="45" rx="5" fill="url(#miniBody)" />
      <rect x="20" y="35" width="25" height="20" rx="2" fill="#1f2937" />
      <g className={isActive ? "animate-spin-slow origin-center" : ""} style={{ transformOrigin: "32.5px 45px" }}>
        <circle cx="32.5" cy="45" r="8" fill="#374151" />
        <line x1="32.5" y1="37" x2="32.5" y2="53" stroke="#4b5563" strokeWidth="2" />
        <line x1="24.5" y1="45" x2="40.5" y2="45" stroke="#4b5563" strokeWidth="2" />
      </g>
      <rect x="50" y="35" width="30" height="8" rx="1" fill="#374151" />
      <rect x="50" y="47" width="30" height="8" rx="1" fill="#374151" />
      <circle cx="25" cy="65" r="3" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      <circle cx="35" cy="65" r="3" fill={isActive ? "#ef4444" : "#374151"} className={isActive ? "animate-blink" : ""} />
    </svg>
  );
}

function GPURig({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  const fanPositions = [25, 50, 75];
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="gpuFrame" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#374151" />
          <stop offset="100%" stopColor="#1f2937" />
        </linearGradient>
        <linearGradient id="gpuCard" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="10" y="20" width="80" height="65" rx="4" fill="url(#gpuFrame)" />
      <rect x="15" y="30" width="70" height="40" rx="3" fill="url(#gpuCard)" />
      {fanPositions.map((x, i) => (
        <g key={i} className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: `${x}px 50px` }}>
          <circle cx={x} cy="50" r="12" fill="#1f2937" />
          <circle cx={x} cy="50" r="10" fill="#374151" />
          {[0, 60, 120, 180, 240, 300].map((angle) => (
            <line
              key={angle}
              x1={x}
              y1={50}
              x2={x + 8 * Math.cos((angle * Math.PI) / 180)}
              y2={50 + 8 * Math.sin((angle * Math.PI) / 180)}
              stroke="#6b7280"
              strokeWidth="2"
            />
          ))}
          <circle cx={x} cy="50" r="3" fill="#9ca3af" />
        </g>
      ))}
      <rect x="15" y="75" width="70" height="5" fill="#1f2937" />
      {[20, 30, 40, 50, 60, 70, 80].map((x, i) => (
        <circle key={i} cx={x} cy="77.5" r="1.5" fill={isActive && i % 2 === 0 ? colors.accent : "#374151"} className={isActive && i % 2 === 0 ? "animate-pulse" : ""} />
      ))}
    </svg>
  );
}

function ASICBlock({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="asicBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="10" y="25" width="80" height="55" rx="4" fill="url(#asicBody)" />
      {[15, 25, 35, 45, 55, 65, 75, 85].map((x) => (
        <rect key={x} x={x} y="30" width="3" height="45" rx="1" fill="#1f2937" opacity="0.6" />
      ))}
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "25px 52px" }}>
        <circle cx="25" cy="52" r="15" fill="#1f2937" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            x1="25"
            y1="52"
            x2={25 + 12 * Math.cos((angle * Math.PI) / 180)}
            y2={52 + 12 * Math.sin((angle * Math.PI) / 180)}
            stroke="#4b5563"
            strokeWidth="2"
          />
        ))}
      </g>
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "75px 52px" }}>
        <circle cx="75" cy="52" r="15" fill="#1f2937" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            x1="75"
            y1="52"
            x2={75 + 12 * Math.cos((angle * Math.PI) / 180)}
            y2={52 + 12 * Math.sin((angle * Math.PI) / 180)}
            stroke="#4b5563"
            strokeWidth="2"
          />
        ))}
      </g>
      <rect x="40" y="40" width="20" height="25" rx="2" fill="#1f2937" />
      <text x="50" y="57" textAnchor="middle" fill={colors.accent} fontSize="10" fontWeight="bold">ASIC</text>
      {isActive && (
        <rect x="10" y="25" width="80" height="55" rx="4" fill="none" stroke={colors.accent} strokeWidth="2" opacity="0.5" className="animate-pulse" />
      )}
    </svg>
  );
}

function ServerRack({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="rackFrame" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#374151" />
          <stop offset="100%" stopColor="#1f2937" />
        </linearGradient>
        <linearGradient id="rackUnit" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="15" y="10" width="70" height="80" rx="3" fill="url(#rackFrame)" />
      {[15, 30, 45, 60].map((y, i) => (
        <g key={i}>
          <rect x="20" y={y} width="60" height="12" rx="2" fill="url(#rackUnit)" />
          <circle cx="30" cy={y + 6} r="3" fill={isActive ? (i % 2 === 0 ? colors.accent : "#ef4444") : "#1f2937"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${i * 200}ms` }} />
          <rect x="40" y={y + 2} width="35" height="2" fill="#1f2937" />
          <rect x="40" y={y + 6} width="25" height="2" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-pulse" : ""} />
        </g>
      ))}
      <rect x="20" y="78" width="60" height="8" rx="2" fill="#1f2937" />
      {[30, 40, 50, 60, 70].map((x, i) => (
        <circle key={i} cx={x} cy="82" r="2" fill={isActive && i < 3 ? colors.accent : "#374151"} className={isActive && i < 3 ? "animate-pulse" : ""} />
      ))}
    </svg>
  );
}

function ContainerFarm({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="containerBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
      </defs>
      <rect x="5" y="30" width="90" height="50" rx="4" fill="url(#containerBody)" />
      {[10, 25, 40, 55, 70, 85].map((x) => (
        <rect key={x} x={x} y="30" width="3" height="50" fill={colors.secondary} opacity="0.5" />
      ))}
      <rect x="10" y="35" width="20" height="20" rx="2" fill="#1f2937" />
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "20px 45px" }}>
        <circle cx="20" cy="45" r="8" fill="#374151" />
        {[0, 90, 180, 270].map((angle) => (
          <line
            key={angle}
            x1="20"
            y1="45"
            x2={20 + 6 * Math.cos((angle * Math.PI) / 180)}
            y2={45 + 6 * Math.sin((angle * Math.PI) / 180)}
            stroke="#6b7280"
            strokeWidth="2"
          />
        ))}
      </g>
      <rect x="70" y="35" width="20" height="20" rx="2" fill="#1f2937" />
      <g className={isActive ? "animate-spin-fast" : ""} style={{ transformOrigin: "80px 45px" }}>
        <circle cx="80" cy="45" r="8" fill="#374151" />
        {[0, 90, 180, 270].map((angle) => (
          <line
            key={angle}
            x1="80"
            y1="45"
            x2={80 + 6 * Math.cos((angle * Math.PI) / 180)}
            y2={45 + 6 * Math.sin((angle * Math.PI) / 180)}
            stroke="#6b7280"
            strokeWidth="2"
          />
        ))}
      </g>
      <rect x="35" y="60" width="30" height="15" rx="2" fill="#1f2937" />
      <text x="50" y="71" textAnchor="middle" fill={colors.accent} fontSize="8" fontWeight="bold">FARM</text>
      {[15, 25, 35, 65, 75, 85].map((x, i) => (
        <circle key={i} cx={x} cy="70" r="2" fill={isActive ? (i % 3 === 0 ? colors.accent : i % 3 === 1 ? "#22c55e" : "#ef4444") : "#374151"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${i * 100}ms` }} />
      ))}
      {isActive && (
        <rect x="5" y="30" width="90" height="50" rx="4" fill="none" stroke={colors.glow} strokeWidth="3" className="animate-glow" />
      )}
    </svg>
  );
}

function Datacenter({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="dcBase" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#374151" />
          <stop offset="100%" stopColor="#1f2937" />
        </linearGradient>
        <linearGradient id="dcUnit" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.secondary} />
        </linearGradient>
        <filter id="dcGlow">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x="5" y="15" width="40" height="75" rx="3" fill="url(#dcBase)" />
      <rect x="55" y="15" width="40" height="75" rx="3" fill="url(#dcBase)" />
      {[20, 35, 50, 65].map((y, i) => (
        <g key={`left-${i}`}>
          <rect x="10" y={y} width="30" height="10" rx="1" fill="url(#dcUnit)" />
          <circle cx="15" cy={y + 5} r="2" fill={isActive ? colors.accent : "#1f2937"} className={isActive ? "animate-pulse" : ""} style={{ animationDelay: `${i * 150}ms` }} />
          <rect x="20" y={y + 2} width="15" height="2" fill={isActive ? colors.accent : "#1f2937"} opacity="0.7" />
        </g>
      ))}
      {[20, 35, 50, 65].map((y, i) => (
        <g key={`right-${i}`}>
          <rect x="60" y={y} width="30" height="10" rx="1" fill="url(#dcUnit)" />
          <circle cx="65" cy={y + 5} r="2" fill={isActive ? (i % 2 === 0 ? "#22c55e" : "#ef4444") : "#1f2937"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${i * 200}ms` }} />
          <rect x="70" y={y + 2} width="15" height="2" fill={isActive ? colors.accent : "#1f2937"} opacity="0.7" />
        </g>
      ))}
      <path d="M45 40 L50 35 L55 40 L50 45 Z" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      <line x1="50" y1="45" x2="50" y2="55" stroke={isActive ? colors.accent : "#374151"} strokeWidth="2" strokeDasharray={isActive ? "4 2" : "0"} className={isActive ? "animate-dash" : ""} />
      <path d="M45 55 L50 50 L55 55 L50 60 Z" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      {isActive && (
        <>
          <rect x="5" y="15" width="40" height="75" rx="3" fill="none" stroke={colors.glow} strokeWidth="2" filter="url(#dcGlow)" className="animate-glow" />
          <rect x="55" y="15" width="40" height="75" rx="3" fill="none" stroke={colors.glow} strokeWidth="2" filter="url(#dcGlow)" className="animate-glow" />
        </>
      )}
    </svg>
  );
}

function PlanetaryNode({ colors, isActive }: { colors: ReturnType<typeof getColorScheme>; isActive: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id="planetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="50%" stopColor={colors.secondary} />
          <stop offset="100%" stopColor={colors.primary} />
        </linearGradient>
        <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.accent} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
        <filter id="planetGlow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="50" cy="50" r="35" fill="url(#planetGrad)" />
      <ellipse cx="50" cy="50" rx="40" ry="12" fill="none" stroke={colors.accent} strokeWidth="2" opacity="0.6" className={isActive ? "animate-spin-slow" : ""} style={{ transformOrigin: "50px 50px" }} />
      <ellipse cx="50" cy="50" rx="45" ry="8" fill="none" stroke={colors.primary} strokeWidth="1" opacity="0.4" className={isActive ? "animate-spin-reverse" : ""} style={{ transformOrigin: "50px 50px" }} />
      {isActive && (
        <circle cx="50" cy="50" r="20" fill="url(#coreGlow)" className="animate-pulse" />
      )}
      <circle cx="50" cy="50" r="12" fill="#1f2937" />
      <circle cx="50" cy="50" r="8" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-pulse" : ""} />
      {[0, 72, 144, 216, 288].map((angle) => {
        const x = 50 + 30 * Math.cos((angle * Math.PI) / 180);
        const y = 50 + 30 * Math.sin((angle * Math.PI) / 180);
        return (
          <circle key={angle} cx={x} cy={y} r="4" fill={isActive ? colors.accent : "#374151"} className={isActive ? "animate-blink" : ""} style={{ animationDelay: `${angle}ms` }} />
        );
      })}
      {isActive && (
        <circle cx="50" cy="50" r="40" fill="none" stroke={colors.glow} strokeWidth="3" filter="url(#planetGlow)" className="animate-glow" />
      )}
    </svg>
  );
}

export function MinerVisual({ minerId, tier, isActive = false, size = "md", className }: MinerVisualProps) {
  const style = useMemo(() => getMinerStyle(tier, minerId), [tier, minerId]);
  const colors = useMemo(() => getColorScheme(tier), [tier]);

  const sizeClasses = {
    sm: "w-12 h-12",
    md: "w-20 h-20",
    lg: "w-28 h-28",
  };

  const visualProps = { colors, isActive };

  return (
    <div className={cn(sizeClasses[size], "relative", isActive && "drop-shadow-lg", className)}>
      {style === "usb" && <USBMiner {...visualProps} />}
      {style === "mini" && <MiniRig {...visualProps} />}
      {style === "gpu" && <GPURig {...visualProps} />}
      {style === "asic" && <ASICBlock {...visualProps} />}
      {style === "rack" && <ServerRack {...visualProps} />}
      {style === "container" && <ContainerFarm {...visualProps} />}
      {style === "datacenter" && <Datacenter {...visualProps} />}
      {style === "planetary" && <PlanetaryNode {...visualProps} />}
    </div>
  );
}
