"use client";

import { useSettings } from "@/context/SettingsContext";
import { X, Volume2, VolumeX, Sparkles, Eye, Grid3X3, Hash, Bell, RotateCcw } from "lucide-react";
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

export function SettingsModal() {
  const { settings, updateSetting, resetSettings, isSettingsOpen, closeSettings } = useSettings();

  if (!isSettingsOpen) return null;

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
