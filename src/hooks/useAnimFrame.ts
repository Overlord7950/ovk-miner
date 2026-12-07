"use client";

import { useSyncExternalStore } from "react";

const TICK_MS = 220;
const listeners = new Set<() => void>();
let frame = 0;
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(() => {
      frame = (frame + 1) % 4;
      listeners.forEach((l) => l());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const noop = () => () => undefined;
const getFrame = () => frame;
const getZero = () => 0;

export function useAnimFrame(enabled: boolean): number {
  return useSyncExternalStore(enabled ? subscribe : noop, enabled ? getFrame : getZero, getZero);
}
