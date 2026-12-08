"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Cpu, EyeOff, Loader2, PackagePlus, Pencil, Server, Sparkles, Trash2, Zap } from "lucide-react";
import { CatalogDeleteDialog } from "@/components/admin/CatalogDeleteDialog";
import { Button } from "@/components/ui/Button";
import { cn, formatOVK } from "@/lib/utils";
import {
  createDecorItem,
  createGeneratorItem,
  createMinerItem,
  createRackItem,
  adminSetSprite,
  adminSetSpriteFrames,
  getAdminCatalog,
  type IAdminCatalog,
  type IAdminCatalogRow,
  type IAdminCreateResult,
} from "@/actions/admin-catalog";
import { MINER_RARITIES, rarityToTier, validateMinerDraft, type TMinerRarity } from "@/lib/admin/catalog";
import { MinerVisual, getRarityLabel, type RarityClass } from "@/components/miners/MinerVisual";
import { calculateROI, formatDuration, formatOVKRate } from "@/lib/utils";
import { DECOR_KINDS, DECOR_KIND_LABELS } from "@/lib/game/decor";
import { MAX_RACK_CAPACITY, MIN_RACK_CAPACITY } from "@/lib/game/placement";
import { SpriteImage } from "@/components/ui/SpriteImage";
import { SpriteFramesEditor } from "@/components/admin/SpriteFramesEditor";
import { parseFramesHint, withFramesHint } from "@/lib/pixel/sprite-sheet";

type TSection = "miners" | "generators" | "decor" | "racks";

const SECTIONS: { key: TSection; label: string; icon: typeof Cpu }[] = [
  { key: "miners", label: "Майнеры", icon: Cpu },
  { key: "generators", label: "Генераторы", icon: Zap },
  { key: "decor", label: "Декор", icon: Sparkles },
  { key: "racks", label: "Стеллажи", icon: Server },
];

const EMPTY_FORMS: Record<TSection, Record<string, string>> = {
  miners: { name: "", rarity: "common", number: "", powerWatts: "", ovkPerMinute: "", price: "", sprite: "" },
  generators: { name: "", powerWatts: "", price: "", sprite: "" },
  decor: { name: "", kind: "poster", price: "", bonus: "", sprite: "" },
  racks: { name: "", capacity: "6", price: "", sprite: "" },
};

function PxField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-label">{label}</span>
      {children}
    </label>
  );
}

const inputClass = "adm-input";

const FRAME_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

function FramesSelect({ value, onChange, disabled }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  return (
    <select
      className="adm-input adm-frames"
      value={value === null ? "" : String(value)}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      title="Сколько кадров в спрайт-листе"
      aria-label="Кадров в спрайт-листе"
    >
      <option value="">Кадры: авто</option>
      {FRAME_OPTIONS.map((n) => (
        <option key={n} value={n}>
          {n === 1 ? "1 кадр" : `${n} кадр.`}
        </option>
      ))}
    </select>
  );
}

function CatalogList({
  rows,
  empty,
  onDuplicate,
  onDelete,
  onFrames,
  onEditSprite,
  busyId,
}: {
  rows: IAdminCatalogRow[];
  empty: string;
  onDuplicate?: (row: IAdminCatalogRow) => void;
  onDelete?: (row: IAdminCatalogRow) => void;
  onFrames?: (row: IAdminCatalogRow, frames: number | null) => void;
  onEditSprite?: (row: IAdminCatalogRow) => void;
  busyId?: string | null;
}) {
  if (rows.length === 0) {
    return <p className="px-label p-3">{empty}</p>;
  }
  return (
    <ul className="adm-list">
      {rows.map((row) => (
        <li key={row.id} className={cn("adm-list-row", row.active === false && "adm-row-hidden")}>
          <div className="adm-list-icon">
            {row.image_url ? (
              <SpriteImage src={row.image_url} animate fallback={<PackagePlus className="w-4 h-4 text-[var(--px-muted)]" />} />
            ) : (
              <PackagePlus className="w-4 h-4 text-[var(--px-muted)]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold truncate text-[var(--px-text)]">
              {row.name}
              {row.active === false && <EyeOff className="w-3 h-3 inline ml-1 text-[var(--px-muted)]" aria-label="снят с продажи" />}
            </div>
            <div className="text-[10px] text-[var(--px-muted)] truncate">{row.detail}</div>
          </div>
          {onFrames && row.image_url && (
            <FramesSelect value={parseFramesHint(row.image_url)} disabled={busyId === row.id} onChange={(n) => onFrames(row, n)} />
          )}
          <span className="adm-price">{formatOVK(row.price)}</span>
          {onDuplicate && row.fields && (
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-ghost"
              onClick={() => onDuplicate(row)}
              title="Дублировать в форму как новую позицию"
            >
              <Copy className="w-3 h-3" />
            </button>
          )}
          {onEditSprite && (
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-ghost"
              onClick={() => onEditSprite(row)}
              title="Изменить спрайт и кадры анимации"
              aria-label={`Изменить спрайт ${row.name}`}
            >
              <Pencil className="w-3 h-3" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-danger"
              onClick={() => onDelete(row)}
              title="Удалить или снять с продажи"
              aria-label={`Удалить ${row.name}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AdminContentCreator() {
  const [section, setSection] = useState<TSection>("miners");
  const [deleting, setDeleting] = useState<{ kind: TSection; row: IAdminCatalogRow } | null>(null);
  const [forms, setForms] = useState(EMPTY_FORMS);
  const [catalog, setCatalog] = useState<IAdminCatalog | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [framesBusy, setFramesBusy] = useState<string | null>(null);
  const [spriteEdit, setSpriteEdit] = useState<{ kind: TSection; row: IAdminCatalogRow; value: string } | null>(null);
  const [spriteSaving, setSpriteSaving] = useState(false);

  const saveSpriteEdit = async () => {
    if (!spriteEdit || spriteSaving) return;
    setSpriteSaving(true);
    try {
      const res = await adminSetSprite(spriteEdit.kind, spriteEdit.row.id, spriteEdit.value);
      setResult({ ok: res.success, text: res.success ? `${spriteEdit.row.name}: ${res.message ?? ""}` : res.error ?? "Ошибка" });
      if (res.success) {
        setSpriteEdit(null);
        await loadCatalog();
      }
    } catch {
      setResult({ ok: false, text: "Не удалось сохранить спрайт" });
    } finally {
      setSpriteSaving(false);
    }
  };

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await getAdminCatalog());
    } catch {
      setResult({ ok: false, text: "Не удалось загрузить каталог" });
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const form = forms[section];
  const set = (field: string, value: string) => {
    setResult(null);
    setForms((prev) => ({ ...prev, [section]: { ...prev[section], [field]: value } }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setResult(null);
    try {
      let res: IAdminCreateResult;
      if (section === "miners") {
        res = await createMinerItem({
          name: form.name,
          rarity: form.rarity,
          number: form.number,
          powerWatts: form.powerWatts,
          ovkPerMinute: form.ovkPerMinute,
          price: form.price,
          sprite: form.sprite,
        });
      } else if (section === "generators") {
        res = await createGeneratorItem({
          name: form.name,
          powerWatts: form.powerWatts,
          price: form.price,
          sprite: form.sprite,
        });
      } else if (section === "decor") {
        res = await createDecorItem({
          name: form.name,
          kind: form.kind,
          price: form.price,
          bonus: form.bonus,
          sprite: form.sprite,
        });
      } else {
        res = await createRackItem({
          name: form.name,
          capacity: form.capacity,
          price: form.price,
          sprite: form.sprite,
        });
      }
      if (res.success) {
        setResult({ ok: true, text: res.message ?? "Сохранено" });
        setForms((prev) => ({ ...prev, [section]: EMPTY_FORMS[section] }));
        await loadCatalog();
      } else {
        setResult({ ok: false, text: res.error ?? "Ошибка сохранения" });
      }
    } catch {
      setResult({ ok: false, text: "Ошибка сети или сервера" });
    } finally {
      setSaving(false);
    }
  };

  const rows = catalog ? catalog[section] : [];
  const minerCheck =
    section === "miners"
      ? validateMinerDraft({
          name: forms.miners.name,
          rarity: forms.miners.rarity,
          number: forms.miners.number,
          powerWatts: forms.miners.powerWatts,
          ovkPerMinute: forms.miners.ovkPerMinute,
          price: forms.miners.price,
          sprite: forms.miners.sprite,
        })
      : null;
  const previewNumber = Number(forms.miners.number) || catalog?.nextMinerId || 101;
  const numberTaken =
    section === "miners" &&
    forms.miners.number.trim() !== "" &&
    rows.some((r) => r.id === String(Number(forms.miners.number)));
  const handleDuplicate = (row: IAdminCatalogRow) => {
    if (!row.fields) return;
    setResult({ ok: true, text: `Скопировано из #${row.id} — проверьте и нажмите «Создать»` });
    setForms((prev) => ({
      ...prev,
      miners: { ...EMPTY_FORMS.miners, ...row.fields, name: `${row.fields?.name ?? ""} II`.slice(0, 48), number: "" },
    }));
  };
  const active = SECTIONS.find((s) => s.key === section)!;

  return (
    <section className="px-panel mb-8">
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-purple-dk)" } as React.CSSProperties}>
            <PackagePlus className="w-4 h-4" />
          </span>
          <span className="px-title text-[10px]">Контент игры</span>
        </div>
        <span className="px-label hidden sm:inline">Сохраняется в Supabase и сразу появляется в магазине</span>
      </div>

      <div className="flex flex-wrap gap-1 p-2 border-b-[3px] border-[var(--px-outline)] bg-[var(--px-bg)]">
        {SECTIONS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            className={cn("px-tab", section === key && "px-tab-active")}
            onClick={() => {
              setSection(key);
              setResult(null);
            }}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-4 lg:border-r-[3px] border-[var(--px-outline)]">
          <div className="px-title text-[9px] flex items-center gap-2">
            <active.icon className="w-4 h-4" />
            Новый: {active.label.toLowerCase()}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <PxField label="Название">
              <input className={inputClass} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={48} required />
            </PxField>

            {section === "miners" && (
              <>
                <PxField label="Редкость">
                  <select className={inputClass} value={form.rarity} onChange={(e) => set("rarity", e.target.value)}>
                    {MINER_RARITIES.map((r) => (
                      <option key={r} value={r}>
                        {getRarityLabel(r as RarityClass)}
                      </option>
                    ))}
                  </select>
                </PxField>
                <PxField label={`Номер (пусто = #${catalog?.nextMinerId ?? "авто"})`}>
                  <input
                    className={inputClass}
                    type="number"
                    min={101}
                    step={1}
                    value={form.number}
                    onChange={(e) => set("number", e.target.value)}
                    placeholder={String(catalog?.nextMinerId ?? 101)}
                  />
                </PxField>
                <PxField label="Мощность, W">
                  <input className={inputClass} type="number" min={1} step={1} value={form.powerWatts} onChange={(e) => set("powerWatts", e.target.value)} required />
                </PxField>
                <PxField label="Доход, OVK/мин">
                  <input className={inputClass} type="number" min={0} step="any" value={form.ovkPerMinute} onChange={(e) => set("ovkPerMinute", e.target.value)} required />
                </PxField>
              </>
            )}

            {section === "generators" && (
              <PxField label="Мощность, W">
                <input className={inputClass} type="number" min={1} step={1} value={form.powerWatts} onChange={(e) => set("powerWatts", e.target.value)} required />
              </PxField>
            )}

            {section === "decor" && (
              <>
                <PxField label="Слот / тип размещения">
                  <select className={inputClass} value={form.kind} onChange={(e) => set("kind", e.target.value)}>
                    {DECOR_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {DECOR_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </PxField>
                <PxField label="Бонус дохода, % (0-10)">
                  <input className={inputClass} type="number" min={0} max={10} step="0.1" value={form.bonus} onChange={(e) => set("bonus", e.target.value)} placeholder="0" />
                </PxField>
              </>
            )}

            {section === "racks" && (
              <PxField label={`Вместимость (${MIN_RACK_CAPACITY}-${MAX_RACK_CAPACITY} майнеров)`}>
                <input
                  className={inputClass}
                  type="number"
                  min={MIN_RACK_CAPACITY}
                  max={MAX_RACK_CAPACITY}
                  step={1}
                  value={form.capacity}
                  onChange={(e) => set("capacity", e.target.value)}
                  required
                />
              </PxField>
            )}

            <PxField label="Цена, OVK">
              <input className={inputClass} type="number" min={0} step="any" value={form.price} onChange={(e) => set("price", e.target.value)} required />
            </PxField>
          </div>

          <SpriteFramesEditor value={form.sprite} onChange={(v) => set("sprite", v)} />

          {section === "miners" && (
            <div className="adm-miner-preview">
              <div className="adm-miner-preview-stage">
                <MinerVisual
                  minerId={previewNumber}
                  tier={rarityToTier((MINER_RARITIES as readonly string[]).includes(form.rarity) ? (form.rarity as TMinerRarity) : "common")}
                  rarity={form.rarity}
                  imageUrl={form.sprite || null}
                  isActive
                  size="lg"
                />
              </div>
              <div className="flex-1 min-w-0 text-[11px] flex flex-col gap-1">
                <span className="px-label">Предпросмотр #{previewNumber}</span>
                {minerCheck && !minerCheck.ok && <span className="text-[var(--px-yellow)]">{minerCheck.error}</span>}
                {numberTaken && <span className="text-[var(--px-red)]">Номер #{forms.miners.number} уже занят</span>}
                {minerCheck && minerCheck.ok && (
                  <>
                    <span className="text-[var(--px-green)]">
                      OK · {getRarityLabel(minerCheck.value.rarity as RarityClass)} · T{minerCheck.value.tier}
                    </span>
                    <span className="text-[var(--px-muted)]">
                      {formatOVKRate(minerCheck.value.ovk_per_minute)}/мин · {minerCheck.value.power_watts}W · окупаемость{" "}
                      {minerCheck.value.ovk_per_minute > 0 ? formatDuration(calculateROI(minerCheck.value.price_ovk, minerCheck.value.ovk_per_minute)) : "—"}
                    </span>
                    <span className="text-[var(--px-muted)]">
                      Буфер {formatOVKRate(minerCheck.value.ovk_per_minute * 500)} OVK · {(minerCheck.value.ovk_per_minute / Math.max(1, minerCheck.value.power_watts)).toFixed(6)} OVK/мин на W
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {result && (
            <div className={cn("px-panel p-3 text-xs", result.ok ? "text-[var(--px-green)]" : "text-[var(--px-red)]")} role={result.ok ? "status" : "alert"}>
              {result.text}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="gold" disabled={saving || numberTaken || (minerCheck !== null && !minerCheck.ok)}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackagePlus className="w-4 h-4" />}
              Создать
            </Button>
          </div>
        </form>

        <div className="flex flex-col min-w-0">
          <div className="px-3 py-2 px-label border-b-[3px] border-[var(--px-outline)] bg-[var(--px-panel-2)]">
            {section === "miners" ? "Добавленные майнеры (#101+)" : `Каталог: ${active.label.toLowerCase()}`}
          </div>
          {catalog?.error && <p className="p-3 text-[11px] text-[var(--px-yellow)]">{catalog.error}</p>}
          <CatalogList
            rows={rows}
            empty="Пока пусто"
            onDuplicate={section === "miners" ? handleDuplicate : undefined}
            onDelete={(row) => setDeleting({ kind: section, row })}
            busyId={framesBusy}
            onEditSprite={(row) => setSpriteEdit({ kind: section, row, value: row.image_url ?? "" })}
            onFrames={async (row, frames) => {
              setFramesBusy(row.id);
              try {
                const res = await adminSetSpriteFrames(section, row.id, frames);
                setResult({ ok: res.success, text: res.success ? `${row.name}: ${res.message ?? ""}` : res.error ?? "Ошибка" });
                if (res.success) await loadCatalog();
              } catch {
                setResult({ ok: false, text: "Не удалось сохранить кадры" });
              } finally {
                setFramesBusy(null);
              }
            }}
          />
          {spriteEdit && spriteEdit.kind === section && (
            <div className="adm-sprite-edit">
              <div className="text-xs font-bold text-[var(--px-text)] truncate">Спрайт: {spriteEdit.row.name}</div>
              <SpriteFramesEditor
                value={spriteEdit.value}
                onChange={(v) => setSpriteEdit((prev) => (prev ? { ...prev, value: v } : prev))}
              />
              <div className="flex gap-2">
                <Button type="button" size="sm" onClick={() => void saveSpriteEdit()} disabled={spriteSaving}>
                  {spriteSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : "Сохранить спрайт"}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setSpriteEdit(null)} disabled={spriteSaving}>
                  Отмена
                </Button>
              </div>
            </div>
          )}
          {deleting && (
            <CatalogDeleteDialog
              kind={deleting.kind}
              id={deleting.row.id}
              name={deleting.row.name}
              onClose={() => setDeleting(null)}
              onDone={(text) => {
                setDeleting(null);
                setResult({ ok: true, text });
                void loadCatalog();
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
