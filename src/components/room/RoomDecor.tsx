"use client";

import type { DecorItem, DecorKind } from "@/types/game";

interface RoomDecorProps {
  equipped: Partial<Record<DecorKind, DecorItem>>;
  animate: boolean;
}

/**
 * Купленный декор, нарисованный CSS-пикселями поверх комнаты.
 * Стены и пол меняются через data-атрибуты на .rc-room (см. night-cycle.css).
 */
export function RoomDecor({ equipped, animate }: RoomDecorProps) {
  const { poster, neon, rug } = equipped;

  return (
    <>
      {poster && (
        <div className={`dc-poster dc-${poster.key}`} title={poster.name}>
          <div className="dc-poster-inner">
            {poster.key === "poster_hodl" && <span className="dc-poster-text">HODL</span>}
            {poster.key === "poster_moon" && (
              <>
                <span className="dc-moon" />
                <span className="dc-rocket" />
              </>
            )}
            {poster.key === "poster_matrix" && (
              <>
                <span className="dc-matrix-col" style={{ left: "15%", animationDelay: "0s" }} />
                <span className="dc-matrix-col" style={{ left: "45%", animationDelay: "0.6s" }} />
                <span className="dc-matrix-col" style={{ left: "75%", animationDelay: "1.2s" }} />
              </>
            )}
          </div>
        </div>
      )}

      {neon && (
        <div
          className={`dc-neon dc-${neon.key} ${animate ? "dc-neon-on" : ""}`}
          title={neon.name}
        >
          {neon.key === "neon_ovk" && "OVK"}
          {neon.key === "neon_bolt" && <span className="dc-bolt" />}
          {neon.key === "neon_rainbow" && "MINE"}
        </div>
      )}

      {rug && <div className={`dc-rug dc-${rug.key}`} title={rug.name} />}
    </>
  );
}
