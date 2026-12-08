export type TSheetMode = "auto" | "off";

export interface ISheetLayout {
  frames: number;
  frameWidth: number;
  frameHeight: number;
}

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
  crop: ISpriteCrop;
  matched: boolean;
}

const ALPHA_SOLID = 16;
const MATCH_LIMIT = 0.14;

function pixelDiff(data: ArrayLike<number>, width: number, ax: number, bx: number, y: number): number {
  const a = (y * width + ax) * 4;
  const b = (y * width + bx) * 4;
  const aa = data[a + 3] / 255;
  const ba = data[b + 3] / 255;
  const dr = Math.abs(data[a] * aa - data[b] * ba);
  const dg = Math.abs(data[a + 1] * aa - data[b + 1] * ba);
  const db = Math.abs(data[a + 2] * aa - data[b + 2] * ba);
  return (dr + dg + db) / 765 * 0.5 + Math.abs(aa - ba) * 0.5;
}

function frameScore(data: ArrayLike<number>, width: number, height: number, frames: number): number {
  const fw = width / frames;
  const step = Math.max(1, Math.floor(Math.sqrt((fw * height) / 2048)));
  let total = 0;
  let count = 0;
  let solid = 0;
  for (let k = 1; k < frames; k++) {
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < fw; x += step) {
        const ax = (k - 1) * fw + x;
        const bx = k * fw + x;
        const alphaA = data[(y * width + ax) * 4 + 3];
        const alphaB = data[(y * width + bx) * 4 + 3];
        if (alphaA < ALPHA_SOLID && alphaB < ALPHA_SOLID) continue;
        solid += 1;
        total += pixelDiff(data, width, ax, bx, y);
        count += 1;
      }
    }
  }
  if (solid === 0) return Infinity;
  return count > 0 ? total / count : Infinity;
}

export function detectFramesFromPixels(data: ArrayLike<number>, width: number, height: number): number {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return 1;
  if (width / height < 1.1) return 1;
  const scored: { n: number; score: number }[] = [];
  for (let n = 2; n <= MAX_SHEET_FRAMES; n++) {
    if (width % n !== 0) continue;
    const aspect = width / n / height;
    if (aspect < 0.3 || aspect > 3) continue;
    const score = frameScore(data, width, height, n);
    if (Number.isFinite(score)) scored.push({ n, score });
  }
  if (scored.length === 0) return 1;
  const best = Math.min(...scored.map((s) => s.score));
  if (best > MATCH_LIMIT) return 1;
  const tolerance = best * 1.35 + 0.012;
  return scored.filter((s) => s.score <= tolerance).reduce((acc, s) => (s.n > acc ? s.n : acc), 1);
}

export function findContentCrop(data: ArrayLike<number>, width: number, height: number, frames: number): ISpriteCrop {
  const fw = Math.max(1, Math.floor(width / Math.max(1, frames)));
  let minX = fw;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let k = 0; k < frames; k++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < fw; x++) {
        if (data[(y * width + k * fw + x) * 4 + 3] < ALPHA_SOLID) continue;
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
  const hint = options.hint ?? null;
  let layout: ISheetLayout;
  let matched = false;
  if (hint && hint > 1) {
    layout = detectSheetLayout(width, height, { hint });
    matched = true;
  } else if (options.mode === "off") {
    layout = detectSheetLayout(width, height, { mode: "off" });
  } else if (data) {
    const frames = detectFramesFromPixels(data, width, height);
    layout = { frames, frameWidth: Math.floor(width / frames), frameHeight: height };
    matched = true;
  } else {
    layout = detectSheetLayout(width, height, options);
  }
  const crop =
    data && options.mode !== "off"
      ? findContentCrop(data, width, height, layout.frames)
      : { x: 0, y: 0, w: layout.frameWidth, h: layout.frameHeight };
  return { ...layout, crop, matched };
}
