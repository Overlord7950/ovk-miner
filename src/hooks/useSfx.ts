"use client";

import { useCallback, useEffect } from "react";
import { useSettings } from "@/context/SettingsContext";
import { audio, type SfxName } from "@/lib/audio/sfx";

/** Возвращает функцию воспроизведения звука с учётом настройки "Звуки" */
export function useSfx() {
  const { settings } = useSettings();

  useEffect(() => {
    audio.setEnabled(settings.sounds);
  }, [settings.sounds]);

  return useCallback(
    (name: SfxName) => {
      if (settings.sounds) audio.play(name);
    },
    [settings.sounds]
  );
}
