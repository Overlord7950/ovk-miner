/**
 * Audio Manager: синтезированные 8-bit звуки через Web Audio API.
 * Никаких аудиофайлов — каждый эффект собирается из осцилляторов и шума.
 * AudioContext создаётся лениво при первом звуке (после жеста пользователя),
 * чтобы не нарушать autoplay-политику браузеров.
 */

export type SfxName =
  | "click"
  | "buy"
  | "coin"
  | "error"
  | "merge"
  | "boost"
  | "block"
  | "drop"
  | "perfect"
  | "hit"
  | "gameover"
  | "equip";

type Wave = OscillatorType;

interface ToneStep {
  freq: number;
  /** Конечная частота (для свипа) */
  to?: number;
  dur: number;
  wave?: Wave;
  vol?: number;
  /** Задержка от начала эффекта, сек */
  at?: number;
}

const SFX: Record<SfxName, ToneStep[]> = {
  click: [{ freq: 880, dur: 0.04, wave: "square", vol: 0.25 }],
  equip: [
    { freq: 660, dur: 0.05, wave: "square", vol: 0.25 },
    { freq: 990, dur: 0.07, wave: "square", vol: 0.25, at: 0.05 },
  ],
  buy: [
    { freq: 523, dur: 0.07, wave: "square", vol: 0.3 },
    { freq: 659, dur: 0.07, wave: "square", vol: 0.3, at: 0.07 },
    { freq: 784, dur: 0.07, wave: "square", vol: 0.3, at: 0.14 },
    { freq: 1047, dur: 0.14, wave: "square", vol: 0.3, at: 0.21 },
  ],
  coin: [
    { freq: 988, dur: 0.05, wave: "square", vol: 0.2 },
    { freq: 1319, dur: 0.12, wave: "square", vol: 0.2, at: 0.05 },
  ],
  error: [
    { freq: 196, dur: 0.12, wave: "sawtooth", vol: 0.25 },
    { freq: 147, dur: 0.18, wave: "sawtooth", vol: 0.25, at: 0.12 },
  ],
  merge: [
    { freq: 330, to: 990, dur: 0.25, wave: "square", vol: 0.25 },
    { freq: 1319, dur: 0.08, wave: "square", vol: 0.25, at: 0.26 },
    { freq: 1568, dur: 0.16, wave: "square", vol: 0.25, at: 0.34 },
  ],
  boost: [
    { freq: 392, dur: 0.08, wave: "triangle", vol: 0.35 },
    { freq: 523, dur: 0.08, wave: "triangle", vol: 0.35, at: 0.08 },
    { freq: 659, dur: 0.08, wave: "triangle", vol: 0.35, at: 0.16 },
    { freq: 784, dur: 0.08, wave: "triangle", vol: 0.35, at: 0.24 },
    { freq: 1047, dur: 0.3, wave: "square", vol: 0.25, at: 0.32 },
  ],
  block: [
    { freq: 1568, dur: 0.04, wave: "square", vol: 0.15 },
    { freq: 2093, dur: 0.08, wave: "square", vol: 0.15, at: 0.05 },
  ],
  drop: [{ freq: 220, to: 110, dur: 0.08, wave: "square", vol: 0.3 }],
  perfect: [
    { freq: 784, dur: 0.05, wave: "square", vol: 0.25 },
    { freq: 1175, dur: 0.1, wave: "square", vol: 0.25, at: 0.05 },
  ],
  hit: [{ freq: 300, to: 60, dur: 0.2, wave: "sawtooth", vol: 0.3 }],
  gameover: [
    { freq: 392, dur: 0.15, wave: "square", vol: 0.25 },
    { freq: 330, dur: 0.15, wave: "square", vol: 0.25, at: 0.15 },
    { freq: 262, dur: 0.15, wave: "square", vol: 0.25, at: 0.3 },
    { freq: 196, dur: 0.35, wave: "square", vol: 0.25, at: 0.45 },
  ],
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private humNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private lastPlayed = new Map<SfxName, number>();
  enabled = true;
  volume = 0.5;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.4;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
      // Браузер разрешит звук только после жеста пользователя
      const ctx = this.ctx;
      window.addEventListener("pointerdown", () => void ctx.resume().catch(() => undefined), {
        once: true,
      });
    }
    return this.ctx;
  }

  play(name: SfxName): void {
    if (!this.enabled) return;

    // Защита от "пулемёта" одинаковых звуков
    const now = performance.now();
    if (now - (this.lastPlayed.get(name) ?? 0) < 35) return;
    this.lastPlayed.set(name, now);

    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    const t0 = ctx.currentTime + 0.005;
    for (const step of SFX[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t0 + (step.at ?? 0);
      const end = start + step.dur;
      const vol = step.vol ?? 0.25;

      osc.type = step.wave ?? "square";
      osc.frequency.setValueAtTime(step.freq, start);
      if (step.to) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(step.to, 1), end);
      }

      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.005);
      gain.gain.setValueAtTime(vol, Math.max(start + 0.005, end - 0.02));
      gain.gain.linearRampToValueAtTime(0, end);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(end + 0.01);
    }
  }

  /**
   * Тихий гул кулеров: фильтрованный шум. Громкость растёт с числом
   * работающих майнеров, но остаётся фоновой.
   */
  setHum(activeMiners: number): void {
    if (!this.enabled || activeMiners <= 0) {
      this.stopHum();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    const target = Math.min(0.02 + activeMiners * 0.006, 0.07);

    if (this.humNodes) {
      this.humNodes.gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.5);
      return;
    }

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      // Коричневый шум — мягкий "вентиляторный" звук
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 1.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();

    this.humNodes = { src, gain };
  }

  stopHum(): void {
    if (!this.humNodes || !this.ctx) return;
    const { src, gain } = this.humNodes;
    this.humNodes = null;
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.4);
    setTimeout(() => {
      try {
        src.stop();
      } catch {
        // уже остановлен
      }
    }, 500);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stopHum();
  }
}

export const audio = new AudioManager();
