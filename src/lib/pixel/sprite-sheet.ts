export type TSheetMode = "auto" | "off";

export interface ISheetLayout {
  frames: number;
  frameWidth: number;
  frameHeight: number;
}

export const SHEET_FRAME_MS = 120;
export const LONG_SHEET_FRAME_MS = 83;
export const LONG_SHEET_MIN_FRAMES = 12;

export function frameDelay(frames: number, frameMs = SHEET_FRAME_MS): number {
  const base = Number.isFinite(frameMs) ? frameMs : SHEET_FRAME_MS;
  const ms = frames >= LONG_SHEET_MIN_FRAMES ? Math.min(base, LONG_SHEET_FRAME_MS) : base;
  return Math.min(400, Math.max(60, Math.round(ms)));
}

export const MAX_SHEET_FRAMES = 32;
const MIN_SHEET_RATIO = 1.75;

const DATA_FRAMES = /#(?:frames=(\d+)|strip=(\d+)(?::\d+)?)$/i;
const EXACT_STRIP = /#strip=(\d+)(?::(\d+))?$/i;

function validCount(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

export function parseStripColumns(src: string | null | undefined): number | null {
  if (!src) return null;
  const m = EXACT_STRIP.exec(src);
  if (!m) return null;
  const frames = validCount(m[1]);
  const cols = validCount(m[2]);
  if (!frames) return null;
  return cols ? Math.min(cols, frames) : frames;
}

export function isExactStrip(src: string | null | undefined): boolean {
  return Boolean(src && EXACT_STRIP.test(src));
}

export function parseFramesHint(src: string | null | undefined): number | null {
  if (!src) return null;
  if (src.startsWith("data:")) {
    const m = DATA_FRAMES.exec(src);
    if (!m) return null;
    return validCount(m[1] ?? m[2]);
  }
  const exact = EXACT_STRIP.exec(src);
  if (exact) return validCount(exact[1]);
  const query = /[?#&]frames=(\d+)\b/i.exec(src);
  const strip = /[_-]strip(\d+)(?=\.[a-z0-9]+(?:[?#]|$))/i.exec(src);
  return validCount(query?.[1] ?? strip?.[1]);
}

export function detectSheetLayout(
  width: number,
  height: number,
  options: { mode?: TSheetMode; hint?: number | null; expectedAspect?: number; exact?: boolean; columns?: number | null } = {}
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

export function stripFramesHint(src: string): string {
  if (src.startsWith("data:")) return src.replace(/#.*$/, "");
  return src
    .replace(/#(?:frames=\d+|strip=\d+(?::\d+)?)$/i, "")
    .replace(/([?&])frames=\d+(&|$)/i, (_m: string, lead: string, tail: string) => (tail ? lead : ""))
    .replace(/[?&]$/, "");
}

export function withFramesHint(src: string, frames: number | null): string {
  const base = stripFramesHint(src.trim());
  if (!base || frames === null || !Number.isSafeInteger(frames) || frames < 1) return base;
  return `${base}#frames=${frames}`;
}

export function withStripHint(src: string, frames: number, columns = frames): string {
  const base = stripFramesHint(src.trim());
  if (!base || !Number.isSafeInteger(frames) || frames < 2) return base;
  const cols = Number.isSafeInteger(columns) && columns >= 1 && columns < frames ? columns : frames;
  return cols === frames ? `${base}#strip=${frames}` : `${base}#strip=${frames}:${cols}`;
}

export function spriteLoadUrl(src: string): string {
  return src.startsWith("data:") ? src.replace(/#.*$/, "") : src;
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

export type IFrameRect = ISpriteCrop;

export interface ISheetAnalysis extends ISheetLayout {
  stride: number;
  crop: ISpriteCrop;
  rects: IFrameRect[];
  outW: number;
  outH: number;
  source: "hint" | "gaps" | "pixels" | "valleys" | "ratio" | "single";
}

export interface IPreparedSprite {
  analysis: ISheetAnalysis;
  pixels: Uint8ClampedArray | null;
  keyed: boolean;
}

const ALPHA_SOLID = 16;
const MATCH_LIMIT = 0.22;
const BG_DISTANCE = 60;

export function frameStart(index: number, stride: number): number {
  return Math.round(index * stride);
}

interface IRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

function regionBorder(width: number, r: IRegion): number[] {
  const out: number[] = [];
  const x1 = r.x + r.w - 1;
  const y1 = r.y + r.h - 1;
  for (let x = r.x; x <= x1; x++) {
    out.push(r.y * width + x);
    if (y1 > r.y) out.push(y1 * width + x);
  }
  for (let y = r.y + 1; y < y1; y++) {
    out.push(y * width + r.x);
    if (x1 > r.x) out.push(y * width + x1);
  }
  return out;
}

function keyRegion(
  data: ArrayLike<number>,
  width: number,
  mask: Uint8Array,
  r: IRegion,
  requireThick: boolean
): boolean {
  if (r.w < 3 || r.h < 3) return false;
  const border = regionBorder(width, r);
  let transparent = 0;
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (const i of border) {
    if (!mask[i]) {
      transparent += 1;
      continue;
    }
    const cr = data[i * 4];
    const cg = data[i * 4 + 1];
    const cb = data[i * 4 + 2];
    const key = ((cr >> 4) << 8) | ((cg >> 4) << 4) | (cb >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += cr;
    bucket.g += cg;
    bucket.b += cb;
    buckets.set(key, bucket);
  }
  if (transparent >= border.length * 0.5) return false;
  let top: { count: number; r: number; g: number; b: number } | null = null;
  buckets.forEach((bucket) => {
    if (!top || bucket.count > top.count) top = bucket;
  });
  const best = top as { count: number; r: number; g: number; b: number } | null;
  if (!best || best.count < border.length * 0.45) return false;
  const br = best.r / best.count;
  const bg = best.g / best.count;
  const bb = best.b / best.count;
  const x1 = r.x + r.w - 1;
  const y1 = r.y + r.h - 1;
  const isBackground = (i: number) =>
    mask[i] === 1 && Math.abs(data[i * 4] - br) + Math.abs(data[i * 4 + 1] - bg) + Math.abs(data[i * 4 + 2] - bb) <= BG_DISTANCE;
  const visited = new Uint8Array(mask.length);
  const stack: number[] = [];
  for (const i of border) {
    if (!visited[i] && isBackground(i)) {
      visited[i] = 1;
      stack.push(i);
    }
  }
  const removed: number[] = [];
  while (stack.length > 0) {
    const i = stack.pop() as number;
    removed.push(i);
    const x = i % width;
    const y = (i - x) / width;
    const next = [x > r.x ? i - 1 : -1, x < x1 ? i + 1 : -1, y > r.y ? i - width : -1, y < y1 ? i + width : -1];
    for (const n of next) {
      if (n < 0 || visited[n] || !isBackground(n)) continue;
      visited[n] = 1;
      stack.push(n);
    }
  }
  let solid = 0;
  for (let y = r.y; y <= y1; y++) for (let x = r.x; x <= x1; x++) solid += mask[y * width + x];
  if (removed.length === 0 || removed.length > solid * 0.97) return false;
  if (requireThick && removed.length < (r.w + r.h) * 2 * 3) return false;
  for (const i of removed) mask[i] = 0;
  return true;
}

function solidBox(width: number, mask: Uint8Array, r: IRegion): IRegion | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!mask[y * width + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function keyCell(data: ArrayLike<number>, width: number, mask: Uint8Array, r: IRegion): boolean {
  if (keyRegion(data, width, mask, r, false)) return true;
  const box = solidBox(width, mask, r);
  if (!box || (box.w === r.w && box.h === r.h)) return false;
  return keyRegion(data, width, mask, box, true);
}

export function buildContentMask(
  data: ArrayLike<number>,
  width: number,
  height: number,
  cells?: { frames: number; columns: number } | null
): { mask: Uint8Array; keyed: boolean } {
  const total = width * height;
  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) mask[i] = data[i * 4 + 3] >= ALPHA_SOLID ? 1 : 0;
  if (width < 1 || height < 1) return { mask, keyed: false };
  if (cells && cells.frames > 1) {
    const cols = Math.max(1, Math.min(cells.frames, cells.columns));
    const rows = Math.ceil(cells.frames / cols);
    const cw = width / cols;
    const ch = height / rows;
    let keyed = false;
    for (let k = 0; k < cells.frames; k++) {
      const x = Math.round((k % cols) * cw);
      const y = Math.round(Math.floor(k / cols) * ch);
      const region = { x, y, w: Math.min(width - x, Math.round(cw)), h: Math.min(height - y, Math.round(ch)) };
      if (keyCell(data, width, mask, region)) keyed = true;
    }
    return { mask, keyed };
  }
  return { mask, keyed: keyCell(data, width, mask, { x: 0, y: 0, w: width, h: height }) };
}

export function integerFit(w: number, h: number, boxW: number, boxH: number): { w: number; h: number } | null {
  if (!(w > 0 && h > 0 && boxW > 0 && boxH > 0)) return null;
  const scale = Math.floor(Math.min(boxW / w, boxH / h));
  if (scale < 1) return null;
  return { w: w * scale, h: h * scale };
}

export function fitInside(w: number, h: number, boxW: number, boxH: number): { w: number; h: number } | null {
  if (!(w > 0 && h > 0 && boxW >= 1 && boxH >= 1)) return null;
  const scale = Math.min(boxW / w, boxH / h, 1);
  return { w: Math.max(1, Math.floor(w * scale)), h: Math.max(1, Math.floor(h * scale)) };
}

export const PIXEL_TARGET = 64;

export function pixelTargetSize(w: number, h: number, max = PIXEL_TARGET): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w: Math.max(1, w), h: Math.max(1, h) };
  const k = max / longest;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export function downsampleFrame(
  data: ArrayLike<number>,
  width: number,
  rect: { x: number; y: number; w: number; h: number },
  outW: number,
  outH: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(outW * outH * 4);
  const sx = rect.w / outW;
  const sy = rect.h / outH;
  for (let oy = 0; oy < outH; oy++) {
    const y0 = rect.y + Math.floor(oy * sy);
    const y1 = Math.max(y0 + 1, rect.y + Math.floor((oy + 1) * sy));
    for (let ox = 0; ox < outW; ox++) {
      const x0 = rect.x + Math.floor(ox * sx);
      const x1 = Math.max(x0 + 1, rect.x + Math.floor((ox + 1) * sx));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3];
          r += data[i] * alpha;
          g += data[i + 1] * alpha;
          b += data[i + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      const o = (oy * outW + ox) * 4;
      if (n === 0 || a / n < 128) continue;
      out[o] = Math.round(r / a);
      out[o + 1] = Math.round(g / a);
      out[o + 2] = Math.round(b / a);
      out[o + 3] = 255;
    }
  }
  return out;
}

export function applyMask(data: ArrayLike<number>, mask: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mask.length * 4);
  for (let i = 0; i < mask.length; i++) {
    out[i * 4] = data[i * 4];
    out[i * 4 + 1] = data[i * 4 + 1];
    out[i * 4 + 2] = data[i * 4 + 2];
    out[i * 4 + 3] = mask[i] ? data[i * 4 + 3] : 0;
  }
  return out;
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
  const minSolid = Math.max(1, Math.floor(height * 0.01));
  const segments: { start: number; end: number }[] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    let solid = false;
    if (x < width) {
      let count = 0;
      for (let y = 0; y < height; y++) {
        if (data[(y * width + x) * 4 + 3] >= ALPHA_SOLID && ++count >= minSolid) {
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

export function segmentFrameRects(data: ArrayLike<number>, width: number, height: number): IFrameRect[] | null {
  const raw = columnSegments(data, width, height);
  if (raw.length < 2) return null;
  const mergeGap = Math.max(2, Math.round(width * 0.012));
  const merged: { start: number; end: number }[] = [];
  for (const sg of raw) {
    const last = merged[merged.length - 1];
    if (last && sg.start - last.end - 1 < mergeGap) last.end = sg.end;
    else merged.push({ ...sg });
  }
  const widths = merged.map((sg) => sg.end - sg.start + 1).sort((a, b) => a - b);
  const median = widths[Math.floor(widths.length / 2)];
  const segments = merged.filter((sg) => sg.end - sg.start + 1 >= median * 0.3);
  const n = segments.length;
  if (n < 2 || n > MAX_SHEET_FRAMES) return null;
  const segWidths = segments.map((sg) => sg.end - sg.start + 1);
  if (Math.max(...segWidths) > Math.min(...segWidths) * 2.2) return null;
  let y0 = height;
  let y1 = -1;
  for (const sg of segments) {
    for (let y = 0; y < height; y++) {
      for (let x = sg.start; x <= sg.end; x++) {
        if (data[(y * width + x) * 4 + 3] < ALPHA_SOLID) continue;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        break;
      }
    }
  }
  if (y1 < 0) return null;
  const w = Math.max(...segWidths);
  const h = y1 - y0 + 1;
  if (w / h < 0.15 || w / h > 6) return null;
  return segments.map((sg) => {
    const center = (sg.start + sg.end + 1) / 2;
    const x = Math.min(Math.max(0, Math.round(center - w / 2)), Math.max(0, width - w));
    return { x, y: y0, w, h };
  });
}

export function detectFramesFromGaps(data: ArrayLike<number>, width: number, height: number): number | null {
  const rects = segmentFrameRects(data, width, height);
  return rects ? rects.length : null;
}

export function detectFramesFromPixels(data: ArrayLike<number>, width: number, height: number): number {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return 1;
  if (!hasContent(data, width, height)) return 1;
  const gaps = detectFramesFromGaps(data, width, height);
  if (gaps) return gaps;
  if (width / height < 1.1) return 1;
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

export function columnEnergy(data: ArrayLike<number>, width: number, height: number): Float64Array {
  const profile = new Float64Array(width);
  const stepY = Math.max(1, Math.floor(height / 256));
  const lum = (i: number) => ((data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) * data[i + 3]) / 255;
  for (let y = 0; y < height - stepY; y += stepY) {
    for (let x = 0; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      const right = i + 4;
      const down = i + width * stepY * 4;
      profile[x] += Math.abs(lum(i) - lum(right)) + Math.abs(lum(i) - lum(down)) + Math.abs(data[i + 3] - data[right + 3]);
    }
  }
  const radius = Math.max(1, Math.round(width / 200));
  const smooth = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let count = 0;
    for (let d = -radius; d <= radius; d++) {
      const j = x + d;
      if (j < 0 || j >= width) continue;
      sum += profile[j];
      count += 1;
    }
    smooth[x] = sum / count;
  }
  return smooth;
}

export function detectFramesFromValleys(data: ArrayLike<number>, width: number, height: number): number | null {
  if (width < 24 || height < 8 || data.length < width * height * 4) return null;
  const profile = columnEnergy(data, width, height);
  let total = 0;
  for (let x = 0; x < width; x++) total += profile[x];
  const mean = total / width;
  if (mean <= 0) return null;
  let best: { n: number; score: number } | null = null;
  for (let n = 2; n <= 8; n++) {
    const fw = width / n;
    const aspect = fw / height;
    if (aspect < 0.25 || aspect > 2.5) continue;
    const span = Math.max(1, Math.round(fw * 0.08));
    let valley = 0;
    for (let k = 1; k < n; k++) {
      const c = Math.round(k * fw);
      let low = Infinity;
      for (let x = Math.max(0, c - span); x <= Math.min(width - 1, c + span); x++) low = Math.min(low, profile[x]);
      valley = Math.max(valley, low);
    }
    const energies: number[] = [];
    const peaks: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = Math.round(k * fw);
      const b = Math.round((k + 1) * fw);
      let sum = 0;
      for (let x = a; x < b; x++) sum += profile[x];
      energies.push(sum / Math.max(1, b - a));
      const mid = Math.round((k + 0.5) * fw);
      let high = 0;
      for (let x = Math.max(0, mid - span * 2); x <= Math.min(width - 1, mid + span * 2); x++) high = Math.max(high, profile[x]);
      peaks.push(high);
    }
    const minE = Math.min(...energies);
    const maxE = Math.max(...energies);
    if (minE <= 0 || maxE > minE * 2.5) continue;
    if (Math.min(...peaks) < mean * 0.8) continue;
    const score = valley / mean;
    if (score > 0.2) continue;
    if (!best || score < best.score - 0.02) best = { n, score };
  }
  return best ? best.n : null;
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

function exactGrid(data: ArrayLike<number> | null, w: number, h: number, frames: number, columns: number): ISheetAnalysis {
  const cols = Math.max(1, Math.min(frames, Math.floor(columns) || frames));
  const rows = Math.ceil(frames / cols);
  const cellW = w / cols;
  const cellH = h / rows;
  const cw = Math.max(1, Math.floor(cellW));
  const ch = Math.max(1, Math.floor(cellH));
  let minX = cw;
  let minY = ch;
  let maxX = -1;
  let maxY = -1;
  if (data) {
    for (let k = 0; k < frames; k++) {
      const x0 = Math.round((k % cols) * cellW);
      const y0 = Math.round(Math.floor(k / cols) * cellH);
      for (let y = 0; y < ch && y0 + y < h; y++) {
        for (let x = 0; x < cw && x0 + x < w; x++) {
          if (data[((y0 + y) * w + x0 + x) * 4 + 3] < 16) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  const crop = maxX < 0 ? { x: 0, y: 0, w: cw, h: ch } : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  const rects = Array.from({ length: frames }, (_, k) => ({
    x: Math.round((k % cols) * cellW) + crop.x,
    y: Math.round(Math.floor(k / cols) * cellH) + crop.y,
    w: crop.w,
    h: crop.h,
  }));
  return {
    frames,
    frameWidth: cw,
    frameHeight: ch,
    stride: cellW,
    crop,
    rects,
    outW: crop.w,
    outH: crop.h,
    source: "hint",
  };
}

function uniformRects(frames: number, stride: number, crop: ISpriteCrop): IFrameRect[] {
  return Array.from({ length: frames }, (_, k) => ({ x: frameStart(k, stride) + crop.x, y: crop.y, w: crop.w, h: crop.h }));
}

function finish(
  frames: number,
  w: number,
  h: number,
  crop: ISpriteCrop,
  source: ISheetAnalysis["source"],
  rects?: IFrameRect[]
): ISheetAnalysis {
  const stride = w / frames;
  const list = rects ?? uniformRects(frames, stride, crop);
  return {
    frames,
    frameWidth: Math.max(1, Math.floor(stride)),
    frameHeight: h,
    stride,
    crop,
    rects: list,
    outW: list[0]?.w ?? crop.w,
    outH: list[0]?.h ?? crop.h,
    source,
  };
}

export function analyzeSpriteSheet(
  data: ArrayLike<number> | null,
  width: number,
  height: number,
  options: { mode?: TSheetMode; hint?: number | null; expectedAspect?: number; exact?: boolean; columns?: number | null } = {}
): ISheetAnalysis {
  const w = Math.max(1, Math.floor(width) || 1);
  const h = Math.max(1, Math.floor(height) || 1);
  const usable = data !== null && data.length >= w * h * 4 && options.mode !== "off";
  const hint = options.hint ?? null;
  const cropFor = (frames: number): ISpriteCrop =>
    usable && data ? findContentCrop(data, w, h, frames) : { x: 0, y: 0, w: Math.max(1, Math.floor(w / frames)), h };
  if (hint === 1) return finish(1, w, h, cropFor(1), "hint");
  if (hint && hint > 1 && w >= hint) {
    if (options.exact) return exactGrid(usable ? data : null, w, h, hint, options.columns ?? hint);
    if (usable && data) {
      const rects = segmentFrameRects(data, w, h);
      if (rects && rects.length === hint) return finish(hint, w, h, rects[0], "hint", rects);
    }
    return finish(hint, w, h, cropFor(hint), "hint");
  }
  if (options.mode === "off") return finish(1, w, h, { x: 0, y: 0, w, h }, "single");
  if (usable && data) {
    const rects = segmentFrameRects(data, w, h);
    if (rects) return finish(rects.length, w, h, rects[0], "gaps", rects);
    const byPixels = detectFramesFromPixels(data, w, h);
    if (byPixels > 1) return finish(byPixels, w, h, cropFor(byPixels), "pixels");
    const byValleys = detectFramesFromValleys(data, w, h);
    if (byValleys) return finish(byValleys, w, h, cropFor(byValleys), "valleys");
  }
  const byRatio = ratioFrames(w, h);
  if (byRatio > 1) return finish(byRatio, w, h, cropFor(byRatio), "ratio");
  return finish(1, w, h, cropFor(1), "single");
}

export function prepareSprite(
  data: Uint8ClampedArray | null,
  width: number,
  height: number,
  options: { mode?: TSheetMode; hint?: number | null; expectedAspect?: number; exact?: boolean; columns?: number | null } = {}
): IPreparedSprite {
  if (!data || options.mode === "off" || data.length < width * height * 4) {
    return { analysis: analyzeSpriteSheet(data, width, height, options), pixels: data, keyed: false };
  }
  const cells = options.exact && options.hint && options.hint > 1 ? { frames: options.hint, columns: options.columns ?? options.hint } : null;
  const { mask, keyed } = buildContentMask(data, width, height, cells);
  const pixels = keyed ? applyMask(data, mask) : data;
  return { analysis: analyzeSpriteSheet(pixels, width, height, options), pixels, keyed };
}
