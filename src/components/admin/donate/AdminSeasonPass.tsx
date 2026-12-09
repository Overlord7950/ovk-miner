"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Power, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  adminActivateSeason,
  adminCreateSeason,
  adminGetSeasonLevels,
  adminListSeasons,
  adminSaveSeasonLevels,
  adminUpdateSeason,
} from "@/actions/admin-donate";
import { REWARD_LABELS, REWARD_TYPES, SEASON_LEVELS, toLocalInputValue, type ISeason, type ISeasonLevel, type TRewardType } from "@/lib/donate/catalog";
import { NumField } from "./AdminPackages";
import { useAdminFeedback } from "./useAdminFeedback";

function emptyLevels(): ISeasonLevel[] {
  return Array.from({ length: SEASON_LEVELS }, (_, i) => ({
    level: i + 1,
    free_reward_type: "none",
    free_reward_amount: 0,
    vip_reward_type: "none",
    vip_reward_amount: 0,
  }));
}

export function AdminSeasonPass() {
  const [seasons, setSeasons] = useState<ISeason[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [edit, setEdit] = useState<ISeason | null>(null);
  const [levels, setLevels] = useState<ISeasonLevel[]>(emptyLevels());
  const [newTitle, setNewTitle] = useState("");
  const [newDays, setNewDays] = useState("30");
  const { busy, run, Feedback } = useAdminFeedback();

  const loadSeasons = useCallback(async () => {
    const res = await adminListSeasons();
    if (!res) return;
    setSeasons(res.rows);
    setSelected((cur) => cur ?? res.rows.find((s) => s.is_active)?.id ?? res.rows[0]?.id ?? null);
  }, []);

  const loadLevels = useCallback(async (id: number) => {
    const res = await adminGetSeasonLevels(id);
    if (!res) return;
    const base = emptyLevels();
    for (const row of res.rows) base[row.level - 1] = row;
    setLevels(base);
  }, []);

  useEffect(() => {
    void loadSeasons();
  }, [loadSeasons]);

  useEffect(() => {
    if (selected === null) return;
    const s = seasons.find((x) => x.id === selected) ?? null;
    setEdit(s ? { ...s } : null);
    void loadLevels(selected);
  }, [selected, seasons, loadLevels]);

  const setLevel = (idx: number, patch: Partial<ISeasonLevel>) =>
    setLevels((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  return (
    <div className="space-y-4">
      <Feedback />
      <div className="flex flex-wrap items-end gap-2 text-xs text-gray-400">
        <label>
          Сезон
          <select className="adm-field mt-1 !w-64" value={selected ?? ""} onChange={(e) => setSelected(Number(e.target.value))}>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.is_active ? "● " : ""}
                {s.title}
              </option>
            ))}
          </select>
        </label>
        {edit && !edit.is_active && (
          <Button size="sm" variant="gold" disabled={busy} onClick={() => void run(() => adminActivateSeason(edit.id), loadSeasons)}>
            <Power className="w-3 h-3" /> Сделать активным
          </Button>
        )}
        <div className="ml-auto flex items-end gap-2">
          <label>
            Новый сезон
            <input className="adm-field mt-1 !w-48" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Сезон 2" />
          </label>
          <label>
            Дней
            <input className="adm-field mt-1 adm-field-sm" value={newDays} onChange={(e) => setNewDays(e.target.value)} inputMode="numeric" />
          </label>
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(() => adminCreateSeason(newTitle, Number(newDays)), async () => {
                setNewTitle("");
                await loadSeasons();
              })
            }
          >
            <Plus className="w-3 h-3" /> Создать
          </Button>
        </div>
      </div>

      {edit && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end text-xs text-gray-400 p-3 border border-gray-700">
          <label className="col-span-2">
            Название
            <input className="adm-field mt-1" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          </label>
          <label>
            Окончание
            <input
              type="datetime-local"
              className="adm-field mt-1"
              value={toLocalInputValue(edit.ends_at)}
              onChange={(e) => setEdit({ ...edit, ends_at: e.target.value ? new Date(e.target.value).toISOString() : edit.ends_at })}
            />
          </label>
          <NumField label="VIP-пропуск, Gems" value={edit.pass_price_gems} onChange={(v) => setEdit({ ...edit, pass_price_gems: v })} />
          <NumField label="VIP-пропуск, UZS" value={edit.pass_price_uzs} onChange={(v) => setEdit({ ...edit, pass_price_uzs: v })} />
          <NumField label="VIP-пропуск, USD" value={edit.pass_price_usd} onChange={(v) => setEdit({ ...edit, pass_price_usd: v })} />
          <NumField label="Очков на уровень" value={edit.points_per_level} onChange={(v) => setEdit({ ...edit, points_per_level: v })} />
          <div className="col-span-2 md:col-span-5 flex justify-end">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    adminUpdateSeason(edit.id, {
                      title: edit.title,
                      ends_at: new Date(edit.ends_at).toISOString(),
                      pass_price_gems: edit.pass_price_gems,
                      pass_price_uzs: edit.pass_price_uzs,
                      pass_price_usd: edit.pass_price_usd,
                      points_per_level: edit.points_per_level,
                    }),
                  loadSeasons
                )
              }
            >
              <Save className="w-3 h-3" /> Сохранить сезон
            </Button>
          </div>
        </div>
      )}

      {edit && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm text-gray-300 font-medium">Награды по уровням (майнер — номер из каталога)</h3>
            <Button size="sm" disabled={busy} onClick={() => void run(() => adminSaveSeasonLevels(edit.id, levels))}>
              <Save className="w-3 h-3" /> Сохранить 30 уровней
            </Button>
          </div>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="adm-donate-table">
              <thead>
                <tr>
                  <th>Ур.</th>
                  <th>Free: тип</th>
                  <th>Free: кол-во</th>
                  <th>VIP: тип</th>
                  <th>VIP: кол-во</th>
                </tr>
              </thead>
              <tbody>
                {levels.map((l, idx) => (
                  <tr key={l.level}>
                    <td className="text-white">{l.level}</td>
                    <td>
                      <RewardSelect value={l.free_reward_type} onChange={(v) => setLevel(idx, { free_reward_type: v })} />
                    </td>
                    <td>
                      <input
                        className="adm-field adm-field-sm"
                        value={String(l.free_reward_amount)}
                        onChange={(e) => setLevel(idx, { free_reward_amount: Number(e.target.value) || 0 })}
                        inputMode="decimal"
                      />
                    </td>
                    <td>
                      <RewardSelect value={l.vip_reward_type} onChange={(v) => setLevel(idx, { vip_reward_type: v })} />
                    </td>
                    <td>
                      <input
                        className="adm-field adm-field-sm"
                        value={String(l.vip_reward_amount)}
                        onChange={(e) => setLevel(idx, { vip_reward_amount: Number(e.target.value) || 0 })}
                        inputMode="decimal"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function RewardSelect({ value, onChange }: { value: TRewardType; onChange: (v: TRewardType) => void }) {
  return (
    <select className="adm-field !w-28" value={value} onChange={(e) => onChange(e.target.value as TRewardType)}>
      {REWARD_TYPES.map((t) => (
        <option key={t} value={t}>
          {REWARD_LABELS[t]}
        </option>
      ))}
    </select>
  );
}
