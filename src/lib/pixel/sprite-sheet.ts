export type TSheetMode = "auto" | "off";

export interface ISheetLayout {
  frames: number;
  frameWidth: number;
  frameHeight: number;
}

export const SHEET_FRAME_MS = 120;

export const MAX_SHEET_FRAMES = 32;
const MIN_SHEET_RATIO = 1.75;

export function parseFramesHint(src: string | null | undefined): number | null {
  if (!src || src.startsWith("data:")) return null;
  const query = /[?#&]frames=(\d{1,2})\b/i.exec(src);
  const strip = /[_-]strip(\d{1,2})(?=\.[a-z0-9]+(?:[?#]|$))/i.exec(src);
  const raw = query?.[1] ?? strip?.[1];
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SHEET_FRAMES ? n : null;
}

export function detectSheetLayout(
  width: number,
  height: number,
  options: { mode?: TSheetMode; hint?: number | null; expectedAspect?: number } = {}
): ISheetLayout {
  const single: ISheetLayout = { frames: 1, frameWidth: Math.max(1, width), frameHeight: Math.max(1, height) };
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return single;
  const hint = options.hint ?? null;
  if (hint && hint > 1 && width >= hint) {
    return { frames: hint, frameWidth: Math.floor(width / hint), frameHeight: height };
  }
  if (options.mode === "off") return single;
  const ratio = width / height;
  if (ratio < MIN_SHEET_RATIO) return single;
  const expected = options.expectedAspect && options.expectedAspect > 0 ? options.expectedAspect : 1;
  let best: ISheetLayout | null = null;
  let bestScore = Infinity;
  for (let n = 2; n <= MAX_SHEET_FRAMES; n++) {
    if (width % n !== 0) continue;
    const frameWidth = width / n;
    const aspect = frameWidth / height;
    if (aspect < 0.45 || aspect > 1.6) continue;
    const score = Math.abs(Math.log(aspect / expected));
    if (score < bestScore - 1e-9) {
      bestScore = score;
      best = { frames: n, frameWidth, frameHeight: height };
    }
  }
  if (best && bestScore <= Math.log(1.6)) return best;
  const rounded = Math.round(ratio / expected);
  if (rounded >= 2 && rounded <= MAX_SHEET_FRAMES && Math.abs(ratio / expected - rounded) <= 0.08) {
    return { frames: rounded, frameWidth: Math.floor(width / rounded), frameHeight: height };
  }
  return single;
}

export function resolveSpriteUrl(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (/^data:image\//i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return value;
  if (/^[A-Za-z0-9._\-/]+$/.test(value) && !value.includes("..")) {
    const path = value.replace(/^\.\//, "");
    return /\.[a-z0-9]{2,5}$/i.test(path) ? `/${path}` : `/${path}.png`;
  }
  return null;
}

export function sheetFrameIndex(tick: number, frames: number): number {
  if (frames <= 1 || !Number.isFinite(tick)) return 0;
  return ((Math.floor(tick) % frames) + frames) % frames;
}

export interface ISpriteCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ISheetAnalysis extends ISheetLayout {
  stride: number;
  crop: ISpriteCrop;
  source: "hint" | "gaps" | "pixels" | "ratio" | "single";
}

const ALPHA_SOLID = 16;
const MATCH_LIMIT = 0.22;

export function frameStart(index: number, stride: number): number {
  return Math.round(index * stride);
}

function pixelDiff(data: ArrayLike<number>, width: number, ax: number, bx: number, y: number): number {
  const a = (y * width + ax) * 4;
  const b = (y * width + bx) * 4;
  const aa = data[a + 3] / 255;
  const ba = data[b + 3] / 255;
  const dr = Math.abs(data[a] * aa - data[b] * ba);
  const dg = Math.abs(data[a + 1] * aa - data[b + 1] * ba);
  const db = Math.abs(data[a + 2] * aa - data[b + 2] * ba);
  return ((dr + dg + db) / 765) * 0.5 + Math.abs(aa - ba) * 0.5;
}

function frameScore(data: ArrayLike<number>, width: number, height: number, frames: number): number {
  const stride = width / frames;
  const fw = Math.floor(stride);
  const step = Math.max(1, Math.floor(Math.sqrt((fw * height) / 2048)));
  let total = 0;
  let count = 0;
  for (let k = 1; k < frames; k++) {
    const a0 = frameStart(k - 1, stride);
    const b0 = frameStart(k, stride);
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < fw; x += step) {
        const ax = a0 + x;
        const bx = b0 + x;
        if (bx >= width) continue;
        const alphaA = data[(y * width + ax) * 4 + 3];
        const alphaB = data[(y * width + bx) * 4 + 3];
        if (alphaA < ALPHA_SOLID && alphaB < ALPHA_SOLID) continue;
        total += pixelDiff(data, width, ax, bx, y);
        count += 1;
      }
    }
  }
  return count > 0 ? total / count : Infinity;
}

function hasContent(data: ArrayLike<number>, width: number, height: number): boolean {
  for (let i = 3; i < width * height * 4; i += 4) {
    if (data[i] >= ALPHA_SOLID) return true;
  }
  return false;
}

export function columnSegments(data: ArrayLike<number>, width: number, height: number): { start: number; end: number }[] {
  const segments: { start: number; end: number }[] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    let solid = false;
    if (x < width) {
      for (let y = 0; y < height; y++) {
        if (data[(y * width + x) * 4 + 3] >= ALPHA_SOLID) {
          solid = true;
          break;
        }
      }
    }
    if (solid && start < 0) start = x;
    if (!solid && start >= 0) {
      segments.push({ start, end: x - 1 });
      start = -1;
    }
  }
  return segments;
}

export function detectFramesFromGaps(data: ArrayLike<number>, width: number, height: number): number | null {
  const segments = columnSegments(data, width, height);
  const n = segments.length;
  if (n < 2 || n > MAX_SHEET_FRAMES) return null;
  const stride = width / n;
  const aspect = stride / height;
  if (aspect < 0.25 || aspect > 4) return null;
  const widths = segments.map((sg) => sg.end - sg.start + 1);
  if (Math.max(...widths) > Math.min(...widths) * 2.5) return null;
  for (let k = 0; k < n; k++) {
    const lo = k * stride - 1;
    const hi = (k + 1) * stride + 1;
    if (segments[k].start < lo || segments[k].end > hi) return null;
  }
  return n;
}

export function detectFramesFromPixels(data: ArrayLike<number>, width: number, height: number): number {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return 1;
  if (width / height < 1.1 || !hasContent(data, width, height)) return 1;
  const gaps = detectFramesFromGaps(data, width, height);
  if (gaps) return gaps;
  const scored: { n: number; score: number }[] = [];
  for (let n = 2; n <= MAX_SHEET_FRAMES; n++) {
    const aspect = width / n / height;
    if (aspect < 0.3 || aspect > 3) continue;
    const score = frameScore(data, width, height, n);
    if (Number.isFinite(score)) scored.push({ n, score });
  }
  if (scored.length === 0) return 1;
  const best = Math.min(...scored.map((sc) => sc.score));
  if (best > MATCH_LIMIT) return 1;
  const sorted = scored.map((sc) => sc.score).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)];
  if (scored.length >= 3 && best > median * 0.6) return 1;
  const tolerance = best * 1.35 + 0.012;
  return scored.filter((sc) => sc.score <= tolerance).reduce((acc, sc) => (sc.n > acc ? sc.n : acc), 1);
}

export function ratioFrames(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1;
  const ratio = width / height;
  if (ratio < MIN_SHEET_RATIO) return 1;
  return Math.min(MAX_SHEET_FRAMES, Math.max(2, Math.round(ratio)));
}

export function findContentCrop(data: ArrayLike<number>, width: number, height: number, frames: number): ISpriteCrop {
  const n = Math.max(1, frames);
  const stride = width / n;
  const fw = Math.max(1, Math.floor(stride));
  let minX = fw;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let k = 0; k < n; k++) {
    const x0 = frameStart(k, stride);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < fw && x0 + x < width; x++) {
        if (data[(y * width + x0 + x) * 4 + 3] < ALPHA_SOLID) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w: fw, h: height };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function analyzeSpriteSheet(
  data: ArrayLike<number> | null,
  width: number,
  height: number,
  options: { mode?: TSheetMode; hint?: number | null; expectedAspect?: number } = {}
): ISheetAnalysis {
  const w = Math.max(1, Math.floor(width) || 1);
  const h = Math.max(1, Math.floor(height) || 1);
  const hint = options.hint ?? null;
  let frames = 1;
  let source: ISheetAnalysis["source"] = "single";
  if (hint && hint > 1 && w >= hint) {
    frames = hint;
    source = "hint";
  } else if (options.mode !== "off") {
    if (data && data.length >= w * h * 4) {
      const gaps = detectFramesFromGaps(data, w, h);
      if (gaps) {
        frames = gaps;
        source = "gaps";
      } else {
        const byPixels = detectFramesFromPixels(data, w, h);
        if (byPixels > 1) {
          frames = byPixels;
          source = "pixels";
        }
      }
    }
    if (frames === 1) {
      const byRatio = ratioFrames(w, h);
      if (byRatio > 1) {
        frames = byRatio;
        source = "ratio";
      }
    }
  }
  const stride = w / frames;
  const frameWidth = Math.max(1, Math.floor(stride));
  const crop =
    data && options.mode !== "off" && data.length >= w * h * 4
      ? findContentCrop(data, w, h, frames)
      : { x: 0, y: 0, w: frameWidth, h };
  return { frames, frameWidth, frameHeight: h, stride, crop, source };
}
