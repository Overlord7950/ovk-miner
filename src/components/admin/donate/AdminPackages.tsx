"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  adminListPackages,
  adminListPromos,
  adminSavePackage,
  adminSavePromo,
  adminTogglePromo,
} from "@/actions/admin-donate";
import { PACKAGE_TYPES, formatMoney, toLocalInputValue, type IDonatePackage, type IPromoCode, type TPackageType } from "@/lib/donate/catalog";
import { useAdminFeedback } from "./useAdminFeedback";

const EMPTY_PACKAGE: Partial<IDonatePackage> = {
  title: "",
  description: "",
  type: "gems",
  gems_amount: 100,
  bonus_gems: 0,
  vip_days: 0,
  includes_pass: false,
  price_uzs: 12000,
  price_usd: 0.99,
  is_active: true,
  is_popular: false,
  sort_order: 100,
};

const EMPTY_PROMO = { code: "", gems: "0", ovk: "0", vip_days: "0", max_activations: "100", expires_at: "", is_active: true };

export function AdminPackages() {
  const [packages, setPackages] = useState<IDonatePackage[]>([]);
  const [promos, setPromos] = useState<IPromoCode[]>([]);
  const [draft, setDraft] = useState<Partial<IDonatePackage> | null>(null);
  const [promo, setPromo] = useState(EMPTY_PROMO);
  const { busy, run, Feedback } = useAdminFeedback();

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([adminListPackages(), adminListPromos()]);
    if (p) setPackages(p.rows);
    if (c) setPromos(c.rows);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (patch: Partial<IDonatePackage>) => setDraft((d) => ({ ...(d ?? {}), ...patch }));

  return (
    <div className="space-y-6">
      <Feedback />
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm text-gray-300 font-medium">Донат-пакеты</h3>
          <Button size="sm" onClick={() => setDraft({ ...EMPTY_PACKAGE })}>
            <Plus className="w-3 h-3" /> Новый пакет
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
                <th>UZS</th>
                <th>USD</th>
                <th>Хит</th>
                <th>Активен</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {packages.map((p) => (
                <tr key={p.id}>
                  <td>{p.sort_order}</td>
                  <td className="text-white">{p.title}</td>
                  <td>{p.type}</td>
                  <td>{p.gems_amount}{p.bonus_gems > 0 ? ` +${p.bonus_gems}` : ""}</td>
                  <td>{p.vip_days > 0 ? `${p.vip_days} дн.` : "—"}</td>
                  <td>{formatMoney(p.price_uzs, "UZS")}</td>
                  <td>{formatMoney(p.price_usd, "USD")}</td>
                  <td>{p.is_popular ? "★" : ""}</td>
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
            </tbody>
          </table>
        </div>

        {draft && (
          <div className="mt-3 p-3 border border-gray-700 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-gray-400">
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
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <NumField label="Gems" value={draft.gems_amount} onChange={(v) => set({ gems_amount: v })} />
            <NumField label="Бонус Gems" value={draft.bonus_gems} onChange={(v) => set({ bonus_gems: v })} />
            <NumField label="VIP дней" value={draft.vip_days} onChange={(v) => set({ vip_days: v })} />
            <NumField label="Цена UZS" value={draft.price_uzs} onChange={(v) => set({ price_uzs: v })} />
            <NumField label="Цена USD" value={draft.price_usd} onChange={(v) => set({ price_usd: v })} />
            <NumField label="Порядок" value={draft.sort_order} onChange={(v) => set({ sort_order: v })} />
            <div className="flex flex-col gap-1 justify-end">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(draft.is_popular)} onChange={(e) => set({ is_popular: e.target.checked })} /> Популярный
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(draft.includes_pass)} onChange={(e) => set({ includes_pass: e.target.checked })} /> + Season Pass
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

      <div>
        <h3 className="text-sm text-gray-300 font-medium mb-2">Промокоды</h3>
        <div className="grid grid-cols-2 md:grid-cols-7 gap-2 items-end text-xs text-gray-400 mb-3">
          <label>
            Код
            <input className="adm-field mt-1 uppercase" value={promo.code} onChange={(e) => setPromo({ ...promo, code: e.target.value.toUpperCase() })} />
          </label>
          <label>
            Gems
            <input className="adm-field mt-1" value={promo.gems} onChange={(e) => setPromo({ ...promo, gems: e.target.value })} inputMode="numeric" />
          </label>
          <label>
            OVK
            <input className="adm-field mt-1" value={promo.ovk} onChange={(e) => setPromo({ ...promo, ovk: e.target.value })} inputMode="decimal" />
          </label>
          <label>
            VIP дней
            <input className="adm-field mt-1" value={promo.vip_days} onChange={(e) => setPromo({ ...promo, vip_days: e.target.value })} inputMode="numeric" />
          </label>
          <label>
            Лимит (0 = ∞)
            <input className="adm-field mt-1" value={promo.max_activations} onChange={(e) => setPromo({ ...promo, max_activations: e.target.value })} inputMode="numeric" />
          </label>
          <label>
            Действует до
            <input type="datetime-local" className="adm-field mt-1" value={promo.expires_at} onChange={(e) => setPromo({ ...promo, expires_at: e.target.value })} />
          </label>
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  adminSavePromo({
                    code: promo.code,
                    gems: Number(promo.gems),
                    ovk: Number(promo.ovk),
                    vip_days: Number(promo.vip_days),
                    max_activations: Number(promo.max_activations) || null,
                    expires_at: promo.expires_at ? new Date(promo.expires_at).toISOString() : null,
                    is_active: true,
                  }),
                async () => {
                  setPromo(EMPTY_PROMO);
                  await load();
                }
              )
            }
          >
            <Save className="w-3 h-3" /> Сохранить
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="adm-donate-table">
            <thead>
              <tr>
                <th>Код</th>
                <th>Награда</th>
                <th>Активации</th>
                <th>До</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.code}>
                  <td className="text-white font-mono">{p.code}</td>
                  <td>
                    {[p.gems > 0 && `${p.gems} Gems`, p.ovk > 0 && `${p.ovk} OVK`, p.vip_days > 0 && `VIP ${p.vip_days} дн.`].filter(Boolean).join(" · ")}
                  </td>
                  <td>
                    {p.activations} / {p.max_activations ?? "∞"}
                  </td>
                  <td>{p.expires_at ? new Date(p.expires_at).toLocaleString("ru-RU") : "—"}</td>
                  <td>
                    <button
                      type="button"
                      className={p.is_active ? "adm-status adm-status-paid" : "adm-status adm-status-canceled"}
                      disabled={busy}
                      onClick={() => void run(() => adminTogglePromo(p.code, !p.is_active), load)}
                    >
                      {p.is_active ? "Активен" : "Выключен"}
                    </button>
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setPromo({
                          code: p.code,
                          gems: String(p.gems),
                          ovk: String(p.ovk),
                          vip_days: String(p.vip_days),
                          max_activations: String(p.max_activations ?? 0),
                          expires_at: toLocalInputValue(p.expires_at),
                          is_active: p.is_active,
                        })
                      }
                    >
                      Изменить
                    </Button>
                  </td>
                </tr>
              ))}
              {promos.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 py-4">
                    Промокодов нет
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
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
