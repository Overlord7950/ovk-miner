"use client";

import type { DecorItem, DecorKind } from "@/types/game";

interface RoomDecorProps {
  equipped: Partial<Record<DecorKind, DecorItem>>;
  animate: boolean;
}

function DecorSprite({ item, className }: { item: DecorItem; className: string }) {
  return (
    <div className={`dc-sprite ${className}`} title={item.name}>
      <img src={item.image_url ?? ""} alt={item.name} className="px-sprite-img" draggable={false} />
    </div>
  );
}

export function RoomDecor({ equipped, animate }: RoomDecorProps) {
  const { poster, neon, rug } = equipped;

  return (
    <>
      {poster?.image_url && <DecorSprite item={poster} className="dc-sprite-poster" />}
      {poster && !poster.image_url && (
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

      {neon?.image_url && <DecorSprite item={neon} className="dc-sprite-neon" />}
      {neon && !neon.image_url && (
        <div
          className={`dc-neon dc-${neon.key} ${animate ? "dc-neon-on" : ""}`}
          title={neon.name}
        >
          {neon.key === "neon_ovk" && "OVK"}
          {neon.key === "neon_bolt" && <span className="dc-bolt" />}
          {neon.key === "neon_rainbow" && "MINE"}
        </div>
      )}

      {rug?.image_url && <DecorSprite item={rug} className="dc-sprite-rug" />}
      {rug && !rug.image_url && <div className={`dc-rug dc-${rug.key}`} title={rug.name} />}
    </>
  );
}
