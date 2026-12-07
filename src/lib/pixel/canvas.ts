/**
 * Minimal pixel-art engine.
 *
 * Sprites are drawn into a fixed-size grid of colors (one cell = one "art pixel")
 * and then converted into SVG paths: one <path> per color, each row of equal
 * pixels merged into a single rectangle. Rendered with shape-rendering="crispEdges"
 * and an integer device-pixel scale, the result stays perfectly sharp.
 */

export type TPixelColor = string;

/** Legend for ASCII sprites: one character → color (null = transparent) */
export type TLegend = Record<string, TPixelColor | null>;

export interface IPixelPath {
  color: TPixelColor;
  d: string;
}

export interface IPixelLayer {
  paths: IPixelPath[];
}

/** Ready-to-render sprite frame: size in art pixels + layers drawn in order */
export interface IPixelFrame {
  w: number;
  h: number;
  layers: IPixelLayer[];
}

export class PixelCanvas {
  readonly w: number;
  readonly h: number;
  private readonly cells: (TPixelColor | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Array<TPixelColor | null>(w * h).fill(null);
  }

  get(x: number, y: number): TPixelColor | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.cells[y * this.w + x];
  }

  /** Paints one pixel; out-of-bounds writes are silently clipped */
  px(x: number, y: number, color: TPixelColor | null): this {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.cells[y * this.w + x] = color;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, color: TPixelColor | null): this {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) this.px(i, j, color);
    }
    return this;
  }

  hline(x: number, y: number, len: number, color: TPixelColor | null): this {
    return this.rect(x, y, len, 1, color);
  }

  vline(x: number, y: number, len: number, color: TPixelColor | null): this {
    return this.rect(x, y, 1, len, color);
  }

  /** 1px frame around a rectangle (corners optional — rounded pixel look) */
  frame(x: number, y: number, w: number, h: number, color: TPixelColor, roundCorners = false): this {
    const o = roundCorners ? 1 : 0;
    this.hline(x + o, y, w - o * 2, color);
    this.hline(x + o, y + h - 1, w - o * 2, color);
    this.vline(x, y + o, h - o * 2, color);
    this.vline(x + w - 1, y + o, h - o * 2, color);
    return this;
  }

  /** Checkerboard fill — classic pixel-art dithering for textures and shadows */
  dither(x: number, y: number, w: number, h: number, color: TPixelColor, parity = 0): this {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        if ((i + j + parity) % 2 === 0) this.px(i, j, color);
      }
    }
    return this;
  }

  /**
   * Draws an ASCII sprite. Each character is looked up in the legend;
   * characters missing from the legend (and null entries) are transparent.
   */
  blit(x: number, y: number, rows: readonly string[], legend: TLegend, flipX = false): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[flipX ? row.length - 1 - i : i];
        const color = legend[ch];
        if (color) this.px(x + i, y + j, color);
      }
    });
    return this;
  }

  /** Converts the grid into per-color SVG paths (row runs merged into rects) */
  toLayer(): IPixelLayer {
    const byColor = new Map<TPixelColor, string[]>();
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const color = this.cells[y * this.w + x];
        if (!color) {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < this.w && this.cells[y * this.w + end] === color) end++;
        const parts = byColor.get(color) ?? [];
        parts.push(`M${x} ${y}h${end - x}v1h-${end - x}z`);
        byColor.set(color, parts);
        x = end;
      }
    }
    return {
      paths: Array.from(byColor, ([color, parts]) => ({ color, d: parts.join("") })),
    };
  }
}

/** Packs several canvases (drawn bottom → top) into a renderable frame */
export function toFrame(...layers: PixelCanvas[]): IPixelFrame {
  const [first] = layers;
  return {
    w: first.w,
    h: first.h,
    layers: layers.map((c) => c.toLayer()),
  };
}

/**
 * Largest CSS scale ≤ `fit` that maps one art pixel onto a whole number
 * of physical screen pixels — so no art pixel is ever blurred or uneven.
 */
export function snapPixelScale(fit: number, dpr: number): number {
  const ratio = dpr > 0 ? dpr : 1;
  const devicePixels = Math.max(1, Math.floor(fit * ratio + 1e-6));
  return devicePixels / ratio;
}
