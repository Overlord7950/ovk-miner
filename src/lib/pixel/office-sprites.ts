import { PixelCanvas, toFrame, type IPixelFrame, type TLegend } from "./canvas";
import { PX, RGB_CYCLE } from "./palette";
import { drawRoundFan, type IFanStyle } from "./device-sprites";

export const ANIM_FRAMES = 4;

export const ROOM_ART_W = 500;
export const ROOM_ART_H = 200;

export const WORKSTATION_W = 140;
export const WORKSTATION_H = 88;

const K = PX.outline;

function noise(x: number, y: number, seed = 0): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function withAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function memo<T>(build: (key: string) => T): (key: string) => T {
  const cache = new Map<string, T>();
  return (key) => {
    let value = cache.get(key);
    if (value === undefined) {
      value = build(key);
      cache.set(key, value);
    }
    return value;
  };
}

const HEAD = [
  "...KKKKKK...",
  "..KbbccbbK..",
  ".KbbcccbbbK.",
  ".KbbbccbbbK.",
  "KbbbbbbbbbaK",
  "KabbbbbbbbaK",
  "KsabbbbbbaeK",
  "KsaabbbbaaeK",
  ".KaaaabaaaK.",
  ".KeaaaaaaeK.",
  "..KesssseK..",
  "...KsseeK...",
];
const HEAD_LEGEND: TLegend = {
  K,
  a: PX.hair0,
  b: PX.hair1,
  c: PX.hair2,
  s: PX.skin1,
  e: PX.skin0,
};

const TORSO = [
  "......KKKKKKKK......",
  "....KK21111112KK....",
  "..KK3322111111223KK.",
  ".K4433322111122333K.",
  "K443333222222223332K",
  "K433333322222233322K",
  "K433333332222333322K",
  "K433333332222333221K",
  ".K3333333222233321K.",
  ".K3333333222233321K.",
  "..K33333322223321K..",
  "..K33333322223321K..",
  "..K33333322223321K..",
  "..K33333322223321K..",
];
const TORSO_LEGEND: TLegend = {
  K,
  "1": PX.hoodie0,
  "2": PX.hoodie1,
  "3": PX.hoodie2,
  "4": PX.hoodie3,
};

const ARM = [
  ".....KK",
  "....K43",
  "...K433",
  "..K4332",
  "..K332K",
  ".K332K.",
  ".KssK..",
  "KsseK..",
  ".KKK...",
];
const ARM_LEGEND: TLegend = { ...TORSO_LEGEND, s: PX.skin2, e: PX.skin1 };

const MUG = [
  ".KKKKKK...",
  "KvccccvK..",
  "KwuuuuvKK.",
  "KwGgggvK.K",
  "KwggggvK.K",
  "KwuuuuvKK.",
  "KwuuuuvK..",
  "KvuuuuvK..",
  ".KKKKKK...",
];
const MUG_LEGEND: TLegend = {
  K,
  v: PX.white0,
  u: PX.white1,
  w: PX.white2,
  c: PX.coffee,
  g: PX.hoodie2,
  G: PX.hoodie3,
};

const PAPERS = [
  "..KKKKKKKKKK.",
  ".KppllpplppK.",
  "KppppppppppKK",
  "KqqqqqqqqqqqK",
  ".KKKKKKKKKKK.",
];
const PAPERS_LEGEND: TLegend = { K, p: PX.paper1, l: PX.ink, q: PX.paper0 };

const SPEAKER = [
  ".KKKKKK.",
  "KhhhhhlK",
  "KhlKKllK",
  "KlKnnKlK",
  "KllKKlmK",
  "KlKKKKmK",
  "KKnnnnKK",
  "KKncnnKK",
  "KKnnnnKK",
  "KlKKKKmK",
  "KlllgmmK",
  "KmmmmmmK",
  ".KKKKKK.",
];
const SPEAKER_LEGEND: TLegend = {
  K,
  h: PX.metal4,
  l: PX.metal3,
  m: PX.metal2,
  n: PX.metal0,
  c: PX.metal5,
  g: PX.green2,
};

const MOUSE = [".KK.", "KwuK", "KuuK", "KuvK", ".KK."];
const MOUSE_LEGEND: TLegend = { K, w: PX.white2, u: PX.white1, v: PX.white0 };

const WHEEL = [".KK.", "KmmK", "KmnK", ".KK."];
const WHEEL_LEGEND: TLegend = { K, m: PX.metal3, n: PX.metal1 };

function drawFan(c: PixelCanvas, ox: number, oy: number, frame: number, ring: string) {
  const blades = 5;
  const period = (Math.PI * 2) / blades;
  const rot = (frame % ANIM_FRAMES) * (period / ANIM_FRAMES);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const r = Math.sqrt(dx * dx + dy * dy);
      let color: string | null = null;
      if (r > 7.9) color = null;
      else if (r > 6.9) color = K;
      else if (r > 5.6) color = dy < -2 && dx < 2 ? PX.white2 : ring;
      else if (r > 5.0) color = PX.metal0;
      else if (r < 1.6) color = PX.metal5;
      else if (r < 2.5) color = PX.metal2;
      else {
        const a = (Math.atan2(dy, dx) + rot + Math.PI * 4) % period;
        if (a < period * 0.42) color = a < period * 0.12 ? PX.metal5 : PX.metal3;
        else color = PX.metal1;
      }
      if (color) c.px(ox + x, oy + y, color);
    }
  }
}

function drawScreen(c: PixelCanvas, frame: number, alert: boolean) {
  const x0 = 52;
  const y0 = 12;
  const w = 41;
  const h = 20;
  const line = alert ? PX.red : PX.green2;
  const fill = alert ? PX.redDim : PX.green1;

  c.rect(x0, y0, w, h, PX.screen0);

  c.rect(x0, y0, w, 3, PX.screen1);
  c.px(x0 + 2, y0 + 1, PX.red);
  c.px(x0 + 4, y0 + 1, PX.amber);
  c.px(x0 + 6, y0 + 1, PX.green2);
  c.hline(x0 + 26, y0 + 1, 12, alert && frame % 2 === 0 ? PX.red : PX.screen2);

  const codeLens = [
    [9, 6, 11, 7],
    [11, 8, 6, 9],
    [7, 10, 9, 5],
    [10, 5, 8, 11],
  ][frame % ANIM_FRAMES];
  const codeColors = [PX.cyan, PX.green2, PX.amber, PX.green1];
  codeLens.forEach((len, i) => {
    c.hline(x0 + 2, y0 + 5 + i * 2, len, codeColors[i]);
  });
  const lastLen = codeLens[codeLens.length - 1];
  if (frame % 2 === 0) c.rect(x0 + 3 + lastLen, y0 + 10, 1, 2, PX.green3);

  const gx = x0 + 15;
  const gy = y0 + 4;
  const gw = 24;
  const gh = 11;
  c.frame(gx - 1, gy - 1, gw + 2, gh + 2, PX.screen2);
  for (let i = 0; i < gw; i += 2) {
    c.px(gx + i, gy + 3, PX.screen1);
    c.px(gx + i, gy + 7, PX.screen1);
  }
  const shift = frame * 2;
  for (let i = 0; i < gw; i++) {
    const t = i + shift;
    const trend = alert ? (gw - i) * 0.35 : i * 0.3;
    const v = Math.round(1 + trend + Math.sin(t * 0.9) * 1.6 + Math.sin(t * 0.37) * 1.4);
    const top = gy + gh - 1 - Math.max(0, Math.min(gh - 1, v));
    for (let y = top + 1; y < gy + gh; y++) {
      if ((i + y) % 2 === 0) c.px(gx + i, y, fill);
    }
    c.px(gx + i, top, line);
  }

  const by = y0 + h - 3;
  c.rect(x0 + 15, by, 24, 2, PX.screen1);
  c.rect(x0 + 15, by, 3 + frame * 7, 2, alert ? PX.red : PX.amber);
  c.px(x0 + 2, by, PX.green1);
  c.px(x0 + 4, by, PX.green1);
}

function drawDesk(c: PixelCanvas) {
  const x0 = 2;
  const x1 = 107;
  const w = x1 - x0 + 1;

  c.hline(x0 + 1, 41, w - 2, K);
  c.vline(x0, 42, 9, K);
  c.vline(x1, 42, 9, K);
  c.hline(x0 + 1, 42, w - 2, PX.wood2);
  c.rect(x0 + 1, 43, w - 2, 4, PX.wood3);
  c.hline(x0 + 1, 47, w - 2, PX.wood5);
  for (let x = x0 + 1; x < x1; x++) {
    for (let y = 43; y <= 46; y++) {
      const n = noise(x, y, 1);
      if (n > 0.86) c.px(x, y, PX.wood2);
      else if (n < 0.1) c.px(x, y, PX.wood4);
    }
  }
  c.hline(x0 + 1, 48, w - 2, PX.wood3);
  c.hline(x0 + 1, 49, w - 2, PX.wood2);
  c.hline(x0 + 1, 50, w - 2, PX.wood1);
  c.hline(x0, 51, w, K);

  c.rect(4, 52, 8, 33, K);
  c.rect(5, 52, 6, 32, PX.wood2);
  c.vline(5, 52, 32, PX.wood3);
  c.vline(10, 52, 32, PX.wood1);
  c.hline(5, 52, 6, PX.wood1);

  c.rect(12, 52, 65, 11, PX.wood1);
  c.hline(12, 52, 65, PX.wood0);
  c.hline(12, 62, 65, PX.wood0);
  c.dither(12, 53, 65, 9, PX.wood0, 1);

  const px0 = 77;
  const pw = 29;
  c.rect(px0, 52, pw, 33, K);
  const drawers = [53, 64, 75];
  drawers.forEach((dy, i) => {
    const dh = i === 2 ? 9 : 10;
    c.rect(px0 + 1, dy, pw - 2, dh, PX.wood3);
    c.hline(px0 + 1, dy, pw - 2, PX.wood4);
    c.vline(px0 + 1, dy, dh, PX.wood4);
    c.hline(px0 + 1, dy + dh - 1, pw - 2, PX.wood2);
    c.vline(px0 + pw - 2, dy, dh, PX.wood2);
    const hx = px0 + 10;
    const hy = dy + 3;
    c.hline(hx + 1, hy, 7, K);
    c.vline(hx, hy + 1, 2, K);
    c.vline(hx + 8, hy + 1, 2, K);
    c.hline(hx + 1, hy + 1, 7, PX.gold2);
    c.hline(hx + 1, hy + 2, 7, PX.gold1);
    c.hline(hx + 1, hy + 3, 7, PX.gold0);
  });
}

function drawMonitor(c: PixelCanvas, frame: number, alert: boolean) {
  const x0 = 48;
  const y0 = 8;
  const w = 49;
  const h = 30;

  c.rect(x0 + 1, y0, w - 2, h, K);
  c.rect(x0, y0 + 1, w, h - 2, K);
  c.rect(x0 + 1, y0 + 1, w - 2, h - 2, PX.metal3);
  c.hline(x0 + 2, y0 + 1, w - 4, PX.metal4);
  c.vline(x0 + 1, y0 + 2, h - 4, PX.metal4);
  c.vline(x0 + w - 2, y0 + 2, h - 4, PX.metal2);
  c.rect(x0 + 2, y0 + h - 5, w - 4, 3, PX.metal2);
  c.hline(x0 + 2, y0 + h - 2, w - 4, PX.metal1);

  c.frame(51, 11, 43, 22, K);
  drawScreen(c, frame, alert);

  c.hline(x0 + 22, y0 + h - 4, 5, PX.metal4);
  c.px(x0 + w - 7, y0 + h - 4, K);
  c.px(x0 + w - 6, y0 + h - 4, alert ? PX.red : PX.green2);
  c.px(x0 + w - 5, y0 + h - 4, K);

  c.rect(x0 + 2, y0 + 1, 3, 3, PX.gold2);
  c.px(x0 + 4, y0 + 3, PX.gold1);

  c.rect(69, 38, 6, 4, K);
  c.rect(70, 38, 4, 4, PX.metal2);
  c.vline(70, 38, 4, PX.metal3);
  c.hline(65, 42, 14, PX.metal4);
  c.px(64, 42, K);
  c.px(79, 42, K);
  c.hline(65, 43, 14, PX.metal2);
  c.px(64, 43, K);
  c.px(79, 43, K);
  c.hline(65, 44, 14, K);
}

function drawKeyboard(c: PixelCanvas, frame: number) {
  const x0 = 34;
  const w = 33;
  c.hline(x0 + 1, 43, w - 2, K);
  c.vline(x0, 44, 3, K);
  c.vline(x0 + w - 1, 44, 3, K);
  c.rect(x0 + 1, 44, w - 2, 3, PX.metal1);
  for (let row = 0; row < 2; row++) {
    const y = 44 + row;
    const offset = row;
    for (let x = x0 + 2 + offset; x < x0 + w - 2; x += 2) {
      const rgb = RGB_CYCLE[(Math.floor((x - x0) / 4) + frame + row) % RGB_CYCLE.length];
      c.px(x, y, row === 0 ? PX.metal5 : PX.metal4);
      if ((x + frame) % 7 === 0) c.px(x, y, withAlpha(rgb, 0.9));
    }
  }
  c.hline(x0 + 9, 46, 15, PX.metal4);
  c.px(x0 + 2, 46, PX.metal3);
  c.px(x0 + w - 3, 46, PX.metal3);
  c.hline(x0 + 1, 47, w - 2, PX.metal0);
  const pressed = [
    [x0 + 4, 44],
    [x0 + 27, 45],
    [x0 + 6, 45],
    [x0 + 28, 44],
  ][frame % ANIM_FRAMES];
  c.px(pressed[0], pressed[1], PX.green3);
  c.px(pressed[0], pressed[1] + 1, PX.green1);
}

function drawLamp(c: PixelCanvas, on: boolean) {
  const bx = 24;
  c.rect(bx, 39, 8, 2, K);
  c.hline(bx + 1, 39, 6, PX.metal3);
  c.vline(bx + 3, 28, 11, K);
  c.vline(bx + 4, 28, 11, PX.metal4);
  c.hline(bx + 4, 27, 6, K);
  c.hline(bx + 4, 28, 5, PX.metal3);
  c.rect(bx + 8, 26, 6, 4, K);
  c.rect(bx + 9, 26, 4, 3, PX.accent1);
  c.hline(bx + 9, 26, 4, "#ff7a8a");
  c.hline(bx + 9, 30, 4, on ? PX.gold2 : PX.metal3);
}

function drawChair(c: PixelCanvas) {
  c.hline(36, 66, 29, K);
  c.vline(35, 67, 4, K);
  c.vline(65, 67, 4, K);
  c.hline(36, 67, 29, PX.chair3);
  c.hline(36, 68, 29, PX.chair2);
  c.hline(36, 69, 29, PX.chair2);
  c.hline(36, 70, 29, PX.chair1);
  c.hline(36, 71, 29, K);

  for (const ax of [32, 63]) {
    c.rect(ax + 2, 58, 2, 9, PX.metal2);
    c.vline(ax + 1, 58, 9, K);
    c.vline(ax + 4, 58, 9, K);
    c.rect(ax, 55, 6, 3, K);
    c.hline(ax + 1, 56, 4, PX.chair2);
  }

  const bx = 39;
  const bw = 23;
  const by = 50;
  const bh = 17;
  c.rect(bx + 1, by, bw - 2, bh, K);
  c.rect(bx, by + 1, bw, bh - 1, K);
  c.rect(bx + 1, by + 1, bw - 2, bh - 1, PX.chair2);
  c.rect(bx + 6, by - 4, bw - 12, 4, K);
  c.rect(bx + 7, by - 3, bw - 14, 3, PX.chair2);
  c.hline(bx + 7, by - 3, bw - 14, PX.chair3);
  c.hline(bx + 9, by - 2, bw - 18, PX.accent1);
  c.hline(bx + 2, by + 1, bw - 4, PX.chair3);
  c.vline(bx + 1, by + 2, bh - 3, PX.chair3);
  c.vline(bx + bw - 2, by + 2, bh - 3, PX.chair1);
  for (const sx of [bx + 5, bx + 16]) {
    c.vline(sx, by + 1, bh - 2, PX.accent1);
    c.vline(sx + 1, by + 1, bh - 2, PX.accent0);
  }
  c.hline(bx + 7, by + 9, 9, PX.chair1);
  c.hline(bx + 7, by + 13, 9, PX.chair1);
  c.px(bx + 11, by + 3, PX.green2);
  c.px(bx + 10, by + 4, PX.green2);
  c.px(bx + 12, by + 4, PX.green2);
  c.px(bx + 11, by + 5, PX.green2);
  c.px(bx + 11, by + 4, PX.green1);

  c.rect(46, 72, 8, 2, K);
  c.hline(47, 72, 6, PX.chair2);
  c.rect(48, 74, 4, 5, K);
  c.vline(49, 74, 5, PX.metal4);
  c.vline(50, 74, 5, PX.metal3);
  c.rect(33, 79, 35, 3, K);
  c.hline(34, 80, 33, PX.metal2);
  c.hline(46, 79, 8, PX.metal3);
  for (const wx of [33, 48, 64]) c.blit(wx, 82, WHEEL, WHEEL_LEGEND);
}

function drawCharacter(c: PixelCanvas, frame: number) {
  const tx = 40;
  const ty = 36;
  const leftLift = frame % ANIM_FRAMES === 1 ? 1 : 0;
  const rightLift = frame % ANIM_FRAMES === 3 ? 1 : 0;
  c.blit(tx - 5, ty + 2 - leftLift, ARM, ARM_LEGEND);
  c.blit(tx + 18, ty + 2 - rightLift, ARM, ARM_LEGEND, true);
  c.blit(tx, ty, TORSO, TORSO_LEGEND);
  const nod = frame % ANIM_FRAMES === 2 ? 1 : 0;
  c.blit(tx + 4, ty - 10 + nod, HEAD, HEAD_LEGEND);
  const hy = ty - 11 + nod;
  c.hline(tx + 6, hy, 8, K);
  c.hline(tx + 7, hy + 1, 6, PX.metal1);
  c.vline(tx + 4, hy + 2, 3, K);
  c.vline(tx + 15, hy + 2, 3, K);
  c.rect(tx + 3, hy + 5, 2, 3, PX.metal1);
  c.rect(tx + 15, hy + 5, 2, 3, PX.metal1);
  c.px(tx + 3, hy + 6, frame % 2 === 0 ? PX.green2 : PX.green1);
  c.px(tx + 16, hy + 6, frame % 2 === 0 ? PX.green1 : PX.green2);
}

function drawTower(c: PixelCanvas, frame: number, alert: boolean) {
  const x0 = 110;
  const y0 = 40;
  const w = 24;
  const h = 45;

  c.rect(x0 + 1, y0, w - 2, h, K);
  c.rect(x0, y0 + 1, w, h - 2, K);
  c.rect(x0 + 1, y0 + 1, w - 2, h - 2, PX.metal2);
  c.hline(x0 + 2, y0 + 1, w - 4, PX.metal4);

  c.rect(x0 + 1, y0 + 2, w - 2, 4, PX.metal3);
  c.hline(x0 + 3, y0 + 3, 3, K);
  c.hline(x0 + 7, y0 + 3, 3, K);
  c.px(x0 + 13, y0 + 3, frame % 2 === 0 ? PX.amber : PX.metal1);
  c.frame(x0 + 16, y0 + 2, 4, 4, K, true);
  c.rect(x0 + 17, y0 + 3, 2, 2, alert ? PX.red : PX.cyan);
  c.hline(x0 + 1, y0 + 6, w - 2, K);

  for (let y = y0 + 8; y < y0 + h - 2; y += 2) {
    c.px(x0 + 3, y, PX.metal0);
    c.px(x0 + w - 4, y, PX.metal0);
  }
  c.vline(x0 + w - 2, y0 + 7, h - 9, PX.metal1);

  for (let y = y0 + 7; y < y0 + h - 2; y++) {
    const idx = (Math.floor((y - y0) / 5) + frame) % RGB_CYCLE.length;
    c.px(x0 + 1, y, RGB_CYCLE[idx]);
  }

  drawFan(c, x0 + 4, y0 + 9, frame, RGB_CYCLE[frame % RGB_CYCLE.length]);
  drawFan(c, x0 + 4, y0 + 26, frame + 1, RGB_CYCLE[(frame + 2) % RGB_CYCLE.length]);

  c.rect(x0 + 2, y0 + h, 4, 1, K);
  c.rect(x0 + w - 6, y0 + h, 4, 1, K);
}

function drawCardboardBox(c: PixelCanvas, x: number, y: number, w: number, h: number) {
  c.rect(x, y, w, h, K);
  c.rect(x + 1, y + 1, w - 2, h - 2, PX.card1);
  c.hline(x + 1, y + 1, w - 2, PX.card2);
  c.vline(x + w - 2, y + 2, h - 3, PX.card0);
  const mid = x + Math.floor(w / 2);
  c.vline(mid, y + 1, 4, PX.card2);
  c.hline(x + 1, y + 4, w - 2, PX.card0);
  c.rect(x + 2, y + 6, 4, 2, PX.paper1);
}

function drawAmbient(c: PixelCanvas, frame: number, alert: boolean) {
  const glow = alert ? "rgba(239,68,68,0.12)" : "rgba(63,224,124,0.1)";
  const glowEdge = alert ? "rgba(239,68,68,0.07)" : "rgba(63,224,124,0.06)";
  c.rect(45, 5, 55, 37, glow);
  c.frame(44, 4, 57, 39, glowEdge);
  c.dither(42, 2, 61, 2, glowEdge, frame % 2);
  c.dither(42, 4, 2, 38, glowEdge, frame % 2);
  c.dither(101, 4, 2, 38, glowEdge, frame % 2);

  if (!alert || frame % 2 === 0) {
    c.dither(32, 37, 7, 4, "rgba(255,216,77,0.35)", frame % 2);
  }
  c.rect(12, 63, 65, 22, PX.shadowSoft);
  c.rect(3, 85, 105, 2, PX.shadow);
  c.dither(3, 87, 105, 1, PX.shadow);

  c.rect(31, 85, 39, 2, PX.shadow);

  c.rect(109, 85, 26, 2, PX.shadow);
  const rgb = withAlpha(RGB_CYCLE[frame % RGB_CYCLE.length], 0.35);
  c.dither(110, 87, 24, 1, rgb, frame % 2);
}

function drawOverlay(c: PixelCanvas, base: PixelCanvas, frame: number) {
  const screenColors = new Set<string>([
    PX.screen0,
    PX.screen1,
    PX.screen2,
    PX.green1,
    PX.green2,
    PX.green3,
    PX.amber,
    PX.cyan,
    PX.red,
    PX.redDim,
  ]);
  for (let y = 12; y < 32; y++) {
    for (let x = 52; x < 93; x++) {
      const color = base.get(x, y);
      if (!color || !screenColors.has(color)) continue;
      if (y % 2 === 1) c.px(x, y, "rgba(0,0,0,0.22)");
      else if (x - 52 + (y - 12) < 9 && x - 52 + (y - 12) > 4) c.px(x, y, "rgba(255,255,255,0.08)");
    }
  }

  const steam = "rgba(255,255,255,0.45)";
  const sx = 12;
  const offsets = [0, 1, 0, -1];
  for (let i = 0; i < 3; i++) {
    const y = 33 - i * 2 - (frame % 2);
    c.px(sx + offsets[(frame + i) % 4], y, steam);
    c.px(sx + 3 + offsets[(frame + i + 2) % 4], y - 1, steam);
  }
}

function buildWorkstation(frame: number, alert: boolean): IPixelFrame {
  const ambient = new PixelCanvas(WORKSTATION_W, WORKSTATION_H);
  const base = new PixelCanvas(WORKSTATION_W, WORKSTATION_H);
  const overlay = new PixelCanvas(WORKSTATION_W, WORKSTATION_H);

  drawAmbient(ambient, frame, alert);

  drawDesk(base);
  drawCardboardBox(base, 14, 73, 15, 12);
  drawMonitor(base, frame, alert);
  base.blit(98, 30, SPEAKER, SPEAKER_LEGEND);
  base.blit(9, 35, MUG, MUG_LEGEND);
  base.blit(20, 41, PAPERS, PAPERS_LEGEND);
  drawLamp(base, !alert || frame % 2 === 0);
  drawKeyboard(base, frame);
  base.rect(69, 44, 14, 4, PX.metal0);
  base.hline(69, 44, 14, withAlpha(RGB_CYCLE[frame % RGB_CYCLE.length], 0.55));
  base.hline(69, 47, 14, K);
  const mouseShift = [0, 0, 1, 1][frame % ANIM_FRAMES];
  base.blit(73 + mouseShift, 42, MOUSE, MOUSE_LEGEND);
  base.px(77 + mouseShift, 43, frame % 2 === 0 ? PX.green2 : PX.white0);
  drawTower(base, frame, alert);
  drawCharacter(base, frame);
  drawChair(base);

  drawOverlay(overlay, base, frame);

  return toFrame(ambient, base, overlay);
}

const workstationCache = memo((key) => {
  const [frame, alert] = key.split(":");
  return buildWorkstation(Number(frame), alert === "1");
});

export function getWorkstationFrame(frame: number, alert: boolean): IPixelFrame {
  return workstationCache(`${frame % ANIM_FRAMES}:${alert ? 1 : 0}`);
}

const PLANT = [
  "......KK..KK....",
  ".....KdcK.KcK...",
  "..KK.KccKKcdK...",
  ".KcdKKbcKcbbK.KK",
  ".KbcdKbcbcbKKKcK",
  "..KbbcKbbbKKcdbK",
  "KK.KbbbKbKbccbK.",
  "KcKKKbbbbbbbbK..",
  "KdccbKabbbaKK...",
  ".KbbbbaaKaKbbK..",
  "..KKaaaKaKbbcbK.",
  "....KKKKaKKaabK.",
  "...KKKKKKKKKKK..",
  "...KhhhhhhhhhK..",
  "...KmmmmmmmmmK..",
  "....KmlmmmmmK...",
  "....KmlmmmmmK...",
  "....KmlmmmmsK...",
  ".....KmmmmmK....",
  ".....KKKKKKK....",
];
const PLANT_LEGEND: TLegend = {
  K,
  a: PX.leaf0,
  b: PX.leaf1,
  c: PX.leaf2,
  d: PX.leaf3,
  h: PX.clay2,
  m: PX.clay1,
  l: PX.clay2,
  s: PX.clay0,
};

export const PLANT_FRAME: IPixelFrame = (() => {
  const shadow = new PixelCanvas(16, 21);
  shadow.rect(4, 20, 9, 1, PX.shadow);
  const base = new PixelCanvas(16, 21);
  base.blit(0, 0, PLANT, PLANT_LEGEND);
  return toFrame(shadow, base);
})();

const floorLampCache = memo((key) => {
  const on = key === "1";
  const w = 22;
  const h = 58;
  const light = new PixelCanvas(w, h);
  if (on) {
    const warm = "rgba(255,216,77,0.1)";
    for (let y = 9; y < h - 6; y++) {
      const spread = Math.floor((y - 9) / 6);
      const fade = y > h - 22;
      if (fade) light.dither(6 - spread, y, 10 + spread * 2, 1, warm);
      else light.rect(6 - spread, y, 10 + spread * 2, 1, warm);
      light.dither(4 - spread, y, 2, 1, warm);
      light.dither(16 + spread, y, 2, 1, warm);
    }
  }
  const base = new PixelCanvas(w, h);
  for (let y = 0; y < 9; y++) {
    const inset = 3 - Math.floor(y / 3);
    base.hline(5 + inset - 1, y, 12 - inset * 2 + 2, K);
    if (y > 0 && y < 8) {
      base.hline(5 + inset, y, 12 - inset * 2, PX.gold1);
      base.px(5 + inset, y, PX.gold2);
      base.px(16 - inset, y, PX.gold0);
    }
  }
  base.hline(3, 8, 16, K);
  if (on) base.hline(5, 9, 12, PX.gold2);
  base.rect(10, 9, 3, h - 13, K);
  base.vline(11, 10, h - 14, PX.metal4);
  base.rect(6, h - 4, 11, 3, K);
  base.hline(7, h - 3, 9, PX.metal3);
  base.rect(5, h - 1, 13, 1, PX.shadow);
  return toFrame(light, base);
});

export function getFloorLampFrame(on: boolean): IPixelFrame {
  return floorLampCache(on ? "1" : "0");
}

const FONT: Record<string, string[]> = {
  O: ["###", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  K: ["#.#", "##.", "#..", "##.", "#.#"],
};

function drawText(c: PixelCanvas, x: number, y: number, text: string, color: string, shadow?: string) {
  let cx = x;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) {
      cx += 4;
      continue;
    }
    glyph.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== "#") continue;
        if (shadow) c.px(cx + i + 1, y + j + 1, shadow);
        c.px(cx + i, y + j, color);
      }
    });
    cx += 4;
  }
}

export const POSTER_OVK_FRAME: IPixelFrame = (() => {
  const w = 24;
  const h = 32;
  const c = new PixelCanvas(w, h);
  c.rect(0, 0, w, h, K);
  c.rect(1, 1, w - 2, h - 2, PX.hoodie1);
  c.rect(2, 2, w - 4, h - 4, PX.hoodie2);
  c.dither(2, 2, w - 4, 8, PX.hoodie1);
  c.hline(2, 2, w - 4, PX.hoodie3);
  const cx = 11.5;
  const cy = 19.5;
  for (let y = 13; y < 27; y++) {
    for (let x = 5; x < 19; x++) {
      const r = Math.hypot(x - cx, y - cy);
      if (r > 6.6) continue;
      if (r > 5.6) c.px(x, y, K);
      else if (r > 4.6) c.px(x, y, x + y < 31 ? PX.gold2 : PX.gold0);
      else c.px(x, y, x - cx < -1.5 && y - cy < -1.5 ? PX.gold2 : PX.gold1);
    }
  }
  const vStroke = [8, 9, 9, 10, 11];
  vStroke.forEach((x, i) => {
    c.rect(x, 16 + i, 2, 1, PX.gold0);
    c.rect(22 - x, 16 + i, 2, 1, PX.gold0);
  });
  drawText(c, 6, 5, "OVK", PX.white2, PX.hoodie0);
  c.rect(0, 0, 3, 2, PX.paper0);
  c.rect(w - 3, 0, 3, 2, PX.paper0);
  return toFrame(c);
})();

export const POSTER_SMALL_FRAME: IPixelFrame = (() => {
  const w = 14;
  const h = 18;
  const c = new PixelCanvas(w, h);
  c.rect(0, 0, w, h, K);
  c.rect(1, 1, w - 2, h - 2, PX.wood3);
  c.rect(2, 2, w - 4, h - 4, PX.metal1);
  c.dither(2, 2, w - 4, 6, PX.metal2);
  const peaks = [11, 9, 10, 7, 8, 5, 6, 4, 6, 3];
  peaks.forEach((top, i) => {
    for (let y = top + 2; y < h - 2; y++) {
      c.px(2 + i, y, y === top + 2 ? PX.green2 : (i + y) % 2 === 0 ? PX.green1 : PX.screen2);
    }
  });
  c.px(10, 3, PX.amber);
  return toFrame(c);
})();

const clockCache = memo((key) => {
  const frame = Number(key);
  const s = 13;
  const c = new PixelCanvas(s, s);
  const mid = 6;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const r = Math.hypot(x - mid, y - mid);
      if (r > 6.5) continue;
      if (r > 5.5) c.px(x, y, K);
      else if (r > 4.6) c.px(x, y, x + y < 11 ? PX.metal4 : PX.metal2);
      else c.px(x, y, PX.white1);
    }
  }
  c.px(mid, 2, PX.metal2);
  c.px(mid, 10, PX.metal2);
  c.px(2, mid, PX.metal2);
  c.px(10, mid, PX.metal2);
  c.px(mid - 1, mid - 1, K);
  c.px(mid - 2, mid - 1, K);
  const minute = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ][frame % ANIM_FRAMES];
  for (let i = 1; i <= 3; i++) c.px(mid + minute[0] * i, mid + minute[1] * i, PX.red);
  c.px(mid, mid, K);
  return toFrame(c);
});

export function getClockFrame(frame: number): IPixelFrame {
  return clockCache(String(frame % ANIM_FRAMES));
}

export const FLOOR_TILE_W = 32;
export const FLOOR_TILE_H = 12;

function toTileUri(c: PixelCanvas): string {
  const { paths } = c.toLayer();
  const body = paths.map((p) => `<path fill='${p.color}' d='${p.d}'/>`).join("");
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${c.w} ${c.h}' ` +
    `shape-rendering='crispEdges'>${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const FLOOR_TILE_URI: string = (() => {
  const c = new PixelCanvas(FLOOR_TILE_W, FLOOR_TILE_H);
  const rowH = 6;
  for (let row = 0; row < 2; row++) {
    const y0 = row * rowH;
    c.rect(0, y0, FLOOR_TILE_W, rowH, PX.floor2);
    c.hline(0, y0, FLOOR_TILE_W, PX.floor3);
    c.hline(0, y0 + rowH - 1, FLOOR_TILE_W, PX.floor0);
    for (let y = y0 + 1; y < y0 + rowH - 1; y++) {
      let x = 0;
      while (x < FLOOR_TILE_W) {
        const n = noise(x, y, 7 + row);
        if (n > 0.82) {
          const len = 2 + Math.floor(noise(y, x, 3) * 5);
          c.hline(x, y, len, PX.floor1);
          x += len + 1;
        } else {
          if (n < 0.05) c.px(x, y, PX.floor4);
          else if (n < 0.12) c.px(x, y, PX.floor3);
          x++;
        }
      }
    }
    const seam = row === 0 ? 20 : 6;
    c.vline(seam, y0, rowH - 1, PX.floor0);
    c.vline(seam + 1, y0 + 1, rowH - 2, PX.floor3);
    c.px(seam - 2, y0 + 1, PX.floor0).px(seam - 2, y0 + rowH - 2, PX.floor0);
    c.px(seam + 3, y0 + 1, PX.floor0).px(seam + 3, y0 + rowH - 2, PX.floor0);
    const knotX = row === 0 ? 9 : 25;
    c.px(knotX, y0 + 2, PX.floor0).px(knotX + 1, y0 + 2, PX.floor1).px(knotX, y0 + 3, PX.floor1);
  }
  return toTileUri(c);
})();

export const WALL_TILE_W = 32;
export const WALL_TILE_H = 24;

const WALL = ["#2b3540", "#36424f", "#3f4c5a", "#4a5a6a", "#566879", "#63778a"] as const;

export const WALL_TILE_URI: string = (() => {
  const c = new PixelCanvas(WALL_TILE_W, WALL_TILE_H);
  const rowH = 12;
  for (let row = 0; row < 2; row++) {
    const y0 = row * rowH;
    c.rect(0, y0, WALL_TILE_W, rowH, WALL[3]);
    for (let y = y0 + 1; y < y0 + rowH - 1; y++) {
      for (let x = 0; x < WALL_TILE_W; x++) {
        const n = noise(x, y, 11);
        if (n > 0.93) c.px(x, y, WALL[2]);
        else if (n < 0.04) c.px(x, y, WALL[4]);
      }
    }
    c.hline(0, y0, WALL_TILE_W, WALL[4]);
    c.hline(0, y0 + rowH - 1, WALL_TILE_W, WALL[1]);
    c.hline(0, y0 + rowH - 2, WALL_TILE_W, WALL[2]);
    const seam = row === 0 ? 0 : 16;
    c.vline(seam, y0, rowH, WALL[1]);
    c.vline(seam + 1, y0 + 1, rowH - 2, WALL[5]);
    c.vline((seam + WALL_TILE_W - 1) % WALL_TILE_W, y0 + 1, rowH - 2, WALL[2]);
    for (const [rx, ry] of [[seam + 3, y0 + 2], [seam + 3, y0 + rowH - 4], [seam + 28, y0 + 2], [seam + 28, y0 + rowH - 4]]) {
      const x = rx % WALL_TILE_W;
      c.px(x, ry, WALL[5]);
      c.px(x, ry + 1, WALL[0]);
    }
  }
  return toTileUri(c);
})();

export const WALL_SHELF_W = 46;
export const WALL_SHELF_H = 28;

const TROPHY = [
  "KKKKKKK",
  "KyyGyoK",
  "KyyGyoK",
  ".KyyoK.",
  "..KoK..",
  "..KoK..",
  ".KKKKK.",
  ".KbbbK.",
  ".KKKKK.",
];

const CACTUS = [
  "..KK.",
  ".KgdK",
  "KKgdK",
  "KgKgK",
  ".KggK",
  ".KgaK",
  "KKKKK",
  "KhhhK",
  ".KmK.",
];

function drawBoard(c: PixelCanvas, y: number) {
  c.rect(0, y, WALL_SHELF_W, 3, K);
  c.hline(1, y, WALL_SHELF_W - 2, PX.wood4);
  c.hline(1, y + 1, WALL_SHELF_W - 2, PX.wood2);
  for (let x = 3; x < WALL_SHELF_W - 3; x += 7) c.px(x, y + 1, PX.wood1);
  for (const bx of [4, WALL_SHELF_W - 6]) {
    c.rect(bx, y + 3, 2, 1, K);
    c.px(bx, y + 4, K).px(bx + 1, y + 4, PX.metal3);
    c.px(bx, y + 3, PX.metal4);
  }
}

export const WALL_SHELF_FRAME: IPixelFrame = (() => {
  const shadow = new PixelCanvas(WALL_SHELF_W, WALL_SHELF_H);
  shadow.rect(1, 13, WALL_SHELF_W - 2, 1, PX.shadowSoft);
  shadow.rect(1, 26, WALL_SHELF_W - 2, 1, PX.shadowSoft);
  const c = new PixelCanvas(WALL_SHELF_W, WALL_SHELF_H);

  c.rect(1, 0, 11, 10, K);
  const binders = [PX.accent1, "#2f6fb0", PX.green1];
  binders.forEach((color, i) => {
    const x = 2 + i * 3;
    const top = i === 1 ? 2 : 1;
    c.rect(x, top, 2, 10 - top, color);
    c.px(x, top + 2, PX.paper1).px(x + 1, top + 2, PX.paper0);
    c.px(x, 8, PX.white0);
  });
  c.px(1, 0, null).px(11, 0, null);

  c.blit(14, 1, TROPHY, { K, y: PX.gold2, G: PX.white2, o: PX.gold1, b: PX.wood1 });

  c.rect(23, 1, 9, 9, K);
  c.rect(24, 2, 7, 7, PX.metal2);
  drawRoundFan(
    c,
    24,
    2,
    7,
    { rim: PX.metal4, rimHi: PX.metal5, bed: PX.metal0, blade: PX.metal5, bladeLo: PX.metal3, bladeHi: PX.white1, hub: PX.metal2, core: PX.cyan, guard: null },
    0,
    1,
    3,
  );
  c.px(24, 2, PX.metal5).px(30, 2, PX.metal5).px(24, 8, PX.metal5).px(30, 8, PX.metal5);

  c.blit(34, 1, CACTUS, { K, g: PX.leaf2, d: PX.leaf3, a: PX.leaf1, h: PX.clay2, m: PX.clay1 });

  for (let i = 0; i < 4; i++) {
    const y = 8 - i * 2;
    c.rect(40, y, 5, 2, K);
    c.hline(41, y, 3, i % 2 === 0 ? PX.gold2 : PX.gold1);
    c.px(41, y + 1, PX.gold0).px(42, y + 1, PX.gold1).px(43, y + 1, PX.gold0);
  }

  drawBoard(c, 10);

  c.rect(2, 15, 12, 8, K);
  c.rect(3, 16, 10, 6, PX.card1);
  c.hline(3, 16, 10, PX.card2);
  c.vline(12, 17, 5, PX.card0);
  c.vline(7, 16, 6, PX.paper0);
  c.hline(4, 19, 2, PX.card0);
  c.px(10, 18, PX.accent1).px(11, 18, PX.accent1);

  c.rect(16, 17, 16, 6, K);
  c.rect(17, 18, 14, 4, PX.metal2);
  c.hline(17, 18, 14, PX.metal3);
  c.hline(18, 22, 5, PX.gold1);
  const gpuFan: IFanStyle = { rim: PX.metal4, rimHi: PX.metal5, bed: PX.metal0, blade: PX.metal4, bladeLo: PX.metal3, bladeHi: PX.metal5, hub: PX.metal1, core: PX.green2, guard: null };
  drawRoundFan(c, 18, 18, 4, gpuFan, 0, 1, 3);
  drawRoundFan(c, 24, 18, 4, gpuFan, 1, 1, 3);
  c.px(29, 19, PX.green2).px(29, 20, PX.green1);

  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 8; i++) {
      const d = Math.hypot(i + 0.5 - 4, j + 0.5 - 3.5);
      if (d > 3.6 || d < 1.4) continue;
      c.px(34 + i, 16 + j, d > 2.7 ? K : (i + j) % 2 === 0 ? PX.accent1 : PX.accent0);
    }
  }
  c.px(41, 21, PX.accent1).px(42, 22, PX.accent1).px(43, 22, K);

  drawBoard(c, 23);
  return toFrame(shadow, c);
})();

export const WALL_AC_W = 30;
export const WALL_AC_H = 22;

const wallAcCache = memo((key) => {
  const frame = Number(key);
  const air = new PixelCanvas(WALL_AC_W, WALL_AC_H);
  if (frame >= 0) {
    const tint = "rgba(184,255,240,0.16)";
    for (let i = 0; i < 4; i++) {
      const y = 15 + ((i + frame) % 4) * 2;
      const x0 = 4 + i * 6;
      air.hline(x0, y, 3, tint);
      air.px(x0 + 1, y + 1, tint);
    }
  }
  const c = new PixelCanvas(WALL_AC_W, WALL_AC_H);
  c.rect(0, 0, WALL_AC_W, 14, K);
  c.rect(1, 1, WALL_AC_W - 2, 12, PX.white1);
  c.hline(1, 1, WALL_AC_W - 2, PX.white2);
  c.hline(1, 12, WALL_AC_W - 2, PX.white0);
  c.vline(WALL_AC_W - 2, 2, 10, PX.white0);
  for (let x = 3; x < WALL_AC_W - 8; x += 2) c.vline(x, 3, 4, PX.white0);
  c.rect(WALL_AC_W - 7, 3, 4, 3, PX.metal1);
  c.px(WALL_AC_W - 6, 4, frame >= 0 && frame % 2 === 0 ? PX.green3 : PX.green2);
  c.px(WALL_AC_W - 5, 4, PX.cyan);
  c.rect(2, 9, WALL_AC_W - 4, 3, PX.metal2);
  c.hline(2, 9, WALL_AC_W - 4, PX.metal1);
  const tilt = frame >= 0 ? frame % 2 : 0;
  for (let x = 3; x < WALL_AC_W - 3; x += 3) c.px(x + tilt, 10, PX.metal4).px(x + tilt, 11, PX.metal3);
  c.vline(WALL_AC_W - 4, 14, 3, K);
  c.vline(WALL_AC_W - 3, 14, 3, PX.metal3);
  return toFrame(air, c);
});

export function getWallAcFrame(frame: number | null): IPixelFrame {
  return wallAcCache(String(frame === null ? -1 : frame % ANIM_FRAMES));
}
