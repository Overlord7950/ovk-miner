"use client";

import { useState } from "react";
import { useSettings } from "@/context/SettingsContext";
import { useMusic, MusicPreset } from "@/context/MusicContext";
import { useGame } from "@/context/GameContext";
import { changeUsername } from "@/actions/miners";
import { X, Volume2, VolumeX, Sparkles, Eye, Grid3X3, Hash, Bell, BellRing, Gauge, MonitorSmartphone, RotateCcw, Music, Music2, User, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ToggleProps {
  enabled: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  iconOn: React.ReactNode;
  iconOff: React.ReactNode;
}

function Toggle({ enabled, onChange, label, description, iconOn, iconOff }: ToggleProps) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className="settings-toggle-row"
    >
      <div className="settings-toggle-icon">
        {enabled ? iconOn : iconOff}
      </div>
      <div className="settings-toggle-text">
        <span className="settings-toggle-label">{label}</span>
        <span className="settings-toggle-desc">{description}</span>
      </div>
      <div className={cn("settings-toggle-switch", enabled && "settings-toggle-on")}>
        <div className="settings-toggle-knob" />
      </div>
    </button>
  );
}

const PRESET_LABELS: Record<MusicPreset, string> = {
  chiptune1: "Chiptune 1",
  chiptune2: "Chiptune 2",
  ambient: "Ambient",
  arcade: "Arcade",
  custom: "Custom",
};

export function SettingsModal() {
  const { settings, updateSetting, resetSettings, isSettingsOpen, closeSettings } = useSettings();
  const { settings: musicSettings, globalConfig, updateMusicSetting, isPlaying, toggle } = useMusic();
  const { profile, updateProfile } = useGame();

  const [newUsername, setNewUsername] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameSuccess, setUsernameSuccess] = useState(false);

  if (!isSettingsOpen) return null;

  const activePreset = globalConfig?.preset || musicSettings.preset;
  const hasCustomUrl = !!(globalConfig?.customUrl || musicSettings.customUrl);

  const canChangeUsername = profile && !profile.free_name_change_used;

  async function handleChangeUsername() {
    if (!newUsername.trim()) {
      setUsernameError("Введите новое имя");
      return;
    }

    setUsernameSaving(true);
    setUsernameError("");
    setUsernameSuccess(false);

    const result = await changeUsername(newUsername);

    setUsernameSaving(false);

    if (!result.success) {
      setUsernameError(result.message);
      return;
    }

    setUsernameSuccess(true);
    setNewUsername("");
    updateProfile({ username: newUsername.trim(), free_name_change_used: true });
  }

  return (
    <div className="settings-overlay" onClick={closeSettings}>
      <div className="settings-modal" onClick={e => e.stopPropagation()}>
        <div className="settings-header">
          <h2 className="settings-title">Настройки</h2>
          <button onClick={closeSettings} className="settings-close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="settings-content">
          <div className="settings-section">
            <h3 className="settings-section-title">Профиль</h3>
            <div className="settings-username-row">
              <div className="settings-username-current">
                <User className="w-5 h-5 text-blue-400" />
                <div className="settings-username-info">
                  <span className="settings-username-label">Имя игрока</span>
                  <span className="settings-username-value">{profile?.username || "Игрок"}</span>
                </div>
              </div>
              {canChangeUsername ? (
                <div className="settings-username-change">
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Новое имя"
                    maxLength={20}
                    className="settings-username-input"
                  />
                  <button
                    onClick={handleChangeUsername}
                    disabled={usernameSaving}
                    className="settings-username-btn"
                  >
                    {usernameSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ) : (
                <span className="settings-username-used">Смена использована</span>
              )}
            </div>
            {usernameError && (
              <div className="settings-username-error">{usernameError}</div>
            )}
            {usernameSuccess && (
              <div className="settings-username-success">Имя изменено!</div>
            )}
          </div>

          <div className="settings-section">
            <h3 className="settings-section-title">Музыка</h3>
            <Toggle
              enabled={musicSettings.enabled}
              onChange={(v) => updateMusicSetting("enabled", v)}
              label="Фоновая музыка"
              description={isPlaying ? `Играет: ${PRESET_LABELS[activePreset]}` : "8-bit мелодии"}
              iconOn={<Music className="w-5 h-5 text-pink-400" />}
              iconOff={<Music2 className="w-5 h-5 text-gray-500" />}
            />

            {musicSettings.enabled && (
              <div className="settings-music-controls">
                <div className="settings-volume-row">
                  <span className="settings-volume-label">Громкость</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={musicSettings.volume}
                    onChange={(e) => updateMusicSetting("volume", parseFloat(e.target.value))}
                    className="settings-volume-slider"
                  />
                  <span className="settings-volume-value">{Math.round(musicSettings.volume * 100)}%</span>
                </div>

                {!globalConfig && (
                  <div className="settings-preset-row">
                    <span className="settings-preset-label">Трек</span>
                    <select
                      value={musicSettings.preset}
                      onChange={(e) => updateMusicSetting("preset", e.target.value as MusicPreset)}
                      className="settings-preset-select"
                    >
                      <option value="chiptune1">Chiptune 1</option>
                      <option value="chiptune2">Chiptune 2</option>
                      <option value="ambient">Ambient</option>
                      <option value="arcade">Arcade</option>
                      {hasCustomUrl && <option value="custom">Custom</option>}
                    </select>
                  </div>
                )}

                {globalConfig && (
                  <div className="settings-info-row">
                    <span className="text-xs text-gray-500">Трек установлен админом</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="settings-section">
            <h3 className="settings-section-title">Визуал и звук</h3>
            <Toggle
              enabled={settings.sounds}
              onChange={(v) => updateSetting("sounds", v)}
              label="Звуки"
              description="Звуковые эффекты в игре"
              iconOn={<Volume2 className="w-5 h-5 text-ovk-400" />}
              iconOff={<VolumeX className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.animations}
              onChange={(v) => updateSetting("animations", v)}
              label="Анимации"
              description="Анимация кулеров и индикаторов"
              iconOn={<Sparkles className="w-5 h-5 text-yellow-400" />}
              iconOff={<Sparkles className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.lowEffects}
              onChange={(v) => updateSetting("lowEffects", v)}
              label="Экономия ресурсов"
              description="Без подсветки и фоновых эффектов — для слабых телефонов"
              iconOn={<Gauge className="w-5 h-5 text-orange-400" />}
              iconOff={<Gauge className="w-5 h-5 text-gray-500" />}
            />
          </div>

          <div className="settings-section">
            <h3 className="settings-section-title">Интерфейс</h3>
            <Toggle
              enabled={settings.showHints}
              onChange={(v) => updateSetting("showHints", v)}
              label="Подсказки"
              description="Показывать подсказки в комнате"
              iconOn={<Eye className="w-5 h-5 text-blue-400" />}
              iconOff={<Eye className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.showGrid}
              onChange={(v) => updateSetting("showGrid", v)}
              label="Сетка"
              description="Показывать сетку перемещения"
              iconOn={<Grid3X3 className="w-5 h-5 text-purple-400" />}
              iconOff={<Grid3X3 className="w-5 h-5 text-gray-500" />}
            />
          </div>

          <div className="settings-section">
            <h3 className="settings-section-title">Отображение данных</h3>
            <Toggle
              enabled={settings.compactNumbers}
              onChange={(v) => updateSetting("compactNumbers", v)}
              label="Компактные числа"
              description="1.5K вместо 1,500"
              iconOn={<Hash className="w-5 h-5 text-cyan-400" />}
              iconOff={<Hash className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.offlineNotifications}
              onChange={(v) => updateSetting("offlineNotifications", v)}
              label="Офлайн-уведомления"
              description="Показывать заработок за время отсутствия"
              iconOn={<Bell className="w-5 h-5 text-green-400" />}
              iconOff={<Bell className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.bufferAlerts}
              onChange={(v) => updateSetting("bufferAlerts", v)}
              label="Полный буфер"
              description="Сообщать, когда майнер заполнил буфер и ждёт освобождения"
              iconOn={<BellRing className="w-5 h-5 text-yellow-400" />}
              iconOff={<BellRing className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.systemNotifications}
              onChange={(v) => {
                if (v && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
                  void Notification.requestPermission().then((perm) => updateSetting("systemNotifications", perm === "granted"));
                  return;
                }
                updateSetting("systemNotifications", v);
              }}
              label="Системные уведомления"
              description="Уведомления браузера, когда вкладка свернута"
              iconOn={<MonitorSmartphone className="w-5 h-5 text-cyan-400" />}
              iconOff={<MonitorSmartphone className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.roomEvents}
              onChange={(v) => updateSetting("roomEvents", v)}
              label="События в комнате"
              description="Кликабельные подсказки: полные буферы, перегрев, дефицит W, буст"
              iconOn={<BellRing className="w-5 h-5 text-px-cyan" />}
              iconOff={<BellRing className="w-5 h-5 text-gray-500" />}
            />
            <Toggle
              enabled={settings.missionToasts}
              onChange={(v) => updateSetting("missionToasts", v)}
              label="Тосты миссий"
              description="Всплывающее сообщение, когда миссия или достижение готовы к получению"
              iconOn={<Bell className="w-5 h-5 text-px-purple" />}
              iconOff={<Bell className="w-5 h-5 text-gray-500" />}
            />
          </div>
        </div>

        <div className="settings-footer">
          <button onClick={resetSettings} className="settings-reset">
            <RotateCcw className="w-4 h-4" />
            <span>Сбросить</span>
          </button>
          <button onClick={closeSettings} className="settings-done">
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}
