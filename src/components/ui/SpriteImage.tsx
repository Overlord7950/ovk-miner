"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import {
  SHEET_FRAME_MS,
  parseFramesHint,
  prepareSprite,
  resolveSpriteUrl,
  downsampleFrame,
  fitInside,
  frameDelay,
  integerFit,
  isExactStrip,
  pixelTargetSize,
  parseStripColumns,
  sheetFrameIndex,
  spriteLoadUrl,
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
  frameMs?: number;
  bob?: boolean;
  className?: string;
  fallback?: React.ReactNode;
  onError?: () => void;
  onLayout?: (layout: ISheetLayout) => void;
}

interface ISpriteAsset {
  url: string;
  image: HTMLImageElement;
  source: CanvasImageSource;
  analysis: ISheetAnalysis;
  canvas: boolean;
  frames: HTMLCanvasElement[] | null;
  outW: number;
  outH: number;
  pixels: Uint8ClampedArray | null;
  pixelWidth: number;
  sized: Map<string, IRendered>;
}

interface IRendered {
  frames: HTMLCanvasElement[];
  w: number;
  h: number;
}

function sizedFrames(asset: ISpriteAsset, w: number, h: number): IRendered | null {
  if (!asset.pixels) return null;
  const key = `${w}x${h}`;
  const cached = asset.sized.get(key);
  if (cached) return cached;
  const rendered = renderFrames(asset.pixels, asset.pixelWidth, asset.analysis, { w, h });
  if (!rendered) return null;
  if (asset.sized.size > 6) asset.sized.clear();
  asset.sized.set(key, rendered);
  return rendered;
}

function renderFrames(
  pixels: Uint8ClampedArray,
  width: number,
  analysis: ISheetAnalysis,
  target?: { w: number; h: number }
): IRendered | null {
  const first = analysis.rects[0];
  if (!first) return null;
  const size = target ?? pixelTargetSize(first.w, first.h);
  const frames: HTMLCanvasElement[] = [];
  for (const rect of analysis.rects) {
    const out = downsampleFrame(pixels, width, rect, size.w, size.h);
    const frame = document.createElement("canvas");
    frame.width = size.w;
    frame.height = size.h;
    const ctx = frame.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(out), size.w, size.h), 0, 0);
    frames.push(frame);
  }
  return { frames, w: size.w, h: size.h };
}

const MAX_ANALYZE_PIXELS = 8_000_000;
const assetCache = new Map<string, Promise<ISpriteAsset>>();

function isCrossOrigin(url: string): boolean {
  if (!/^https?:\/\//i.test(url) || typeof window === "undefined") return false;
  try {
    return new URL(url).origin !== window.location.origin;
  } catch {
    return false;
  }
}

function loadImage(url: string, withCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    if (withCors) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("load"));
    image.src = url;
  });
}

function readCanvas(image: HTMLImageElement): { canvas: HTMLCanvasElement; data: Uint8ClampedArray } | null {
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  if (w <= 0 || h <= 0) return null;
  const scale = w * h > MAX_ANALYZE_PIXELS ? Math.sqrt(MAX_ANALYZE_PIXELS / (w * h)) : 1;
  const cw = Math.max(1, Math.floor(w * scale));
  const ch = Math.max(1, Math.floor(h * scale));
  try {
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(image, 0, 0, cw, ch);
    return { canvas, data: ctx.getImageData(0, 0, cw, ch).data };
  } catch {
    return null;
  }
}

async function buildAsset(raw: string, mode: TSheetMode, hint: number | null): Promise<ISpriteAsset> {
  const url = spriteLoadUrl(raw);
  const exact = isExactStrip(raw);
  const columns = exact ? parseStripColumns(raw) : null;
  let image: HTMLImageElement;
  if (isCrossOrigin(url)) {
    try {
      image = await loadImage(url, true);
    } catch {
      image = await loadImage(url, false);
    }
  } else {
    image = await loadImage(url, false);
  }
  const read = mode === "off" ? null : readCanvas(image);
  if (!read) {
    const prepared = prepareSprite(null, image.naturalWidth, image.naturalHeight, { mode, hint, exact, columns });
    return {
      url,
      image,
      source: image,
      analysis: prepared.analysis,
      canvas: prepared.analysis.frames > 1,
      frames: null,
      outW: prepared.analysis.outW,
      outH: prepared.analysis.outH,
      pixels: null,
      pixelWidth: 0,
      sized: new Map(),
    };
  }
  const { canvas, data } = read;
  const prepared = prepareSprite(data, canvas.width, canvas.height, { mode, hint, exact, columns });
  const pixels = prepared.pixels ?? data;
  const rendered = renderFrames(pixels, canvas.width, prepared.analysis);
  if (rendered) {
    return {
      url,
      image,
      source: canvas,
      analysis: prepared.analysis,
      canvas: true,
      frames: rendered.frames,
      outW: rendered.w,
      outH: rendered.h,
      pixels,
      pixelWidth: canvas.width,
      sized: new Map(),
    };
  }
  if (prepared.keyed) {
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), canvas.width, canvas.height), 0, 0);
  }
  return {
    url,
    image,
    source: canvas,
    analysis: prepared.analysis,
    canvas: true,
    frames: null,
    outW: prepared.analysis.outW,
    outH: prepared.analysis.outH,
    pixels: null,
    pixelWidth: 0,
    sized: new Map(),
  };
}

function getAsset(url: string, mode: TSheetMode, hint: number | null): Promise<ISpriteAsset> {
  const key = `${mode}|${hint ?? 0}|${url}`;
  const cached = assetCache.get(key);
  if (cached) return cached;
  const promise = buildAsset(url, mode, hint);
  assetCache.set(key, promise);
  promise.catch(() => assetCache.delete(key));
  if (assetCache.size > 200) {
    const oldest = assetCache.keys().next().value;
    if (oldest !== undefined && oldest !== key) assetCache.delete(oldest);
  }
  return promise;
}

export function usePrefersReducedMotion(): boolean {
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

type TLoadState =
  | { status: "loading"; key: string }
  | { status: "error"; key: string }
  | { status: "ready"; key: string; asset: ISpriteAsset };

export function SpriteImage({
  src,
  alt = "",
  animate = false,
  sheet = "auto",
  frames,
  frameMs = SHEET_FRAME_MS,
  bob = false,
  className,
  fallback = null,
  onError,
  onLayout,
}: SpriteImageProps) {
  const url = resolveSpriteUrl(src);
  const hint = frames ?? parseFramesHint(url);
  const key = `${sheet}|${hint ?? 0}|${url ?? ""}`;
  const { settings } = useSettings();
  const reduced = usePrefersReducedMotion();
  const [state, setState] = useState<TLoadState>({ status: "loading", key });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);
  const [box, setBox] = useState<{ w: number; h: number; dpr: number } | null>(null);
  const callbacks = useRef({ onError, onLayout });
  callbacks.current = { onError, onLayout };

  useEffect(() => {
    if (!url) {
      setState({ status: "error", key });
      callbacks.current.onError?.();
      return;
    }
    let cancelled = false;
    setState({ status: "loading", key });
    getAsset(url, sheet, hint)
      .then((asset) => {
        if (cancelled) return;
        setState({ status: "ready", key, asset });
        callbacks.current.onLayout?.(asset.analysis);
      })
      .catch(() => {
        if (cancelled) return;
        setState({ status: "error", key });
        callbacks.current.onError?.();
      });
    return () => {
      cancelled = true;
    };
  }, [url, sheet, hint, key]);

  const ready = state.status === "ready" && state.key === key ? state.asset : null;
  const frameCount = ready?.analysis.frames ?? 1;
  const motion = animate && settings.animations && !reduced;
  const playing = motion && frameCount > 1;

  useEffect(() => {
    if (!playing) {
      setTick(0);
      return;
    }
    const interval = window.setInterval(() => setTick((t) => t + 1), frameDelay(frameCount, frameMs));
    return () => window.clearInterval(interval);
  }, [playing, frameMs, frameCount]);

  const outW = ready?.outW ?? 0;
  const outH = ready?.outH ?? 0;
  const hasCanvas = Boolean(ready?.canvas);

  useEffect(() => {
    if (!hasCanvas) return;
    const parent = canvasRef.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const rect = parent.getBoundingClientRect();
      const style = window.getComputedStyle(parent);
      const w = rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
      const h = rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth);
      const dpr = window.devicePixelRatio || 1;
      setBox((prev) => (prev && prev.w === w && prev.h === h && prev.dpr === dpr ? prev : { w, h, dpr }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [hasCanvas, outW, outH]);

  const pixelSize = box && outW > 0 && outH > 0 ? integerFit(outW, outH, box.w, box.h) : null;
  const shrink = !pixelSize && box && ready?.pixels && outW > 0 && outH > 0 ? fitInside(outW, outH, box.w * box.dpr, box.h * box.dpr) : null;
  const shrinkW = shrink?.w ?? 0;
  const shrinkH = shrink?.h ?? 0;
  const small = useMemo(() => (ready && shrinkW > 0 && shrinkH > 0 ? sizedFrames(ready, shrinkW, shrinkH) : null), [ready, shrinkW, shrinkH]);
  const drawW = small ? small.w : outW;
  const drawH = small ? small.h : outH;

  useEffect(() => {
    if (!ready || !ready.canvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const list = small?.frames ?? ready.frames;
    if (list && list.length > 0) {
      ctx.drawImage(list[sheetFrameIndex(tick, list.length)], 0, 0);
      return;
    }
    const { rects } = ready.analysis;
    const rect = rects[sheetFrameIndex(tick, rects.length)] ?? rects[0];
    if (!rect) return;
    ctx.drawImage(ready.source, rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
  }, [ready, tick, small, drawW, drawH]);

  const cssSize = pixelSize
    ? { width: `${pixelSize.w}px`, height: `${pixelSize.h}px` }
    : small && box
      ? { width: `${small.w / box.dpr}px`, height: `${small.h / box.dpr}px` }
      : undefined;

  if (state.status === "error" && state.key === key) return <>{fallback}</>;
  if (!ready) return <span className={cn("px-sprite-img px-sprite-loading", className)} aria-hidden />;

  if (!ready.canvas) {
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
      width={drawW}
      height={drawH}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={cn("px-sprite-img px-sprite-sheet", cssSize && "px-sprite-int", bob && motion && frameCount <= 1 && "px-sprite-bob", className)}
      style={cssSize}
      data-frames={frameCount}
    />
  );
}
