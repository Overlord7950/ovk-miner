"use client";

import { useEffect, useState } from "react";
import { snapPixelScale } from "@/lib/pixel/canvas";

export function usePixelScale(el: HTMLElement | null, artW: number, artH: number): number {
  const [scale, setScale] = useState(0);

  useEffect(() => {
    if (!el) return;

    const update = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const fit = Math.min(width / artW, height / artH);
      setScale(snapPixelScale(fit, window.devicePixelRatio || 1));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [el, artW, artH]);

  return scale;
}
