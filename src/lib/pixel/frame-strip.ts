export const MAX_FRAME_SIDE = 256;
export const MAX_STRIP_SIDE = 8192;
export const MAX_STRIP_AREA = 7_500_000;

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
  columns: number;
  rows: number;
  scale: number;
  stripWidth: number;
  stripHeight: number;
  placements: IFramePlacement[];
}

function gridFor(count: number, cellW: number, cellH: number): { columns: number; rows: number } {
  const maxCols = Math.max(1, Math.floor(MAX_STRIP_SIDE / cellW));
  const columns = Math.min(count, maxCols);
  return { columns, rows: Math.ceil(count / columns) };
}

export function computeStripLayout(sizes: IFrameSize[], maxSide = MAX_FRAME_SIDE): IStripLayout | null {
  if (sizes.length === 0) return null;
  if (sizes.some((s) => !Number.isFinite(s.width) || !Number.isFinite(s.height) || s.width <= 0 || s.height <= 0)) return null;
  const count = sizes.length;
  const rawW = Math.max(...sizes.map((s) => s.width));
  const rawH = Math.max(...sizes.map((s) => s.height));
  let scale = Math.min(1, maxSide / Math.max(rawW, rawH));
  let cellWidth = 1;
  let cellHeight = 1;
  let grid = { columns: 1, rows: 1 };
  for (let attempt = 0; attempt < 64; attempt++) {
    cellWidth = Math.max(1, Math.round(rawW * scale));
    cellHeight = Math.max(1, Math.round(rawH * scale));
    grid = gridFor(count, cellWidth, cellHeight);
    const w = grid.columns * cellWidth;
    const h = grid.rows * cellHeight;
    if (h <= MAX_STRIP_SIDE && w * h <= MAX_STRIP_AREA) break;
    const byArea = Math.sqrt(MAX_STRIP_AREA / (w * h));
    const bySide = MAX_STRIP_SIDE / h;
    scale *= Math.min(0.95, byArea, bySide);
    if (cellWidth === 1 && cellHeight === 1) break;
  }
  const placements = sizes.map((s, k) => {
    const width = Math.max(1, Math.round(s.width * scale));
    const height = Math.max(1, Math.round(s.height * scale));
    const col = k % grid.columns;
    const row = Math.floor(k / grid.columns);
    return {
      x: col * cellWidth + Math.floor((cellWidth - Math.min(width, cellWidth)) / 2),
      y: row * cellHeight + cellHeight - Math.min(height, cellHeight),
      width: Math.min(width, cellWidth),
      height: Math.min(height, cellHeight),
    };
  });
  return {
    cellWidth,
    cellHeight,
    columns: grid.columns,
    rows: grid.rows,
    scale,
    stripWidth: grid.columns * cellWidth,
    stripHeight: grid.rows * cellHeight,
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
