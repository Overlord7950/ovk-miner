"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { adminDeleteLootItem, adminListLootBoxes, adminSaveLootBox, adminSaveLootItem } from "@/actions/admin-donate";
import { LOOT_BOX_COLORS, LOOT_ITEM_TYPES, lootChances, type ILootBox, type ILootBoxItem, type TLootItemType } from "@/lib/donate/catalog";
import { NumField } from "./AdminPackages";
import { useAdminFeedback } from "./useAdminFeedback";

const EMPTY_BOX: Partial<ILootBox> = { title: "", description: "", price_ovk: 1000, price_gems: 0, color: "cyan", is_active: true, sort_order: 100 };

export function AdminLootBoxes() {
  const [boxes, setBoxes] = useState<ILootBox[]>([]);
  const [draft, setDraft] = useState<Partial<ILootBox> | null>(null);
  const [itemDrafts, setItemDrafts] = useState<Record<number, Partial<ILootBoxItem>>>({});
  const { busy, run, Feedback } = useAdminFeedback();

  const load = useCallback(async () => {
    const res = await adminListLootBoxes();
    if (res) setBoxes(res.rows);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const newItem = (boxId: number): Partial<ILootBoxItem> => ({ box_id: boxId, item_type: "miner", item_value: 1, label: "", weight: 100 });

  return (
    <div className="space-y-4">
      <Feedback />
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setDraft({ ...EMPTY_BOX })}>
          <Plus className="w-3 h-3" /> Новый кейс
        </Button>
      </div>

      {draft && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end text-xs text-gray-400 p-3 border border-gray-700">
          <label className="col-span-2">
            Название
            <input className="adm-field mt-1" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="col-span-2">
            Описание
            <input className="adm-field mt-1" value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </label>
          <NumField label="Цена OVK" value={draft.price_ovk} onChange={(v) => setDraft({ ...draft, price_ovk: v })} />
          <NumField label="Цена Gems" value={draft.price_gems} onChange={(v) => setDraft({ ...draft, price_gems: v })} />
          <label>
            Цвет
            <select className="adm-field mt-1" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value as ILootBox["color"] })}>
              {LOOT_BOX_COLORS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <NumField label="Порядок" value={draft.sort_order} onChange={(v) => setDraft({ ...draft, sort_order: v })} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={draft.is_active !== false} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} /> Активен
          </label>
          <div className="col-span-1 md:col-span-3 flex gap-2 justify-end">
            <Button size="sm" variant="secondary" onClick={() => setDraft(null)}>Отмена</Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => adminSaveLootBox(draft), async () => {
                  setDraft(null);
                  await load();
                })
              }
            >
              <Save className="w-3 h-3" /> Сохранить кейс
            </Button>
          </div>
        </div>
      )}

      {boxes.map((box) => {
        const chances = lootChances(box.items);
        const add = itemDrafts[box.id];
        return (
          <div key={box.id} className="p-3 border border-gray-700 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-white font-medium">{box.title}</span>
              <span className="text-xs text-gray-400">
                {box.price_ovk > 0 && `${box.price_ovk} OVK`} {box.price_gems > 0 && `· ${box.price_gems} Gems`}
              </span>
              <span className={box.is_active ? "adm-status adm-status-paid" : "adm-status adm-status-canceled"}>
                {box.is_active ? "Активен" : "Выключен"}
              </span>
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setDraft({ ...box })}>Изменить</Button>
                <Button size="sm" variant="secondary" onClick={() => setItemDrafts({ ...itemDrafts, [box.id]: newItem(box.id) })}>
                  <Plus className="w-3 h-3" /> Предмет
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="adm-donate-table">
                <thead>
                  <tr>
                    <th>Тип</th>
                    <th>Значение</th>
                    <th>Подпись</th>
                    <th>Вес</th>
                    <th>Шанс</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {box.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.item_type}</td>
                      <td>{item.item_value}</td>
                      <td className="text-white">{item.label}</td>
                      <td>{item.weight}</td>
                      <td>{(chances.get(item.id) ?? 0).toFixed(2)}%</td>
                      <td className="flex gap-1">
                        <Button size="sm" variant="secondary" onClick={() => setItemDrafts({ ...itemDrafts, [box.id]: { ...item } })}>
                          Изменить
                        </Button>
                        <button
                          type="button"
                          className="p-1 text-red-400 hover:text-red-300"
                          disabled={busy}
                          aria-label="Удалить предмет"
                          onClick={() => {
                            if (window.confirm(`Удалить «${item.label || item.item_type}» из кейса?`)) {
                              void run(() => adminDeleteLootItem(item.id), load);
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {add && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end text-xs text-gray-400">
                <label>
                  Тип
                  <select
                    className="adm-field mt-1"
                    value={add.item_type}
                    onChange={(e) => setItemDrafts({ ...itemDrafts, [box.id]: { ...add, item_type: e.target.value as TLootItemType } })}
                  >
                    {LOOT_ITEM_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <NumField
                  label={add.item_type === "miner" ? "№ майнера" : "Количество"}
                  value={add.item_value}
                  onChange={(v) => setItemDrafts({ ...itemDrafts, [box.id]: { ...add, item_value: v } })}
                />
                <label>
                  Подпись
                  <input
                    className="adm-field mt-1"
                    value={add.label ?? ""}
                    onChange={(e) => setItemDrafts({ ...itemDrafts, [box.id]: { ...add, label: e.target.value } })}
                  />
                </label>
                <NumField label="Вес" value={add.weight} onChange={(v) => setItemDrafts({ ...itemDrafts, [box.id]: { ...add, weight: v } })} />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() => adminSaveLootItem(add), async () => {
                        const next = { ...itemDrafts };
                        delete next[box.id];
                        setItemDrafts(next);
                        await load();
                      })
                    }
                  >
                    <Save className="w-3 h-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const next = { ...itemDrafts };
                      delete next[box.id];
                      setItemDrafts(next);
                    }}
                  >
                    ✕
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
