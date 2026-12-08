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
