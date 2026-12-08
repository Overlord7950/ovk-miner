import { MAX_SHEET_FRAMES } from "@/lib/pixel/sprite-sheet";

export const MAX_UPLOAD_FRAMES = 16;
export const MAX_FRAME_SIDE = 256;

export interface IFrameSize {
  width: number;
  height: number;
}

export interface IFramePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IStripLayout {
  cellWidth: number;
  cellHeight: number;
  scale: number;
  stripWidth: number;
  stripHeight: number;
  placements: IFramePlacement[];
}

export function computeStripLayout(sizes: IFrameSize[], maxSide = MAX_FRAME_SIDE): IStripLayout | null {
  if (sizes.length === 0 || sizes.length > Math.min(MAX_UPLOAD_FRAMES, MAX_SHEET_FRAMES)) return null;
  if (sizes.some((s) => !Number.isFinite(s.width) || !Number.isFinite(s.height) || s.width <= 0 || s.height <= 0)) return null;
  const rawW = Math.max(...sizes.map((s) => s.width));
  const rawH = Math.max(...sizes.map((s) => s.height));
  const longest = Math.max(rawW, rawH);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const cellWidth = Math.max(1, Math.round(rawW * scale));
  const cellHeight = Math.max(1, Math.round(rawH * scale));
  const placements = sizes.map((s, k) => {
    const width = Math.max(1, Math.round(s.width * scale));
    const height = Math.max(1, Math.round(s.height * scale));
    return {
      x: k * cellWidth + Math.floor((cellWidth - width) / 2),
      y: cellHeight - height,
      width,
      height,
    };
  });
  return {
    cellWidth,
    cellHeight,
    scale,
    stripWidth: cellWidth * sizes.length,
    stripHeight: cellHeight,
    placements,
  };
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function removeItem<T>(items: T[], index: number): T[] {
  if (index < 0 || index >= items.length) return items;
  return items.filter((_, i) => i !== index);
}

export function dataUrlBytes(url: string): number {
  const base = url.replace(/#.*$/, "");
  const comma = base.indexOf(",");
  if (!base.startsWith("data:") || comma < 0) return 0;
  return Math.floor(((base.length - comma - 1) * 3) / 4);
}
