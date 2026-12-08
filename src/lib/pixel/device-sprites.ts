import { PixelCanvas, toFrame, type IPixelFrame } from "./canvas";
import { PX, RGB_CYCLE } from "./palette";

export const MINER_SPRITE_W = 32;
export const MINER_SPRITE_H = 28;
export const GENERATOR_SPRITE_W = 34;
export const GENERATOR_SPRITE_H = 40;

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
  if (cache.size > 4000) cache.clear();
  cache.set(key, frame);
  return frame;
}

export function resolveSpriteRarity(rarity: string | null | undefined, minerId: number): TSpriteRarity {
  if (rarity && (RARITY_ORDER as readonly string[]).includes(rarity)) return rarity as TSpriteRarity;
  const index = Math.min(RARITY_ORDER.length - 1, Math.max(0, Math.floor((Math.max(1, minerId) - 1) / 9)));
  return minerId >= 100 ? "galactic" : RARITY_ORDER[index];
}

export interface IFanStyle {
  rim: string;
  rimHi: string;
  bed: string;
  blade: string;
  bladeHi: string;
  bladeLo: string;
  hub: string;
  core: string;
  guard: string | null;
}

export function drawRoundFan(c: PixelCanvas, x: number, y: number, d: number, style: IFanStyle, step: number, dir: 1 | -1, blades: number) {
  const r = d / 2;
  const cx = x + r;
  const cy = y + r;
  const sector = (Math.PI * 2) / blades;
  const rot = dir * step * (sector / 4);
  const hubR = Math.max(1, d * 0.13);
  const thick = d >= 11;
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < d; i++) {
      const dx = x + i + 0.5 - cx;
      const dy = y + j + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      const px = x + i;
      const py = y + j;
      if (dist > r - 1) {
        c.px(px, py, thick ? PX.outline : dy < 0 ? style.rimHi : style.rim);
        continue;
      }
      if (thick && dist > r - 2) {
        c.px(px, py, dy < -0.5 || dx < -r * 0.6 ? style.rimHi : style.rim);
        continue;
      }
      if (dist <= hubR) {
        c.px(px, py, dist <= hubR * 0.55 ? style.core : style.hub);
        continue;
      }
      const a = Math.atan2(dy, dx);
      const t = (((a - rot + dist * 0.45) % sector) + sector) % sector;
      let color = style.bed;
      if (t < sector * 0.5) color = t < sector * 0.14 ? style.bladeHi : t > sector * 0.38 ? style.bladeLo : style.blade;
      if (style.guard && d >= 13 && dist > r - 2.6 && color === style.bed) color = style.guard;
      c.px(px, py, color);
    }
  }
}

function screw(c: PixelCanvas, x: number, y: number) {
  c.px(x, y, PX.metal5);
  c.px(x + 1, y, PX.metal2);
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
  const seed = Math.max(1, Math.floor(Number(opts.minerId) || 1));
  const variant = (seed - 1) % 9;
  const key = `m:${seed}:${rarity}:${tier}:${frame}:${deficit ? 1 : 0}:${level}`;

  return memo(key, () => {
    const p = RARITY_PALETTE[rarity];
    const core = deficit ? PX.red : p.core;
    const c = new PixelCanvas(MINER_SPRITE_W, MINER_SPRITE_H);
    const rgb = level >= 3;
    const spin = deficit ? Math.floor(frame / 2) * 2 : frame;

    c.rect(3, 26, 4, 2, PX.outline);
    c.hline(4, 26, 2, PX.metal3);
    c.rect(25, 26, 4, 2, PX.outline);
    c.hline(26, 26, 2, PX.metal3);

    c.rect(2, 1, 28, 24, p.body);
    c.frame(1, 0, 30, 26, PX.outline, true);

    c.rect(2, 1, 28, 4, p.trim);
    c.hline(3, 1, 26, p.light);
    c.hline(2, 4, 28, rIndex >= 5 ? PX.gold1 : p.dark);
    c.px(2, 1, p.trim);
    c.px(29, 1, p.dark);

    c.rect(3, 2, 10, 2, p.dark);
    if (level > 0) {
      for (let l = 0; l < level; l++) {
        const lx = 4 + l * 3;
        c.px(lx, 3, PX.gold2).px(lx + 1, 2, PX.gold2).px(lx + 2, 3, PX.gold1);
      }
    } else {
      for (let vx = 4; vx < 12; vx += 2) c.px(vx, 2, PX.metal0).px(vx, 3, PX.metal3);
    }

    const emblem = EMBLEMS[rIndex];
    const emblemColor = rIndex >= 9 ? (frame % 2 === 0 ? p.light : core) : rIndex >= 5 ? PX.gold2 : p.light;
    c.rect(14, 1, 5, 4, p.dark);
    c.blit(15, 1, emblem as string[], { "#": emblemColor });

    c.rect(19, 2, 11, 2, p.dark);
    for (let t = 0; t < tier; t++) {
      const col = t % 5;
      const row = Math.floor(t / 5);
      c.px(20 + col * 2, 2 + row, t >= 5 ? PX.gold2 : core);
    }

    if (rIndex >= 5) {
      const sx = 3 + ((frame * 7) % 26);
      c.px(sx, 1, PX.white2);
      c.px(sx + 1, 1, p.light);
    }

    const finPeriod = 2 + (seed % 2);
    for (let y = 5; y <= 20; y++) {
      const fin = y % finPeriod === 1;
      c.hline(2, y, 3, fin ? p.trim : p.dark);
      c.px(2, y, fin ? p.light : p.body);
      c.hline(27, y, 3, fin ? p.body : p.dark);
      c.px(29, y, fin ? p.trim : PX.outline);
    }
    if (rIndex >= 2) {
      for (let y = 6; y <= 19; y += 4) {
        c.px(4, y, core);
        c.px(27, y, core);
      }
    }

    for (let y = 5; y <= 20; y++) {
      let sep: string = PX.outline;
      if (rIndex >= 7) sep = (y + frame * 2) % 6 === 0 ? p.light : core;
      c.px(5, y, sep);
      c.px(26, y, sep);
    }

    const panelBg = rIndex >= 11 ? "#120726" : PX.metal1;
    c.rect(6, 5, 20, 15, panelBg);
    c.frame(6, 5, 20, 15, PX.outline);
    c.hline(7, 6, 18, PX.metal2);
    c.vline(7, 6, 13, PX.metal2);
    c.hline(7, 18, 18, PX.metal0);

    if (rIndex >= 11) {
      const stars = [[9, 7], [22, 8], [12, 16], [20, 17], [16, 7], [8, 13]];
      stars.forEach(([sx, sy], i) => c.px(sx, sy, (i + frame) % 3 === 0 ? PX.white2 : p.trim));
    }

    const fanStyle = (i: number): IFanStyle => ({
      rim: rgb ? RGB_CYCLE[(i + frame) % RGB_CYCLE.length] : p.trim,
      rimHi: rgb ? RGB_CYCLE[(i + frame + 1) % RGB_CYCLE.length] : p.light,
      bed: PX.metal0,
      blade: deficit ? PX.metal3 : PX.metal5,
      bladeLo: deficit ? PX.metal2 : PX.metal4,
      bladeHi: deficit ? PX.metal4 : PX.white1,
      hub: PX.metal2,
      core,
      guard: PX.metal2,
    });

    const blades = 3 + (seed % 4);
    const accentPool = [core, p.light, p.trim];
    const accent = deficit ? PX.red : accentPool[Math.floor(seed / 2) % accentPool.length];
    const pulse = !deficit && frame % 2 === 0;

    const orb = (ox: number, oy: number, r: number, color: string) => {
      const size = Math.ceil(r * 2);
      for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
          const d = Math.hypot(i + 0.5 - r, j + 0.5 - r);
          if (d > r) continue;
          let col = color;
          if (d > r - 1) col = PX.outline;
          else if (d < r * 0.4) col = pulse ? PX.white2 : p.light;
          else if (i < r && j < r) col = p.light;
          c.px(ox + i, oy + j, col);
        }
      }
    };

    const bars = (x: number, y: number, w: number, h: number) => {
      c.rect(x, y, w, h, PX.screen0);
      c.frame(x, y, w, h, PX.outline);
      for (let bx = 0; bx < w - 2; bx++) {
        const bh = deficit ? 1 : 1 + ((bx * 5 + frame * 3 + seed) % Math.max(1, h - 2));
        c.vline(x + 1 + bx, y + h - 1 - bh, bh, bx % 2 === 0 ? core : p.trim);
      }
    };

    const vents = (x0: number, x1: number, y0: number, y1: number, vertical: boolean) => {
      if (vertical) {
        for (let vy = y0; vy <= y1; vy += 2) {
          c.hline(x0, vy, 2, PX.metal0);
          c.hline(x1, vy, 2, PX.metal0);
        }
      } else {
        for (let vx = x0; vx <= x1; vx += 2) {
          c.px(vx, y0, PX.metal0);
          c.px(vx, y1, PX.metal0);
        }
      }
    };

    switch (variant) {
      case 0:
        vents(8, 23, 8, 16, true);
        drawRoundFan(c, 10, 6, 13, fanStyle(0), spin, 1, blades);
        break;
      case 1:
        drawRoundFan(c, 7, 6, 13, fanStyle(0), spin, 1, blades);
        orb(20, 8, 2.5, accent);
        for (let i = 0; i < 4; i++) c.hline(21, 14 + i, 3, i < 1 + (frame % 4) ? accent : PX.metal2);
        break;
      case 2:
        vents(8, 24, 7, 17, false);
        drawRoundFan(c, 7, 8, 9, fanStyle(0), spin, 1, blades);
        drawRoundFan(c, 16, 8, 9, fanStyle(1), spin, -1, blades);
        break;
      case 3:
        drawRoundFan(c, 7, 6, 8, fanStyle(0), spin, 1, blades);
        drawRoundFan(c, 17, 6, 8, fanStyle(1), spin, -1, blades);
        bars(8, 14, 16, 5);
        break;
      case 4:
        for (let f = 0; f < 3; f++) drawRoundFan(c, 6 + f * 6, 6, 7, fanStyle(f), spin + f, f % 2 === 0 ? 1 : -1, Math.max(3, blades - 1));
        bars(8, 13, 16, 5);
        if (!deficit && frame % 2 === 0) c.px(22, 14, PX.white2);
        break;
      case 5:
        drawRoundFan(c, 7, 7, 11, fanStyle(0), spin, 1, blades);
        c.rect(20, 6, 4, 13, PX.screen0);
        c.frame(20, 6, 4, 13, PX.outline);
        for (let y = 0; y < 11; y++) {
          const lit = deficit ? y % 4 === 0 : (y + frame * 2) % 5 < 2;
          c.hline(21, 7 + y, 2, lit ? accent : PX.metal1);
        }
        break;
      case 6:
        drawRoundFan(c, 9, 6, 6, fanStyle(0), spin, 1, blades);
        drawRoundFan(c, 17, 6, 6, fanStyle(1), spin, -1, blades);
        drawRoundFan(c, 9, 12, 6, fanStyle(2), spin + 1, -1, blades);
        drawRoundFan(c, 17, 12, 6, fanStyle(3), spin + 1, 1, blades);
        c.px(15, 11, accent).px(16, 11, accent);
        break;
      case 7: {
        drawRoundFan(c, 9, 6, 13, fanStyle(0), spin, 1, blades);
        const ring: [number, number][] = [[7, 6], [24, 6], [24, 18], [7, 18]];
        ring.forEach(([rx, ry], i) => c.px(rx, ry, (i + frame) % 4 === 0 && !deficit ? PX.white2 : accent));
        break;
      }
      default:
        drawRoundFan(c, 7, 9, 6, fanStyle(0), spin, 1, blades);
        drawRoundFan(c, 20, 9, 6, fanStyle(1), spin, -1, blades);
        orb(12, 8, 3.5, accent);
        c.hline(13, 16, 6, p.dark);
        c.hline(14, 17, 4, accent);
        break;
    }

    screw(c, 7, 6);
    screw(c, 23, 6);
    screw(c, 7, 18);
    screw(c, 23, 18);

    if (level >= 2) {
      c.px(6, 5, PX.gold2).px(7, 5, PX.gold1).px(6, 6, PX.gold1);
      c.px(25, 5, PX.gold2).px(24, 5, PX.gold1).px(25, 6, PX.gold1);
      c.px(6, 19, PX.gold1).px(7, 19, PX.gold0).px(6, 18, PX.gold0);
      c.px(25, 19, PX.gold1).px(24, 19, PX.gold0).px(25, 18, PX.gold0);
    }

    c.rect(2, 20, 28, 2, p.dark);
    const grille = 3 + (seed % 2);
    for (let vx = 3; vx <= 27; vx += grille) {
      c.hline(vx, 20, 2, PX.outline);
      c.hline(vx, 21, 2, p.body);
    }

    c.rect(2, 22, 28, 3, PX.metal1);
    c.hline(2, 22, 28, PX.metal2);
    const leds = Math.min(4, 1 + Math.floor((tier - 1) / 3));
    for (let i = 0; i < leds; i++) {
      const on = deficit ? frame % 2 === 0 : (frame + i) % 3 !== 0;
      const color = deficit ? (on ? PX.red : PX.redDim) : on ? (i === 0 ? PX.green2 : core) : PX.metal2;
      c.px(4 + i * 2, 23, color);
    }
    if (rgb) {
      for (let x = 12; x <= 22; x++) c.px(x, 24, RGB_CYCLE[(x + frame) % RGB_CYCLE.length]);
    }
    c.hline(13, 23, 8, PX.metal3);
    for (let bx = 13; bx < 21; bx += 2) c.px(bx, 23, PX.white0);
    c.rect(24, 22, 4, 3, PX.metal0);
    c.px(25, 23, PX.metal4).px(26, 23, PX.metal4);
    c.px(28, 23, PX.outline).px(29, 23, PX.outline).px(30, 23, PX.outline);
    c.px(28, 22, PX.metal2);
    c.vline(31, 23, 5, PX.outline);
    c.px(31, 24, PX.metal3);

    if (rIndex >= 3) {
      c.px(2, 1, p.light).px(29, 1, p.light);
      c.px(2, 24, p.trim).px(29, 24, p.trim);
    }

    if (rIndex >= 10) {
      const on = frame % 2 === 0;
      c.px(0, on ? 2 : 4, p.light);
      c.px(31, on ? 4 : 2, p.light);
      if (frame === 1) c.px(16, 0, PX.white2);
    }

    return toFrame(c);
  });
}

export function getGeneratorSpriteFrame(tier: number, frame: number, active = true): IPixelFrame {
  const t = Math.min(10, Math.max(1, Math.floor(tier) || 1));
  const f = frame % 4;
  return memo(`g:${t}:${f}:${active ? 1 : 0}`, () => {
    const col = TIER_GEN[t];
    const W = GENERATOR_SPRITE_W;
    const c = new PixelCanvas(W, GENERATOR_SPRITE_H);
    const core = active ? col.core : PX.metal3;
    const glow = active ? col.glow : PX.metal4;

    c.rect(3, 38, 5, 2, PX.outline);
    c.hline(4, 38, 3, PX.metal3);
    c.rect(26, 38, 5, 2, PX.outline);
    c.hline(27, 38, 3, PX.metal3);

    c.rect(2, 33, 30, 5, col.body);
    c.frame(1, 32, 32, 7, PX.outline);
    c.hline(2, 33, 30, col.frame);
    c.hline(2, 37, 30, PX.metal0);
    for (let x = 4; x < W - 4; x += 5) {
      c.px(x, 35, PX.metal5);
      c.px(x + 1, 35, PX.metal2);
    }
    for (let i = 0; i < 4; i++) {
      const on = active && (f + i) % 4 !== 0;
      c.px(12 + i * 3, 36, on ? (i % 2 === 0 ? PX.green2 : core) : PX.metal2);
    }

    c.rect(5, 29, 24, 4, col.frame);
    c.frame(4, 28, 26, 5, PX.outline);
    c.hline(5, 29, 24, glow);
    c.hline(5, 31, 24, col.body);

    c.rect(10, 19, 14, 10, col.body);
    c.frame(9, 18, 16, 11, PX.outline);
    c.vline(10, 19, 9, col.frame);
    c.vline(23, 19, 9, PX.metal0);

    const gx = 13;
    const gy = 20;
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i < 7; i++) {
        const d = Math.hypot(i + 0.5 - 3.5, j + 0.5 - 3.5);
        if (d > 3.5) continue;
        c.px(gx + i, gy + j, d > 2.6 ? PX.outline : j < 3 ? PX.paper1 : PX.paper0);
      }
    }
    const needles: [number, number][][] = [
      [[-1, 0], [-2, -1]],
      [[-1, -1], [-1, -2]],
      [[0, -1], [1, -2]],
      [[1, -1], [2, -1]],
    ];
    const needle = active ? needles[f] : needles[0];
    c.px(gx + 3, gy + 3, PX.outline);
    needle.forEach(([nx, ny]) => c.px(gx + 3 + nx, gy + 3 + ny, PX.red));
    c.px(gx + 1, gy + 4, PX.green1).px(gx + 5, gy + 4, PX.red);

    for (let vx = 11; vx <= 22; vx += 2) c.px(vx, 27, PX.metal0);

    const turbineStyle: IFanStyle = {
      rim: col.frame,
      rimHi: glow,
      bed: PX.metal0,
      blade: active ? PX.metal5 : PX.metal3,
      bladeLo: active ? PX.metal4 : PX.metal2,
      bladeHi: active ? PX.white1 : PX.metal4,
      hub: PX.metal2,
      core,
      guard: PX.metal2,
    };
    const step = active ? f : 0;
    drawRoundFan(c, 0, 19, 11, turbineStyle, step, 1, 5);
    drawRoundFan(c, 23, 19, 11, turbineStyle, step, -1, 5);

    const pillar = (x: number, top: number) => {
      c.rect(x, top, 4, 19 - top, col.frame);
      c.frame(x - 1, top - 1, 6, 20 - top, PX.outline);
      c.vline(x, top, 19 - top, glow);
      c.vline(x + 3, top, 19 - top, col.body);
      for (let y = top + 2; y < 18; y += 3) c.hline(x, y, 4, PX.outline);
      c.rect(x, top - 3, 4, 2, PX.metal3);
      c.frame(x - 1, top - 4, 6, 4, PX.outline);
      c.hline(x, top - 3, 4, PX.metal5);
      c.px(x + 1, top - 4, active && f % 2 === 0 ? glow : core);
      c.px(x + 2, top - 4, core);
    };
    pillar(4, 10);
    pillar(26, 12);

    c.rect(8, 13, 4, 2, PX.metal3);
    c.hline(8, 12, 4, PX.outline);
    c.hline(8, 15, 4, PX.outline);
    c.hline(8, 13, 4, PX.metal5);
    c.rect(23, 15, 3, 2, PX.metal3);
    c.hline(23, 14, 3, PX.outline);
    c.hline(23, 17, 3, PX.outline);
    c.hline(23, 15, 3, PX.metal5);

    const gx0 = 11;
    const gw = 12;
    const gy0 = 6;
    const gh = 13;
    c.rect(gx0, gy0, gw, gh, PX.outline);
    for (let y = gy0 + 1; y < gy0 + gh - 1; y++) {
      for (let x = gx0 + 1; x < gx0 + gw - 1; x++) {
        if (!active) {
          c.px(x, y, (x + y) % 3 === 0 ? PX.metal2 : PX.metal1);
          continue;
        }
        const s =
          Math.sin(x * 0.9 + y * 0.55 + f * (Math.PI / 2)) +
          Math.sin(y * 0.8 - x * 0.35 - f * (Math.PI / 2));
        const color = s > 1.15 ? glow : s > 0.1 ? core : s > -0.8 ? col.frame : col.body;
        c.px(x, y, color);
      }
    }
    c.vline(gx0 + 1, gy0 + 1, gh - 2, "rgba(255,255,255,0.35)");
    c.vline(gx0 + 2, gy0 + 2, 3, "rgba(255,255,255,0.5)");
    c.vline(gx0 + gw - 2, gy0 + 1, gh - 2, "rgba(10,6,14,0.35)");
    if (t >= 8) {
      c.hline(gx0 + 1, gy0 + 4, gw - 2, PX.gold1);
      c.hline(gx0 + 1, gy0 + 8, gw - 2, PX.gold1);
      c.px(gx0 + 2 + ((f * 3) % 8), gy0 + 4, PX.gold2);
      c.px(gx0 + 9 - ((f * 3) % 8), gy0 + 8, PX.gold2);
    }

    c.rect(10, 17, 14, 2, col.frame);
    c.frame(9, 16, 16, 4, PX.outline);
    c.hline(10, 17, 14, PX.metal5);
    for (let x = 11; x < 23; x += 3) c.px(x, 18, PX.metal0);

    c.rect(10, 3, 14, 3, col.frame);
    c.frame(9, 2, 16, 5, PX.outline);
    c.hline(10, 3, 14, PX.metal5);
    c.hline(10, 5, 14, col.body);
    for (let x = 11; x < 23; x += 2) c.px(x, 4, PX.metal0);
    c.rect(14, 0, 6, 3, PX.metal3);
    c.frame(14, 0, 6, 3, PX.outline);
    c.hline(15, 1, 4, active && f % 2 === 0 ? glow : core);

    if (t >= 6) {
      c.vline(29, 2, 4, PX.metal4);
      c.px(29, 1, active && f % 2 === 1 ? PX.red : PX.redDim);
    }
    if (t >= 10 && active) {
      const sparks: [number, number][] = [[2, 6], [31, 8], [8, 1], [25, 3]];
      const [sx, sy] = sparks[f];
      c.px(sx, sy, glow);
    }

    return toFrame(c);
  });
}
