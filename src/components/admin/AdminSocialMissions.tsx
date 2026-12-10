"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Power, Share2, Trash2 } from "lucide-react";
import {
  adminDeleteSocialMission,
  adminListSocialMissions,
  adminSaveSocialMission,
  adminToggleSocialMission,
  type IAdminSocialDraft,
} from "@/actions/admin-social";
import { SOCIAL_PLATFORMS, socialPlatformLabel, type IAdminSocialMission, type TSocialPlatform } from "@/lib/game/social";
import { cn, formatOVK } from "@/lib/utils";

const EMPTY: IAdminSocialDraft = {
  id: null,
  title: "",
  description: "",
  platform: "telegram",
  url: "https://t.me/",
  rewardOvk: 0,
  rewardGems: 10,
  rewardPassExp: 0,
  isActive: true,
  sortOrder: 0,
};

export function AdminSocialMissions() {
  const [rows, setRows] = useState<IAdminSocialMission[]>([]);
  const [draft, setDraft] = useState<IAdminSocialDraft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await adminListSocialMissions();
    setRows(res.rows);
    if (res.error) setNote({ ok: false, text: res.error });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof IAdminSocialDraft>(key: K, value: IAdminSocialDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const run = async (op: () => Promise<{ success: boolean; message?: string; error?: string }>, reset = false) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const res = await op();
    setBusy(false);
    setNote({ ok: res.success, text: res.success ? res.message ?? "Готово" : res.error ?? "Ошибка" });
    if (res.success) {
      if (reset) setDraft(EMPTY);
      await load();
    }
  };

  const edit = (m: IAdminSocialMission) => {
    setDraft({
      id: m.id,
      title: m.title,
      description: m.description,
      platform: m.platform,
      url: m.url,
      rewardOvk: m.rewardOvk,
      rewardGems: m.rewardGems,
      rewardPassExp: m.rewardPassExp,
      isActive: m.isActive,
      sortOrder: m.sortOrder,
    });
    setNote(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Share2 className="w-4 h-4 text-px-cyan" />
        <h2 className="px-title text-[10px]">Социальные миссии</h2>
      </div>

      <div className="px-panel p-3 flex flex-col gap-2 max-w-[640px]">
        <div className="px-label">{draft.id ? `Редактирование миссии #${draft.id}` : "Новая одноразовая миссия"}</div>
        <input className="dn-input" placeholder="Название" value={draft.title} onChange={(e) => set("title", e.target.value)} />
        <textarea
          className="dn-input min-h-[60px]"
          placeholder="Описание"
          value={draft.description}
          onChange={(e) => set("description", e.target.value)}
        />
        <div className="flex flex-wrap gap-1">
          {SOCIAL_PLATFORMS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={cn("mk-filter", draft.platform === p.key && "mk-filter-on")}
              onClick={() => set("platform", p.key as TSocialPlatform)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <input className="dn-input" placeholder="https://" value={draft.url} onChange={(e) => set("url", e.target.value)} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="mk-field">
            <span className="px-label">OVK</span>
            <input
              className="dn-input"
              inputMode="decimal"
              value={draft.rewardOvk}
              onChange={(e) => set("rewardOvk", Number(e.target.value.replace(",", ".")) || 0)}
            />
          </label>
          <label className="mk-field">
            <span className="px-label">Gems</span>
            <input
              className="dn-input"
              inputMode="numeric"
              value={draft.rewardGems}
              onChange={(e) => set("rewardGems", Number(e.target.value) || 0)}
            />
          </label>
          <label className="mk-field">
            <span className="px-label">Pass EXP</span>
            <input
              className="dn-input"
              inputMode="numeric"
              value={draft.rewardPassExp}
              onChange={(e) => set("rewardPassExp", Number(e.target.value) || 0)}
            />
          </label>
          <label className="mk-field">
            <span className="px-label">Порядок</span>
            <input
              className="dn-input"
              inputMode="numeric"
              value={draft.sortOrder}
              onChange={(e) => set("sortOrder", Number(e.target.value) || 0)}
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs text-px-text">
          <input type="checkbox" checked={draft.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Активна
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="px-btn px-btn-gold px-btn-sm"
            disabled={busy}
            onClick={() => void run(() => adminSaveSocialMission(draft), true)}
          >
            <Plus className="w-3.5 h-3.5" /> {draft.id ? "Сохранить" : "Создать"}
          </button>
          {draft.id && (
            <button type="button" className="px-btn px-btn-secondary px-btn-sm" onClick={() => setDraft(EMPTY)}>
              Отмена
            </button>
          )}
        </div>
        {note && <p className={note.ok ? "text-xs text-px-green" : "text-xs text-px-red"}>{note.text}</p>}
      </div>

      <div className="flex flex-col gap-1">
        {rows.length === 0 && <p className="text-xs text-px-muted">Миссий пока нет</p>}
        {rows.map((m) => (
          <div key={m.id} className={cn("mk-row text-xs flex-wrap", !m.isActive && "opacity-60")}>
            <span className="font-pixel text-[8px] text-px-cyan">{socialPlatformLabel(m.platform)}</span>
            <div className="min-w-0 flex-1">
              <div className="text-px-text font-bold truncate">{m.title}</div>
              <a href={m.url} target="_blank" rel="noopener noreferrer" className="px-label truncate block">
                {m.url}
              </a>
            </div>
            <span className="text-px-yellow">{formatOVK(m.rewardOvk)} OVK</span>
            <span className="text-px-cyan">{m.rewardGems} Gems</span>
            <span className="text-px-purple">{m.rewardPassExp} EXP</span>
            <span className="px-label">выполнили: {m.claims}</span>
            <button type="button" className="px-btn px-btn-secondary px-btn-sm" onClick={() => edit(m)} aria-label="Редактировать">
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              className="px-btn px-btn-secondary px-btn-sm"
              disabled={busy}
              onClick={() => void run(() => adminToggleSocialMission(m.id, !m.isActive))}
              aria-label={m.isActive ? "Выключить" : "Включить"}
            >
              <Power className={cn("w-3.5 h-3.5", m.isActive ? "text-px-green" : "text-px-red")} />
            </button>
            <button
              type="button"
              className="px-btn px-btn-secondary px-btn-sm"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Удалить миссию «${m.title}»? Прогресс игроков по ней тоже удалится.`)) {
                  void run(() => adminDeleteSocialMission(m.id));
                }
              }}
              aria-label="Удалить"
            >
              <Trash2 className="w-3.5 h-3.5 text-px-red" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
