"use client";

import { useEffect, useRef } from "react";
import type { SfxName } from "@/lib/audio/sfx";

/**
 * Coin Catcher: игрок двигает тележку и ловит падающие монеты OVK (+1)
 * и кристаллы (+3). Вирусы отнимают 3 очка и оглушают тележку на секунду.
 * Игра длится фиксированное время — так сервер может проверить длительность.
 *
 * Логическое разрешение 160×240, масштабируется CSS без сглаживания.
 */

const W = 160;
const H = 240;
const CART_W = 26;
const CART_H = 10;
const CART_Y = H - 18;
const CART_SPEED = 130;
const STUN_SECONDS = 1;

type ItemKind = "coin" | "gem" | "virus";

interface Item {
  kind: ItemKind;
  x: number;
  y: number;
  vy: number;
}

interface Pop {
  x: number;
  y: number;
  t: number;
  text: string;
  color: string;
}

interface CatcherGameProps {
  durationSeconds: number;
  onScore: (score: number) => void;
  onTime: (secondsLeft: number) => void;
  onGameOver: (score: number) => void;
  sfx: (name: SfxName) => void;
}

export function CatcherGame({ durationSeconds, onScore, onTime, onGameOver, sfx }: CatcherGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cbRef = useRef({ onScore, onTime, onGameOver, sfx });
  useEffect(() => {
    cbRef.current = { onScore, onTime, onGameOver, sfx };
  }, [onScore, onTime, onGameOver, sfx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;

    let cartX = (W - CART_W) / 2;
    let pointerX: number | null = null;
    const keys = { left: false, right: false };
    const items: Item[] = [];
    const pops: Pop[] = [];
    let score = 0;
    let elapsed = 0;
    let spawnTimer = 0;
    let stun = 0;
    let over = false;
    let lastWholeSecond = -1;
    let raf = 0;
    let last = performance.now();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") { keys.left = true; pointerX = null; e.preventDefault(); }
      if (e.code === "ArrowRight" || e.code === "KeyD") { keys.right = true; pointerX = null; e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    };
    const toLogicalX = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      return ((clientX - rect.left) / rect.width) * W;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.type === "pointermove" && e.pointerType !== "mouse" && e.buttons === 0) return;
      pointerX = toLogicalX(e.clientX);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointer);
    canvas.addEventListener("pointermove", onPointer);

    const spawn = () => {
      const r = Math.random();
      // Чем дальше, тем больше вирусов и выше скорость
      const virusChance = 0.15 + Math.min(elapsed / durationSeconds, 1) * 0.15;
      const kind: ItemKind = r < virusChance ? "virus" : r < virusChance + 0.1 ? "gem" : "coin";
      items.push({
        kind,
        x: 6 + Math.random() * (W - 12),
        y: -8,
        vy: 55 + Math.random() * 30 + elapsed * 1.6,
      });
    };

    const drawCoin = (x: number, y: number) => {
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(x - 4, y - 5, 8, 10);
      ctx.fillRect(x - 5, y - 4, 10, 8);
      ctx.fillStyle = "#ffc93c";
      ctx.fillRect(x - 3, y - 4, 6, 8);
      ctx.fillRect(x - 4, y - 3, 8, 6);
      ctx.fillStyle = "#c98a12";
      ctx.fillRect(x - 1, y - 2, 2, 4);
      ctx.fillStyle = "#fff3c4";
      ctx.fillRect(x - 3, y - 3, 1, 2);
    };

    const drawGem = (x: number, y: number) => {
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(x - 5, y - 3, 10, 6);
      ctx.fillRect(x - 3, y - 5, 6, 10);
      ctx.fillStyle = "#34d1ff";
      ctx.fillRect(x - 4, y - 2, 8, 4);
      ctx.fillRect(x - 2, y - 4, 4, 8);
      ctx.fillStyle = "#c8f3ff";
      ctx.fillRect(x - 2, y - 3, 2, 2);
    };

    const drawVirus = (x: number, y: number, t: number) => {
      const wiggle = Math.floor(t * 8) % 2;
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(x - 5, y - 4, 10, 8);
      ctx.fillStyle = "#ff4d5e";
      ctx.fillRect(x - 4, y - 3, 8, 6);
      // ножки
      ctx.fillStyle = "#b8232f";
      ctx.fillRect(x - 6, y - 2 + wiggle, 2, 1);
      ctx.fillRect(x + 4, y - 2 + wiggle, 2, 1);
      ctx.fillRect(x - 6, y + 1 - wiggle, 2, 1);
      ctx.fillRect(x + 4, y + 1 - wiggle, 2, 1);
      // глаза
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - 3, y - 2, 2, 2);
      ctx.fillRect(x + 1, y - 2, 2, 2);
    };

    const drawCart = (x: number, t: number) => {
      const cx = Math.round(x);
      const blink = stun > 0 && Math.floor(t * 12) % 2 === 0;
      if (blink) return;
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(cx - 1, CART_Y - 1, CART_W + 2, CART_H + 2);
      ctx.fillStyle = stun > 0 ? "#8a90b8" : "#3ee07a";
      ctx.fillRect(cx, CART_Y, CART_W, CART_H);
      ctx.fillStyle = stun > 0 ? "#5a5f80" : "#1f9e50";
      ctx.fillRect(cx, CART_Y + CART_H - 3, CART_W, 3);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(cx, CART_Y, CART_W, 2);
      // колёса
      ctx.fillStyle = "#0d0e17";
      ctx.fillRect(cx + 3, CART_Y + CART_H, 5, 4);
      ctx.fillRect(cx + CART_W - 8, CART_Y + CART_H, 5, 4);
    };

    const render = () => {
      ctx.fillStyle = "#161827";
      ctx.fillRect(0, 0, W, H);
      // "Дождь данных" на фоне
      ctx.fillStyle = "#1d2033";
      for (let i = 0; i < 10; i++) {
        const col = (i * 17 + 5) % W;
        const yy = (elapsed * (20 + i * 3) * 4 + i * 37) % (H + 20) - 20;
        ctx.fillRect(col, Math.round(yy), 1, 12);
      }
      // пол
      ctx.fillStyle = "#252842";
      ctx.fillRect(0, H - 4, W, 4);

      for (const it of items) {
        const x = Math.round(it.x);
        const y = Math.round(it.y);
        if (it.kind === "coin") drawCoin(x, y);
        else if (it.kind === "gem") drawGem(x, y);
        else drawVirus(x, y, elapsed);
      }

      drawCart(cartX, elapsed);

      ctx.font = "8px monospace";
      ctx.textAlign = "center";
      for (const p of pops) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, 1 - p.t / 0.7);
        ctx.fillText(p.text, Math.round(p.x), Math.round(p.y - p.t * 20));
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (over) return;

      elapsed += dt;
      const left = Math.max(0, durationSeconds - elapsed);
      const whole = Math.ceil(left);
      if (whole !== lastWholeSecond) {
        lastWholeSecond = whole;
        cbRef.current.onTime(whole);
      }

      // Движение тележки
      stun = Math.max(0, stun - dt);
      if (stun <= 0) {
        if (pointerX !== null) {
          const target = pointerX - CART_W / 2;
          const diff = target - cartX;
          const step = CART_SPEED * 1.6 * dt;
          cartX += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
        } else {
          if (keys.left) cartX -= CART_SPEED * dt;
          if (keys.right) cartX += CART_SPEED * dt;
        }
      }
      cartX = Math.max(0, Math.min(W - CART_W, cartX));

      // Спавн: от 0.55 c до 0.3 c между предметами
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawn();
        spawnTimer = Math.max(0.3, 0.55 - elapsed * 0.006);
      }

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;

        const caught =
          it.y + 4 >= CART_Y &&
          it.y - 4 <= CART_Y + CART_H &&
          it.x >= cartX - 3 &&
          it.x <= cartX + CART_W + 3;

        if (caught) {
          items.splice(i, 1);
          if (it.kind === "virus") {
            score = Math.max(0, score - 3);
            stun = STUN_SECONDS;
            pops.push({ x: it.x, y: CART_Y - 4, t: 0, text: "-3", color: "#ff4d5e" });
            cbRef.current.sfx("hit");
          } else {
            const pts = it.kind === "gem" ? 3 : 1;
            score += pts;
            pops.push({ x: it.x, y: CART_Y - 4, t: 0, text: `+${pts}`, color: it.kind === "gem" ? "#34d1ff" : "#ffc93c" });
            cbRef.current.sfx(it.kind === "gem" ? "perfect" : "coin");
          }
          cbRef.current.onScore(score);
        } else if (it.y > H + 10) {
          items.splice(i, 1);
        }
      }

      for (let i = pops.length - 1; i >= 0; i--) {
        pops[i].t += dt;
        if (pops[i].t > 0.7) pops.splice(i, 1);
      }

      render();

      if (elapsed >= durationSeconds) {
        over = true;
        cbRef.current.sfx("gameover");
        cbRef.current.onGameOver(score);
        return;
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointer);
      canvas.removeEventListener("pointermove", onPointer);
    };
  }, [durationSeconds]);

  return (
    <div className="arcade-canvas-wrap">
      <canvas ref={canvasRef} width={W} height={H} className="arcade-canvas arcade-canvas-touch" />
    </div>
  );
}
