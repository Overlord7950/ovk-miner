"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import {
  analyzeSpriteSheet,
  parseFramesHint,
  resolveSpriteUrl,
  sheetFrameIndex,
  type ISheetAnalysis,
  type ISheetLayout,
  type TSheetMode,
} from "@/lib/pixel/sprite-sheet";

interface SpriteImageProps {
  src: string | null | undefined;
  alt?: string;
  animate?: boolean;
  sheet?: TSheetMode;
  frames?: number | null;
  expectedAspect?: number;
  fps?: number;
  bob?: boolean;
  className?: string;
  fallback?: React.ReactNode;
  onError?: () => void;
  onLayout?: (layout: ISheetLayout) => void;
}

type TLoadState =
  | { status: "loading"; url: string | null }
  | { status: "error"; url: string | null }
  | { status: "ready"; url: string; image: HTMLImageElement; layout: ISheetAnalysis; pixels: boolean };

const MAX_ANALYZE_PIXELS = 4_000_000;

function readPixels(image: HTMLImageElement): Uint8ClampedArray | null {
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  if (w <= 0 || h <= 0 || w * h > MAX_ANALYZE_PIXELS) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null;
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

export function SpriteImage({
  src,
  alt = "",
  animate = false,
  sheet = "auto",
  frames,
  expectedAspect = 1,
  fps = 8,
  bob = false,
  className,
  fallback = null,
  onError,
  onLayout,
}: SpriteImageProps) {
  const url = resolveSpriteUrl(src);
  const { settings } = useSettings();
  const reduced = usePrefersReducedMotion();
  const [state, setState] = useState<TLoadState>({ status: "loading", url });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);
  const callbacks = useRef({ onError, onLayout });
  callbacks.current = { onError, onLayout };

  useEffect(() => {
    if (!url) {
      setState({ status: "error", url });
      callbacks.current.onError?.();
      return;
    }
    let cancelled = false;
    setState({ status: "loading", url });
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (cancelled) return;
      const data = sheet === "off" ? null : readPixels(image);
      const layout = analyzeSpriteSheet(data, image.naturalWidth, image.naturalHeight, {
        mode: sheet,
        hint: frames ?? parseFramesHint(url),
        expectedAspect,
      });
      setState({ status: "ready", url, image, layout, pixels: data !== null });
      callbacks.current.onLayout?.(layout);
    };
    image.onerror = () => {
      if (cancelled) return;
      setState({ status: "error", url });
      callbacks.current.onError?.();
    };
    image.src = url;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [url, sheet, frames, expectedAspect]);

  const ready = state.status === "ready" && state.url === url ? state : null;
  const frameCount = ready?.layout.frames ?? 1;
  const motion = animate && settings.animations && !reduced;
  const playing = motion && frameCount > 1;

  useEffect(() => {
    if (!playing) {
      setTick(0);
      return;
    }
    const interval = window.setInterval(() => setTick((t) => t + 1), Math.max(40, Math.round(1000 / Math.max(1, fps))));
    return () => window.clearInterval(interval);
  }, [playing, fps]);

  const useCanvas = Boolean(ready && (ready.layout.frames > 1 || ready.pixels));

  useEffect(() => {
    if (!ready || !useCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { frameWidth, crop } = ready.layout;
    const index = sheetFrameIndex(tick, ready.layout.frames);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, crop.w, crop.h);
    ctx.drawImage(ready.image, index * frameWidth + crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
  }, [ready, tick, useCanvas]);

  if (state.status === "error" && state.url === url) return <>{fallback}</>;
  if (!ready) return <span className={cn("px-sprite-img px-sprite-loading", className)} aria-hidden />;

  if (!useCanvas) {
    return (
      <img
        src={ready.url}
        alt={alt}
        className={cn("px-sprite-img", bob && motion && "px-sprite-bob", className)}
        draggable={false}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={ready.layout.crop.w}
      height={ready.layout.crop.h}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={cn("px-sprite-img px-sprite-sheet", bob && motion && ready.layout.frames <= 1 && "px-sprite-bob", className)}
      data-frames={ready.layout.frames}
    />
  );
}
