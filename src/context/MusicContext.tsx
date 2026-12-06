"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { getClient } from "@/lib/supabase/client";

export type MusicPreset = "chiptune1" | "chiptune2" | "ambient" | "arcade" | "custom";

interface MusicSettings {
  enabled: boolean;
  volume: number;
  preset: MusicPreset;
  customUrl: string;
}

interface GlobalMusicConfig {
  preset: MusicPreset;
  customUrl: string;
}

interface MusicContextValue {
  settings: MusicSettings;
  globalConfig: GlobalMusicConfig | null;
  isPlaying: boolean;
  updateMusicSetting: <K extends keyof MusicSettings>(key: K, value: MusicSettings[K]) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
}

const DEFAULT_SETTINGS: MusicSettings = {
  enabled: false,
  volume: 0.3,
  preset: "chiptune1",
  customUrl: "",
};

const STORAGE_KEY = "ovk_miner_music";

const MusicContext = createContext<MusicContextValue | null>(null);

class ChiptuneGenerator {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private isRunning = false;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  private melodies: Record<string, number[][]> = {
    chiptune1: [
      [262, 294, 330, 349, 392, 440, 494, 523],
      [523, 494, 440, 392, 349, 330, 294, 262],
      [330, 392, 523, 659, 784, 659, 523, 392],
      [440, 523, 659, 784, 880, 784, 659, 523],
    ],
    chiptune2: [
      [196, 262, 330, 392, 330, 262, 196, 262],
      [220, 294, 349, 440, 349, 294, 220, 294],
      [247, 330, 392, 494, 392, 330, 247, 330],
      [262, 349, 440, 523, 440, 349, 262, 349],
    ],
    ambient: [
      [130, 165, 196, 262, 196, 165, 130, 165],
      [147, 185, 220, 294, 220, 185, 147, 185],
      [165, 208, 262, 330, 262, 208, 165, 208],
      [174, 220, 262, 349, 262, 220, 174, 220],
    ],
    arcade: [
      [523, 659, 784, 1047, 784, 659, 523, 659],
      [587, 740, 880, 1175, 880, 740, 587, 740],
      [659, 831, 988, 1319, 988, 831, 659, 831],
      [698, 880, 1047, 1397, 1047, 880, 698, 880],
    ],
  };

  private currentMelodyIndex = 0;
  private currentNoteIndex = 0;
  private preset: string = "chiptune1";

  init() {
    if (this.audioContext) return;
    this.audioContext = new AudioContext();
    this.masterGain = this.audioContext.createGain();
    this.masterGain.connect(this.audioContext.destination);
  }

  setVolume(vol: number) {
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(vol * 0.15, this.audioContext?.currentTime || 0);
    }
  }

  setPreset(preset: string) {
    this.preset = preset;
    this.currentMelodyIndex = 0;
    this.currentNoteIndex = 0;
  }

  private playNote(freq: number, duration: number) {
    if (!this.audioContext || !this.masterGain) return;

    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    osc.type = "square";
    osc.frequency.setValueAtTime(freq, this.audioContext.currentTime);

    gain.gain.setValueAtTime(0, this.audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, this.audioContext.currentTime + 0.01);
    gain.gain.linearRampToValueAtTime(0.1, this.audioContext.currentTime + duration * 0.3);
    gain.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(this.audioContext.currentTime);
    osc.stop(this.audioContext.currentTime + duration);

    this.oscillators.push(osc);
    setTimeout(() => {
      const idx = this.oscillators.indexOf(osc);
      if (idx > -1) this.oscillators.splice(idx, 1);
    }, duration * 1000 + 100);
  }

  private playBass(freq: number, duration: number) {
    if (!this.audioContext || !this.masterGain) return;

    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq / 4, this.audioContext.currentTime);

    gain.gain.setValueAtTime(0.2, this.audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(this.audioContext.currentTime);
    osc.stop(this.audioContext.currentTime + duration);
  }

  private tick = () => {
    const melody = this.melodies[this.preset] || this.melodies.chiptune1;
    const notes = melody[this.currentMelodyIndex];
    const freq = notes[this.currentNoteIndex];

    this.playNote(freq, 0.2);
    this.playBass(notes[0], 0.25);

    this.currentNoteIndex++;
    if (this.currentNoteIndex >= notes.length) {
      this.currentNoteIndex = 0;
      this.currentMelodyIndex = (this.currentMelodyIndex + 1) % melody.length;
    }
  };

  start(preset: string, volume: number) {
    if (this.isRunning) return;
    this.init();
    this.setPreset(preset);
    this.setVolume(volume);
    this.isRunning = true;
    this.tick();
    this.intervalId = setInterval(this.tick, 250);
  }

  stop() {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.oscillators.forEach((osc) => {
      try { osc.stop(); } catch {}
    });
    this.oscillators = [];
  }

  destroy() {
    this.stop();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
      this.masterGain = null;
    }
  }
}

function loadMusicSettings(): MusicSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

function saveMusicSettings(settings: MusicSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<MusicSettings>(DEFAULT_SETTINGS);
  const [globalConfig, setGlobalConfig] = useState<GlobalMusicConfig | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  const generatorRef = useRef<ChiptuneGenerator | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSettings(loadMusicSettings());
    setIsHydrated(true);

    const supabase = getClient();
    supabase
      .from("game_settings")
      .select("value")
      .eq("key", "music_config")
      .single()
      .then(({ data }) => {
        if (data?.value) {
          try {
            setGlobalConfig(JSON.parse(data.value));
          } catch {}
        }
      });

    return () => {
      generatorRef.current?.destroy();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isHydrated) {
      saveMusicSettings(settings);
    }
  }, [settings, isHydrated]);

  const stopAll = useCallback(() => {
    generatorRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  }, []);

  const play = useCallback(() => {
    if (!isHydrated) return;

    stopAll();

    const activePreset = globalConfig?.preset || settings.preset;
    const customUrl = globalConfig?.customUrl || settings.customUrl;

    if (activePreset === "custom" && customUrl) {
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.loop = true;
      }
      audioRef.current.src = customUrl;
      audioRef.current.volume = settings.volume;
      audioRef.current.play().catch(() => {});
    } else if (activePreset !== "custom") {
      if (!generatorRef.current) {
        generatorRef.current = new ChiptuneGenerator();
      }
      generatorRef.current.start(activePreset, settings.volume);
    }

    setIsPlaying(true);
  }, [isHydrated, globalConfig, settings.preset, settings.customUrl, settings.volume, stopAll]);

  const pause = useCallback(() => {
    stopAll();
  }, [stopAll]);

  const toggle = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  // Запуск/остановка музыки при изменении настройки enabled
  // play/pause/isPlaying исключены намеренно - добавление создаст бесконечный цикл
  useEffect(() => {
    if (!isHydrated) return;

    if (settings.enabled && !isPlaying) {
      play();
    } else if (!settings.enabled && isPlaying) {
      pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.enabled, isHydrated]);

  // Обновление громкости при изменении настроек
  useEffect(() => {
    if (!isPlaying) return;

    if (generatorRef.current) {
      generatorRef.current.setVolume(settings.volume);
    }
    if (audioRef.current) {
      audioRef.current.volume = settings.volume;
    }
  }, [settings.volume, isPlaying]);

  // Перезапуск музыки при смене пресета
  // play/isPlaying исключены - нужен только триггер на изменение preset/config
  useEffect(() => {
    if (!isPlaying || !isHydrated) return;
    play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.preset, globalConfig]);

  const updateMusicSetting = useCallback(<K extends keyof MusicSettings>(key: K, value: MusicSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  return (
    <MusicContext.Provider
      value={{
        settings,
        globalConfig,
        isPlaying,
        updateMusicSetting,
        play,
        pause,
        toggle,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
}

export function useMusic() {
  const context = useContext(MusicContext);
  if (!context) {
    return {
      settings: DEFAULT_SETTINGS,
      globalConfig: null,
      isPlaying: false,
      updateMusicSetting: () => {},
      play: () => {},
      pause: () => {},
      toggle: () => {},
    };
  }
  return context;
}
