"use client";

import { useEffect, useRef, useState } from "react";
import type { SfxName } from "@/lib/audio/sfx";

/**
 * Hash Stacker: блок ездит влево-вправо, игрок роняет его на башню.
 * Свисающая часть отрезается, промах — конец игры. Идеальное попадание
 * (смещение ≤ 2px) сохраняет ширину блока.
 *
 * Логическое разрешение 160×240, масштабируется CSS без сглаживания.
 */

const W = 160;
const H = 240;
const BLOCK_H = 10;
const BASE_W = 64;
const PERFECT_TOLERANCE = 2;
/** Минимальная пауза между бросками, сек */
const DROP_COOLDOWN = 0.25;

const PALETTE = [
  ["#3ee07a", "#1f9e50"],
  ["#34d1ff", "#1a8fc2"],
  ["#a970ff", "#6c3cc4"],
  ["#ffc93c", "#c98a12"],
  ["#ff4d5e", "#b8232f"],
];

interface Block {
  x: number;
  w: number;
  level: number;
}

interface Chip {
  x: number;
  y: number;
  w: number;
  vy: number;
  color: string;
}

interface StackerGameProps {
  onScore: (score: number) => void;
  onGameOver: (score: number) => void;
  sfx: (name: SfxName) => void;
}

export function StackerGame({ onScore, onGameOver, sfx }: StackerGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // Колбэки в ref, чтобы игровой цикл не перезапускался при ререндере родителя
  const cbRef = useRef({ onScore, onGameOver, sfx });
  useEffect(() => {
    cbRef.current = { onScore, onGameOver, sfx };
  }, [onScore, onGameOver, sfx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;

    const tower: Block[] = [{ x: (W - BASE_W) / 2, w: BASE_W, level: 0 }];
    const chips: Chip[] = [];
    let current: Block & { dir: number } = { x: 0, w: BASE_W, level: 1, dir: 1 };
    let score = 0;
    let cooldown = 0;
    let over = false;
    let cameraY = 0;
    let raf = 0;
    let last = performance.now();
    let flashTimer: ReturnType<typeof setTimeout> | null = null;

    const speed = () => Math.min(55 + score * 4, 190);
    const blockY = (level: number) => H - BLOCK_H * (level + 1);

    const showFlash = (text: string) => {
      setFlash(text);
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => setFlash(null), 500);
    };

    const spawnNext = () => {
      const top = tower[tower.length - 1];
      const fromLeft = tower.length % 2 === 0;
      current = {
        x: fromLeft ? -top.w : W,
        w: top.w,
        level: top.level + 1,
        dir: fromLeft ? 1 : -1,
      };
      cooldown = DROP_COOLDOWN;
    };

    const drop = () => {
      if (over || cooldown > 0) return;
      const top = tower[tower.length - 1];
      let left = Math.max(current.x, top.x);
      let right = Math.min(current.x + current.w, top.x + top.w);
      const overlap = right - left;
      const color = PALETTE[current.level % PALETTE.length][0];

      if (overlap <= 0) {
        // Промах: блок падает целиком
        chips.push({ x: current.x, y: blockY(current.level), w: current.w, vy: 0, color });
        over = true;
        cbRef.current.sfx("gameover");
        cbRef.current.onGameOver(score);
        return;
      }

      if (Math.abs(current.x - top.x) <= PERFECT_TOLERANCE) {
        left = top.x;
        right = top.x + top.w;
        cbRef.current.sfx("perfect");
        showFlash("PERFECT!");
      } else {
        // Отрезанный кусок улетает вниз
        const cutX = current.x < top.x ? current.x : right;
        const cutW = current.w - overlap;
        chips.push({ x: cutX, y: blockY(current.level), w: cutW, vy: 0, color });
        cbRef.current.sfx("drop");
      }

      tower.push({ x: left, w: right - left, level: current.level });
      score += 1;
      cbRef.current.onScore(score);
      spawnNext();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter" || e.code === "ArrowDown") {
        e.preventDefault();
        drop();
      }
    };
    const onPointer = (e: PointerEvent) => {
      e.preventDefault();
      drop();
    };

    window.addEventListener("keydown", onKey);
    canvas.addEventListener("pointerdown", onPointer);

    const drawBlock = (b: Block, y: number) => {
      const [c, dk] = PALETTE[b.level % PALETTE.length];
      const x = Math.round(b.x);
      const w = Math.round(b.w);
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(x - 1, y - 1, w + 2, BLOCK_H + 2);
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, BLOCK_H);
      ctx.fillStyle = dk;
      ctx.fillRect(x, y + BLOCK_H - 3, w, 3);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x, y, w, 2);
      // "Хеш-биты" на блоке
      ctx.fillStyle = "rgba(13,14,23,0.35)";
      for (let i = 3; i < w - 3; i += 6) {
        if (((b.level * 7 + i) >> 1) % 3 === 0) ctx.fillRect(x + i, y + 4, 2, 2);
      }
    };

    const render = () => {
      // Фон: тёмная серверная с сеткой
      ctx.fillStyle = "#161827";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#1d2033";
      for (let gx = 0; gx < W; gx += 16) ctx.fillRect(gx, 0, 1, H);
      for (let gy = Math.round(cameraY) % 16; gy < H; gy += 16) ctx.fillRect(0, gy, W, 1);

      for (const b of tower) {
        const y = Math.round(blockY(b.level) + cameraY);
        if (y > H || y < -BLOCK_H) continue;
        drawBlock(b, y);
      }

      if (!over) {
        drawBlock(current, Math.round(blockY(current.level) + cameraY));
      }

      for (const c of chips) {
        ctx.fillStyle = c.color;
        ctx.fillRect(Math.round(c.x), Math.round(c.y + cameraY), Math.round(c.w), BLOCK_H);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (!over) {
        cooldown = Math.max(0, cooldown - dt);
        current.x += current.dir * speed() * dt;
        if (current.x + current.w > W + 20) current.dir = -1;
        if (current.x < -20) current.dir = 1;
      }

      // Камера поднимается вслед за башней
      const targetCam = Math.max(0, (tower.length - 14) * BLOCK_H);
      cameraY += (targetCam - cameraY) * Math.min(dt * 5, 1);

      for (const c of chips) {
        c.vy += 400 * dt;
        c.y += c.vy * dt;
      }
      for (let i = chips.length - 1; i >= 0; i--) {
        if (chips[i].y + cameraY > H + 20) chips.splice(i, 1);
      }

      render();
      if (!over || chips.length > 0) {
        raf = requestAnimationFrame(loop);
      }
    };

    spawnNext();
    cooldown = 0;
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      if (flashTimer) clearTimeout(flashTimer);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <div className="arcade-canvas-wrap">
      <canvas ref={canvasRef} width={W} height={H} className="arcade-canvas" />
      {flash && <div className="arcade-flash">{flash}</div>}
    </div>
  );
}
