"use client";

import { memo } from "react";
import type { IPixelFrame } from "@/lib/pixel/canvas";
import { cn } from "@/lib/utils";

interface PixelSpriteProps {
  frame: IPixelFrame;
  /** CSS pixels per art pixel (shared across the room, see usePixelScale) */
  scale: number;
  className?: string;
  title?: string;
}

/**
 * Renders a pixel-art frame as crisp SVG rectangles.
 * Size is always a whole number of art pixels × the shared room scale,
 * so every sprite in the room sits on the same pixel grid.
 */
export const PixelSprite = memo(function PixelSprite({ frame, scale, className, title }: PixelSpriteProps) {
  return (
    <svg
      className={cn("px-sprite", className)}
      width={frame.w * scale}
      height={frame.h * scale}
      viewBox={`0 0 ${frame.w} ${frame.h}`}
      shapeRendering="crispEdges"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {frame.layers.map((layer, li) => (
        <g key={li}>
          {layer.paths.map((p) => (
            <path key={p.color} fill={p.color} d={p.d} />
          ))}
        </g>
      ))}
    </svg>
  );
});
