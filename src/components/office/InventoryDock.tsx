"use client";

import { useGame } from "@/context/GameContext";
import { useOfficeUi } from "@/context/OfficeUiContext";
import { cn } from "@/lib/utils";
import { getMergeOptions } from "@/lib/game/merge";

export function PixelCrateIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("pxi-crate", className)} shapeRendering="crispEdges" aria-hidden>
      <rect x="5" y="1" width="6" height="1" className="pxi-o" />
      <rect x="5" y="1" width="1" height="3" className="pxi-o" />
      <rect x="10" y="1" width="1" height="3" className="pxi-o" />
      <rect x="1" y="3" width="14" height="12" className="pxi-o" />
      <rect x="2" y="4" width="12" height="10" className="pxi-wood" />
      <rect x="2" y="4" width="12" height="3" className="pxi-lid" />
      <rect x="2" y="7" width="12" height="1" className="pxi-dark" />
      <rect x="2" y="10" width="12" height="1" className="pxi-dark" />
      <rect x="2" y="4" width="2" height="2" className="pxi-metal" />
      <rect x="12" y="4" width="2" height="2" className="pxi-metal" />
      <rect x="2" y="12" width="2" height="2" className="pxi-metal" />
      <rect x="12" y="12" width="2" height="2" className="pxi-metal" />
      <rect x="7" y="6" width="2" height="3" className="pxi-gold" />
    </svg>
  );
}

export function InventoryDock({ className }: { className?: string }) {
  const { stats, miners } = useGame();
  const { inventoryOpen, toggleInventory } = useOfficeUi();
  const count = stats?.inventoryMiners.length ?? 0;
  const mergeable = stats ? getMergeOptions(stats.inventoryMiners, miners).length : 0;

  return (
    <button
      type="button"
      className={cn("inv-dock", inventoryOpen && "inv-dock-on", className)}
      onClick={toggleInventory}
      aria-expanded={inventoryOpen}
      aria-label={`Инвентарь: ${count} предметов`}
      title={mergeable > 0 ? `Инвентарь · готово к слиянию: ${mergeable}` : "Инвентарь майнеров и стоек"}
    >
      <PixelCrateIcon className="inv-dock-icon" />
      <span className="inv-dock-label">Инвентарь</span>
      <span className={cn("inv-dock-count", count === 0 && "inv-dock-count-empty")}>{count > 999 ? "999+" : count}</span>
      {mergeable > 0 && <span className="inv-dock-merge">3/3</span>}
    </button>
  );
}
