"use client";

import { cn } from "@/lib/utils";

interface PixelCharacterProps {
  x: number;
  y: number;
  direction: "left" | "right" | "up" | "down" | "idle";
  isWalking: boolean;
  walkFrame: number;
}

export function PixelCharacter({ x, y, direction, isWalking, walkFrame }: PixelCharacterProps) {
  const flipX = direction === "left";
  const bobOffset = isWalking ? (walkFrame % 2 === 0 ? -1 : 1) : 0;
  const legOffset = isWalking ? (walkFrame % 2 === 0 ? 2 : -2) : 0;

  return (
    <div
      className="pxc-container"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: `${flipX ? "scaleX(-1)" : ""}`,
      }}
    >
      <div
        className="pxc-body"
        style={{ transform: `translateY(${bobOffset}px)` }}
      >
        <div className="pxc-shadow" />

        <div className="pxc-hair" />
        <div className="pxc-head">
          <div className="pxc-eye pxc-eye-l" />
          <div className="pxc-eye pxc-eye-r" />
        </div>

        <div className="pxc-torso">
          <div className="pxc-shirt-stripe" />
        </div>

        <div
          className={cn("pxc-arm pxc-arm-l", isWalking && "pxc-arm-walk")}
          style={{ transform: isWalking ? `rotate(${legOffset * 3}deg)` : undefined }}
        />
        <div
          className={cn("pxc-arm pxc-arm-r", isWalking && "pxc-arm-walk")}
          style={{ transform: isWalking ? `rotate(${-legOffset * 3}deg)` : undefined }}
        />

        <div className="pxc-legs">
          <div
            className="pxc-leg pxc-leg-l"
            style={{ transform: `translateX(${isWalking ? legOffset : 0}px)` }}
          />
          <div
            className="pxc-leg pxc-leg-r"
            style={{ transform: `translateX(${isWalking ? -legOffset : 0}px)` }}
          />
        </div>

        <div
          className="pxc-foot pxc-foot-l"
          style={{ transform: `translateX(${isWalking ? legOffset : 0}px)` }}
        />
        <div
          className="pxc-foot pxc-foot-r"
          style={{ transform: `translateX(${isWalking ? -legOffset : 0}px)` }}
        />
      </div>
    </div>
  );
}
