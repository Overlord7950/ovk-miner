"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { adminListPackages, adminSavePackage } from "@/actions/admin-donate";
import { PACKAGE_TYPES, type IDonatePackage, type TPackageType } from "@/lib/donate/catalog";
import { useAdminFeedback } from "./useAdminFeedback";

const PACKAGE_TYPE_LABELS: Record<TPackageType, string> = {
  gems: "Gems",
  vip: "VIP",
  season_pass: "Season Pass VIP",
  bundle: "Бонусный набор",
};

const EMPTY_PACKAGE: Partial<IDonatePackage> = {
  title: "",
  description: "",
  type: "gems",
  gems_amount: 100,
  bonus_gems: 0,
  vip_days: 0,
  includes_pass: false,
  is_active: true,
  is_popular: false,
  sort_order: 100,
};

export function AdminPackages() {
  const [packages, setPackages] = useState<IDonatePackage[]>([]);
  const [draft, setDraft] = useState<Partial<IDonatePackage> | null>(null);
  const { busy, run, Feedback } = useAdminFeedback();

  const load = useCallback(async () => {
    const p = await adminListPackages();
    if (p) setPackages(p.rows);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (patch: Partial<IDonatePackage>) => setDraft((d) => ({ ...(d ?? {}), ...patch }));

  return (
    <div className="space-y-3">
      <Feedback />
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm text-gray-300 font-medium">Бонусные наборы</h3>
          <p className="text-[11px] text-gray-500">Набор выдаётся игроку только через промокод с типом награды «Набор».</p>
        </div>
        <Button size="sm" onClick={() => setDraft({ ...EMPTY_PACKAGE })}>
          <Plus className="w-3 h-3" /> Новый набор
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="adm-donate-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Название</th>
              <th>Тип</th>
              <th>Gems</th>
              <th>VIP</th>
              <th>Пропуск</th>
              <th>Активен</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {packages.map((p) => (
              <tr key={p.id}>
                <td>{p.sort_order}</td>
                <td className="text-white">{p.title}</td>
                <td>{PACKAGE_TYPE_LABELS[p.type] ?? p.type}</td>
                <td>{p.gems_amount}{p.bonus_gems > 0 ? ` +${p.bonus_gems}` : ""}</td>
                <td>{p.vip_days > 0 ? `${p.vip_days} дн.` : "—"}</td>
                <td>{p.type === "season_pass" || p.includes_pass ? "VIP" : "—"}</td>
                <td>
                  <button
                    type="button"
                    className={p.is_active ? "adm-status adm-status-paid" : "adm-status adm-status-canceled"}
                    disabled={busy}
                    onClick={() => void run(() => adminSavePackage({ ...p, is_active: !p.is_active }), load)}
                  >
                    {p.is_active ? "Да" : "Нет"}
                  </button>
                </td>
                <td>
                  <Button size="sm" variant="secondary" onClick={() => setDraft({ ...p })}>
                    Изменить
                  </Button>
                </td>
              </tr>
            ))}
            {packages.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-gray-500 py-4">
                  Наборов нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {draft && (
        <div className="p-3 border border-gray-700 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-gray-400">
          <label className="col-span-2">
            Название
            <input className="adm-field mt-1" value={draft.title ?? ""} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="col-span-2">
            Описание
            <input className="adm-field mt-1" value={draft.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <label>
            Тип
            <select className="adm-field mt-1" value={draft.type} onChange={(e) => set({ type: e.target.value as TPackageType })}>
              {PACKAGE_TYPES.map((t) => (
                <option key={t} value={t}>{PACKAGE_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </label>
          <NumField label="Gems" value={draft.gems_amount} onChange={(v) => set({ gems_amount: v })} />
          <NumField label="Бонус Gems" value={draft.bonus_gems} onChange={(v) => set({ bonus_gems: v })} />
          <NumField label="VIP дней" value={draft.vip_days} onChange={(v) => set({ vip_days: v })} />
          <NumField label="Порядок" value={draft.sort_order} onChange={(v) => set({ sort_order: v })} />
          <div className="flex flex-col gap-1 justify-end">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(draft.includes_pass)} onChange={(e) => set({ includes_pass: e.target.checked })} /> + Season Pass VIP
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.is_active !== false} onChange={(e) => set({ is_active: e.target.checked })} /> Активен
            </label>
          </div>
          <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
            <Button size="sm" variant="secondary" onClick={() => setDraft(null)}>Отмена</Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => adminSavePackage(draft), async () => {
                  setDraft(null);
                  await load();
                })
              }
            >
              <Save className="w-3 h-3" /> Сохранить
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function NumField({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value ?? 0));
  useEffect(() => {
    setText((prev) => (Number(prev) === Number(value ?? 0) ? prev : String(value ?? 0)));
  }, [value]);
  return (
    <label>
      {label}
      <input
        className="adm-field mt-1"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(",", "."));
          if (Number.isFinite(n)) onChange(n);
        }}
        inputMode="decimal"
      />
    </label>
  );
}
