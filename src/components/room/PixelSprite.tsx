"use client";

import { memo } from "react";
import type { IPixelFrame } from "@/lib/pixel/canvas";
import { cn } from "@/lib/utils";

interface PixelSpriteProps {
  frame: IPixelFrame;
  scale: number;
  className?: string;
  title?: string;
}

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
