"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export interface UserSettings {
  sounds: boolean;
  animations: boolean;
  showHints: boolean;
  showGrid: boolean;
  compactNumbers: boolean;
  offlineNotifications: boolean;
  bufferAlerts: boolean;
  systemNotifications: boolean;
  lowEffects: boolean;
  roomEvents: boolean;
  missionToasts: boolean;
}

const DEFAULT_SETTINGS: UserSettings = {
  sounds: true,
  animations: true,
  showHints: true,
  showGrid: false,
  compactNumbers: false,
  offlineNotifications: true,
  bufferAlerts: true,
  systemNotifications: false,
  lowEffects: false,
  roomEvents: true,
  missionToasts: true,
};

const STORAGE_KEY = "ovk_miner_settings";

interface SettingsContextValue {
  settings: UserSettings;
  updateSetting: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;
  resetSettings: () => void;
  isSettingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function loadSettings(): UserSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;
      const next: UserSettings = { ...DEFAULT_SETTINGS };
      for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof UserSettings>) {
        const value = (parsed as Record<string, unknown>)[key];
        if (typeof value === "boolean") next[key] = value;
      }
      return next;
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: UserSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setSettings(loadSettings());
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (isHydrated) {
      saveSettings(settings);
    }
  }, [settings, isHydrated]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.dataset.motion = settings.animations ? "on" : "off";
    root.dataset.effects = settings.lowEffects ? "low" : "full";
  }, [settings.animations, settings.lowEffects]);

  const updateSetting = useCallback(<K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const openSettings = useCallback(() => setIsSettingsOpen(true), []);
  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  return (
    <SettingsContext.Provider value={{
      settings,
      updateSetting,
      resetSettings,
      isSettingsOpen,
      openSettings,
      closeSettings,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    return {
      settings: DEFAULT_SETTINGS,
      updateSetting: () => {},
      resetSettings: () => {},
      isSettingsOpen: false,
      openSettings: () => {},
      closeSettings: () => {},
    };
  }
  return context;
}
