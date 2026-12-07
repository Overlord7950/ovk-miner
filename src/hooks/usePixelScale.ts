"use client";

import { useEffect, useState } from "react";
import { snapPixelScale } from "@/lib/pixel/canvas";

/**
 * Единый масштаб pixel-art для комнаты.
 * Комната условно имеет размер artW × artH «арт-пикселей»; масштаб подбирается
 * под реальный размер элемента и округляется до целого числа физических
 * пикселей экрана (с учётом devicePixelRatio) — так спрайты не размываются.
 */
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
    // Смена зума браузера меняет devicePixelRatio без изменения размеров в CSS-пикселях
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [el, artW, artH]);

  return scale;
}
