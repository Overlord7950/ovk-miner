import { PixelCanvas, toFrame, type IPixelFrame } from "./canvas";
import { PX } from "./palette";

export const MINER_SPRITE_W = 24;
export const MINER_SPRITE_H = 20;
export const GENERATOR_SPRITE_W = 28;
export const GENERATOR_SPRITE_H = 30;

export const RARITY_ORDER = [
  "common",
  "uncommon",
  "rare",
  "super_rare",
  "epic",
  "legendary",
  "mythic",
  "cosmic",
  "divine",
  "immortal",
  "supreme",
  "galactic",
] as const;

export type TSpriteRarity = (typeof RARITY_ORDER)[number];

interface IRarityPalette {
  dark: string;
  body: string;
  trim: string;
  light: string;
  core: string;
}

const RARITY_PALETTE: Record<TSpriteRarity, IRarityPalette> = {
  common: { dark: "#2b303b", body: "#4b5563", trim: "#6b7280", light: "#c7ccd6", core: "#3fe07c" },
  uncommon: { dark: "#123d24", body: "#1d6b3a", trim: "#2fb35c", light: "#a6f5c0", core: "#86efac" },
  rare: { dark: "#14244f", body: "#1e40af", trim: "#3b82f6", light: "#bfdbfe", core: "#93c5fd" },
  super_rare: { dark: "#2d1250", body: "#5b21b6", trim: "#8b5cf6", light: "#ddd6fe", core: "#c4b5fd" },
  epic: { dark: "#4a0f52", body: "#a21caf", trim: "#d946ef", light: "#f5d0fe", core: "#f0abfc" },
  legendary: { dark: "#4a2a08", body: "#8a5a12", trim: "#d99a1f", light: "#ffe28a", core: "#ff9d2e" },
  mythic: { dark: "#4c0d12", body: "#a3191f", trim: "#ef4444", light: "#fecaca", core: "#ff6b4a" },
  cosmic: { dark: "#0b3540", body: "#0e7490", trim: "#22d3ee", light: "#cffafe", core: "#67e8f9" },
  divine: { dark: "#5a4106", body: "#b08a1c", trim: "#fde68a", light: "#fffbeb", core: "#fff3b0" },
  immortal: { dark: "#4d0b2c", body: "#be185d", trim: "#f472b6", light: "#fce7f3", core: "#f9a8d4" },
  supreme: { dark: "#062f4a", body: "#0369a1", trim: "#38bdf8", light: "#e0f2fe", core: "#7dd3fc" },
  galactic: { dark: "#2a0b4a", body: "#6b21a8", trim: "#c084fc", light: "#f3e8ff", core: "#ff7ae0" },
};

const EMBLEMS: readonly (readonly string[])[] = [
  [".#.", "###", ".#."],
  ["#.#", ".#.", "#.#"],
  ["###", "#.#", "###"],
  [".#.", "#.#", ".#."],
  ["#..", ".#.", "..#"],
  ["#.#", "###", "#.#"],
  ["###", ".#.", ".#."],
  [".#.", "###", "#.#"],
  ["###", "###", ".#."],
  ["#.#", "#.#", "###"],
  ["###", "#.#", "#.#"],
  ["#.#", ".#.", "###"],
];

const TIER_GEN: Record<number, { frame: string; body: string; core: string; glow: string }> = {
  1: { frame: "#5a6a7a", body: "#2d3846", core: "#3fe07c", glow: "#b8ffd0" },
  2: { frame: "#2f9c55", body: "#14492a", core: "#5dfc9a", glow: "#d0ffe0" },
  3: { frame: "#3b82f6", body: "#16306e", core: "#4fc3ff", glow: "#d6f3ff" },
  4: { frame: "#8b5cf6", body: "#3a1a6e", core: "#c77dff", glow: "#f0dcff" },
  5: { frame: "#d99a1f", body: "#5a3a0a", core: "#ffd84d", glow: "#fff4c2" },
  6: { frame: "#ef4444", body: "#5c1218", core: "#ff7a5c", glow: "#ffd6cc" },
  7: { frame: "#ec4899", body: "#5e0f36", core: "#ff8fd0", glow: "#ffe0f2" },
  8: { frame: "#14b8a6", body: "#0b4a43", core: "#5eead4", glow: "#d9fff8" },
  9: { frame: "#06b6d4", body: "#0a3f4d", core: "#67e8f9", glow: "#e0fbff" },
  10: { frame: "#eab308", body: "#4d3a06", core: "#fff07a", glow: "#fffbe0" },
};

const cache = new Map<string, IPixelFrame>();

function memo(key: string, build: () => IPixelFrame): IPixelFrame {
  const hit = cache.get(key);
  if (hit) return hit;
  const frame = build();
  if (cache.size > 600) cache.clear();
  cache.set(key, frame);
  return frame;
}

export function resolveSpriteRarity(rarity: string | null | undefined, minerId: number): TSpriteRarity {
  if (rarity && (RARITY_ORDER as readonly string[]).includes(rarity)) return rarity as TSpriteRarity;
  const index = Math.min(RARITY_ORDER.length - 1, Math.max(0, Math.floor((Math.max(1, minerId) - 1) / 9)));
  return minerId >= 100 ? "galactic" : RARITY_ORDER[index];
}

function drawFan(c: PixelCanvas, x: number, y: number, size: number, rim: string, blade: string, hub: string, frame: number) {
  c.rect(x, y, size, size, PX.metal0);
  c.frame(x, y, size, size, rim, true);
  const mid = Math.floor(size / 2);
  const r = mid - 1;
  const diagonal = frame % 2 === 1;
  for (let i = 1; i <= r; i++) {
    if (diagonal) {
      c.px(x + mid - i, y + mid - i, blade);
      c.px(x + mid + i - 1, y + mid - i, blade);
      c.px(x + mid - i, y + mid + i - 1, blade);
      c.px(x + mid + i - 1, y + mid + i - 1, blade);
    } else {
      c.px(x + mid, y + mid - i, blade);
      c.px(x + mid, y + mid + i - 1, blade);
      c.px(x + mid - i, y + mid, blade);
      c.px(x + mid + i - 1, y + mid, blade);
    }
  }
  c.rect(x + mid - 1, y + mid - 1, 2, 2, hub);
}

export interface IMinerSpriteOptions {
  minerId: number;
  tier: number;
  rarity?: string | null;
  frame?: number;
  deficit?: boolean;
  upgradeLevel?: number | null;
}

export function getMinerSpriteFrame(opts: IMinerSpriteOptions): IPixelFrame {
  const tier = Math.min(10, Math.max(1, Math.floor(opts.tier) || 1));
  const rarity = resolveSpriteRarity(opts.rarity, opts.minerId);
  const rIndex = RARITY_ORDER.indexOf(rarity);
  const frame = (opts.frame ?? 0) % 4;
  const level = Math.min(3, Math.max(0, Math.floor(Number(opts.upgradeLevel ?? 0)) || 0));
  const deficit = Boolean(opts.deficit);
  const key = `m:${rarity}:${tier}:${frame}:${deficit ? 1 : 0}:${level}`;

  return memo(key, () => {
    const p = RARITY_PALETTE[rarity];
    const core = deficit ? PX.red : p.core;
    const c = new PixelCanvas(MINER_SPRITE_W, MINER_SPRITE_H);
    const W = MINER_SPRITE_W;
    const H = MINER_SPRITE_H;

    c.rect(1, 1, W - 2, H - 2, p.body);
    c.frame(0, 0, W, H, PX.outline, true);
    c.rect(1, 1, W - 2, 3, p.trim);
    c.hline(2, 1, W - 4, p.light);
    c.rect(1, H - 4, W - 2, 3, p.dark);
    c.hline(1, H - 4, W - 2, p.trim);
    c.vline(1, 4, H - 8, p.light);
    c.vline(W - 2, 4, H - 8, p.dark);

    const emblem = EMBLEMS[rIndex];
    c.blit(Math.floor(W / 2) - 1, 1, emblem as string[], { "#": rIndex >= 5 ? PX.gold2 : p.light });

    for (let t = 0; t < tier; t++) {
      const col = t % 5;
      const row = Math.floor(t / 5);
      c.px(W - 3 - col * 2, 1 + row * 2, PX.outline);
    }

    for (let l = 0; l < level; l++) {
      c.px(2 + l * 2, 2, PX.gold2);
      c.px(2 + l * 2, 1, PX.gold1);
    }

    const panelX = 3;
    const panelY = 5;
    const panelW = W - 6;
    const panelH = 10;
    c.rect(panelX, panelY, panelW, panelH, PX.metal1);
    c.frame(panelX, panelY, panelW, panelH, PX.outline);

    const fans = tier <= 3 ? 1 : tier <= 6 ? 2 : 3;
    const size = fans === 1 ? 8 : fans === 2 ? 8 : 6;
    const gap = fans === 3 ? 0 : 1;
    const total = fans * size + (fans - 1) * gap;
    const startX = panelX + Math.floor((panelW - total) / 2);
    const fanY = panelY + Math.floor((panelH - size) / 2);
    for (let f = 0; f < fans; f++) {
      drawFan(c, startX + f * (size + gap), fanY, size, p.trim, deficit ? PX.metal3 : p.light, core, frame + f);
    }

    if (fans === 1) {
      for (let v = 0; v < 3; v++) {
        c.hline(panelX + 1, panelY + 2 + v * 3, 2, PX.metal3);
        c.hline(panelX + panelW - 3, panelY + 2 + v * 3, 2, PX.metal3);
      }
    }

    if (rIndex >= 5) {
      c.hline(3, H - 3, W - 6, core);
      if (frame % 2 === 0) c.hline(5, H - 3, W - 10, p.light);
    }
    if (rIndex >= 7) {
      c.vline(2, 5, 10, core);
      c.vline(W - 3, 5, 10, core);
    }
    if (rIndex >= 10) {
      c.px(1, 0, p.light);
      c.px(W - 2, 0, p.light);
      c.px(0, 1, p.light);
      c.px(W - 1, 1, p.light);
    }

    const leds = Math.min(4, 1 + Math.floor((tier - 1) / 3));
    for (let i = 0; i < leds; i++) {
      const on = deficit ? frame % 2 === 0 : (frame + i) % 3 !== 0;
      c.px(3 + i * 2, H - 2, on ? (deficit ? PX.red : PX.green2) : PX.metal2);
    }
    c.px(W - 4, H - 2, PX.metal4);
    c.px(W - 3, H - 2, PX.metal4);

    return toFrame(c);
  });
}

export function getGeneratorSpriteFrame(tier: number, frame: number, active = true): IPixelFrame {
  const t = Math.min(10, Math.max(1, Math.floor(tier) || 1));
  const f = frame % 4;
  return memo(`g:${t}:${f}:${active ? 1 : 0}`, () => {
    const col = TIER_GEN[t];
    const W = GENERATOR_SPRITE_W;
    const H = GENERATOR_SPRITE_H;
    const c = new PixelCanvas(W, H);
    const core = active ? col.core : PX.metal3;
    const glow = active ? col.glow : PX.metal4;

    c.rect(2, H - 5, W - 4, 4, col.body);
    c.frame(1, H - 6, W - 2, 6, PX.outline);
    c.hline(2, H - 5, W - 4, col.frame);
    for (let x = 4; x < W - 4; x += 4) c.px(x, H - 3, PX.metal4);
    c.rect(3, H - 1, 3, 1, PX.outline);
    c.rect(W - 6, H - 1, 3, 1, PX.outline);

    const cx = 9;
    const cw = 10;
    const cy = 6;
    const ch = 17;
    c.rect(cx, cy, cw, ch, PX.outline);
    c.rect(cx + 1, cy + 1, cw - 2, ch - 2, active ? col.body : PX.metal1);
    for (let y = cy + 2; y < cy + ch - 2; y++) {
      const phase = (y + f * 2) % 6;
      const width = phase < 3 ? 4 : 6;
      const x0 = cx + Math.floor((cw - width) / 2);
      c.hline(x0, y, width, core);
      if (active && (phase === 1 || phase === 4)) c.px(cx + Math.floor(cw / 2) - 1 + (f % 2), y, glow);
    }
    c.vline(cx + 1, cy + 1, ch - 2, "rgba(255,255,255,0.28)");
    c.hline(cx, cy + 4, cw, col.frame);
    c.hline(cx, cy + ch - 5, cw, col.frame);

    c.rect(cx - 1, cy - 3, cw + 2, 4, col.frame);
    c.frame(cx - 1, cy - 3, cw + 2, 4, PX.outline);
    c.hline(cx + 1, cy - 2, cw - 2, PX.metal5);
    c.rect(cx + 3, cy - 5, 4, 2, col.frame);
    c.frame(cx + 3, cy - 5, 4, 2, PX.outline);
    if (active && f % 2 === 0) c.px(cx + 4, cy - 5, glow);

    c.rect(cx - 1, cy + ch - 1, cw + 2, 3, col.frame);
    c.frame(cx - 1, cy + ch - 1, cw + 2, 3, PX.outline);

    const turbine = (x: number, phase: number) => {
      const y = 13;
      c.rect(x, y, 7, 7, PX.metal1);
      c.frame(x, y, 7, 7, PX.outline, true);
      c.frame(x + 1, y + 1, 5, 5, col.frame, true);
      const diag = (f + phase) % 2 === 1;
      if (diag) {
        c.px(x + 2, y + 2, PX.metal5).px(x + 4, y + 2, PX.metal5).px(x + 2, y + 4, PX.metal5).px(x + 4, y + 4, PX.metal5);
      } else {
        c.px(x + 3, y + 2, PX.metal5).px(x + 3, y + 4, PX.metal5).px(x + 2, y + 3, PX.metal5).px(x + 4, y + 3, PX.metal5);
      }
      c.px(x + 3, y + 3, core);
    };
    turbine(2, 0);
    turbine(W - 9, 1);

    c.rect(4, 5, 2, 8, col.frame);
    c.frame(3, 4, 4, 1, PX.outline);
    c.vline(3, 5, 8, PX.outline);
    c.vline(6, 5, 8, PX.outline);
    c.rect(W - 6, 7, 2, 6, col.frame);
    c.vline(W - 7, 7, 6, PX.outline);
    c.vline(W - 4, 7, 6, PX.outline);
    c.hline(W - 7, 6, 4, PX.outline);
    if (t >= 6) {
      c.rect(W - 5, 2, 1, 5, PX.metal4);
      c.px(W - 5, 1, active && f % 2 === 1 ? PX.red : PX.redDim);
    }

    for (let i = 0; i < 3; i++) {
      const on = active && (f + i) % 3 !== 0;
      c.px(11 + i * 3, H - 4, on ? PX.green2 : PX.metal2);
    }

    return toFrame(c);
  });
}
