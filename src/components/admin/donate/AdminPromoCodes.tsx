"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw, Save, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  adminListPackages,
  adminListPromoActivations,
  adminListPromos,
  adminSavePromo,
  adminTogglePromo,
  type IAdminPromoActivation,
} from "@/actions/admin-donate";
import {
  PROMO_REWARD_KINDS,
  promoGrantParts,
  promoRewardKind,
  toLocalInputValue,
  type IDonatePackage,
  type IPromoCode,
  type TPromoRewardKind,
} from "@/lib/donate/catalog";
import { cn } from "@/lib/utils";
import { useAdminFeedback } from "./useAdminFeedback";

interface IPromoForm {
  code: string;
  title: string;
  kind: TPromoRewardKind;
  amount: string;
  package_id: string;
  max_activations: string;
  expires_at: string;
  is_active: boolean;
}

const EMPTY_FORM: IPromoForm = {
  code: "",
  title: "",
  kind: "gems",
  amount: "100",
  package_id: "",
  max_activations: "100",
  expires_at: "",
  is_active: true,
};

function randomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "OVK-";
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function promoAmount(p: IPromoCode, kind: TPromoRewardKind): string {
  if (kind === "gems") return String(p.gems);
  if (kind === "vip") return String(p.vip_days);
  if (kind === "ovk") return String(p.ovk);
  return "0";
}

export function AdminPromoCodes() {
  const [promos, setPromos] = useState<IPromoCode[]>([]);
  const [packages, setPackages] = useState<IDonatePackage[]>([]);
  const [form, setForm] = useState<IPromoForm>(EMPTY_FORM);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<IAdminPromoActivation[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyCode, setHistoryCode] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { busy, run, Feedback } = useAdminFeedback();

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([adminListPromos(), adminListPackages()]);
    if (c) {
      setPromos(c.rows);
      setLoadError(c.error ?? "");
    }
    if (p) setPackages(p.rows);
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    const res = await adminListPromoActivations({ code: historyCode, page: historyPage });
    setHistoryLoading(false);
    if (!res) return;
    setHistory(res.rows);
    setHistoryTotal(res.total);
  }, [historyCode, historyPage]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const kindInfo = PROMO_REWARD_KINDS.find((k) => k.kind === form.kind) ?? PROMO_REWARD_KINDS[0];
  const packageTitle = (id: number | null) => packages.find((p) => p.id === id)?.title ?? (id ? `Набор #${id}` : null);
  const historyPages = Math.max(1, Math.ceil(historyTotal / 25));

  const save = () =>
    void run(
      () =>
        adminSavePromo({
          code: form.code,
          title: form.title,
          kind: form.kind,
          amount: Number(form.amount.replace(",", ".")),
          package_id: form.package_id ? Number(form.package_id) : null,
          max_activations: Number(form.max_activations) || null,
          expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
          is_active: form.is_active,
        }),
      async () => {
        setForm(EMPTY_FORM);
        setEditing(false);
        await load();
        await loadHistory();
      }
    );

  return (
    <div className="space-y-6">
      <Feedback />
      {loadError && <div className="p-3 border border-red-500/30 text-red-400 text-sm">{loadError}</div>}

      <div className="adm-promo-builder">
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-sm text-gray-200 font-medium mr-auto">
            {editing ? `Редактирование ${form.code}` : "Конструктор промокода"}
          </h3>
          {editing && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setForm(EMPTY_FORM);
                setEditing(false);
              }}
            >
              <Plus className="w-3 h-3" /> Новый
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-gray-400">
          <label>
            Код
            <div className="flex gap-1 mt-1">
              <input
                className="adm-field uppercase font-mono"
                value={form.code}
                disabled={editing}
                maxLength={32}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })}
                placeholder="SUMMER2026"
              />
              {!editing && (
                <button type="button" className="adm-icon-btn" title="Сгенерировать код" onClick={() => setForm({ ...form, code: randomCode() })}>
                  <Shuffle className="w-3 h-3" />
                </button>
              )}
            </div>
          </label>
          <label className="col-span-1 md:col-span-3">
            Название (видно в истории)
            <input
              className="adm-field mt-1"
              value={form.title}
              maxLength={60}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Летняя раздача Gems"
            />
          </label>

          <div className="col-span-2 md:col-span-4">
            Тип награды
            <div className="flex flex-wrap gap-2 mt-1">
              {PROMO_REWARD_KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  className={cn("adm-kind-btn", form.kind === k.kind && "adm-kind-btn-on")}
                  onClick={() =>
                    setForm({
                      ...form,
                      kind: k.kind,
                      amount: k.defaultAmount > 0 ? String(k.defaultAmount) : form.amount,
                      package_id: k.kind === "package" ? form.package_id || String(packages[0]?.id ?? "") : "",
                    })
                  }
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          {kindInfo.amountLabel && (
            <label>
              {kindInfo.amountLabel}
              <input
                className="adm-field mt-1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                inputMode="decimal"
              />
            </label>
          )}
          {form.kind === "season_pass" && (
            <div className="col-span-2 md:col-span-1 text-[11px] text-gray-400 self-end">
              Откроет VIP-дорожку активного сезона. Без активного сезона код не активируется.
            </div>
          )}
          {form.kind === "package" && (
            <label className="col-span-2 md:col-span-1">
              Набор
              <select className="adm-field mt-1" value={form.package_id} onChange={(e) => setForm({ ...form, package_id: e.target.value })}>
                <option value="">— выберите —</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Лимит активаций (0 = ∞)
            <input
              className="adm-field mt-1"
              value={form.max_activations}
              onChange={(e) => setForm({ ...form, max_activations: e.target.value })}
              inputMode="numeric"
            />
          </label>
          <label>
            Действует до (пусто = бессрочно)
            <input
              type="datetime-local"
              className="adm-field mt-1"
              value={form.expires_at}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Активен
          </label>
        </div>

        <div className="flex justify-end mt-3">
          <Button size="sm" disabled={busy || form.code.length < 3} onClick={save}>
            <Save className="w-3 h-3" /> {editing ? "Сохранить изменения" : "Создать промокод"}
          </Button>
        </div>
      </div>

      <div>
        <h3 className="text-sm text-gray-300 font-medium mb-2">Промокоды ({promos.length})</h3>
        <div className="overflow-x-auto">
          <table className="adm-donate-table">
            <thead>
              <tr>
                <th>Код</th>
                <th>Название</th>
                <th>Награда</th>
                <th>Активации</th>
                <th>До</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => {
                const expired = p.expires_at !== null && Date.parse(p.expires_at) <= Date.now();
                const exhausted = p.max_activations !== null && p.activations >= p.max_activations;
                return (
                  <tr key={p.code}>
                    <td className="text-white font-mono">{p.code}</td>
                    <td>{p.title || "—"}</td>
                    <td>
                      {promoGrantParts({
                        gems: p.gems,
                        ovk: p.ovk,
                        vip_days: p.vip_days,
                        season_pass: p.season_pass,
                        package_title: packageTitle(p.package_id),
                      }).join(" · ") || "—"}
                    </td>
                    <td>
                      {p.activations} / {p.max_activations ?? "∞"}
                    </td>
                    <td className={expired ? "text-red-400" : undefined}>
                      {p.expires_at ? new Date(p.expires_at).toLocaleString("ru-RU") : "бессрочно"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={p.is_active && !expired && !exhausted ? "adm-status adm-status-paid" : "adm-status adm-status-canceled"}
                        disabled={busy}
                        title={expired ? "Срок истёк" : exhausted ? "Лимит исчерпан" : undefined}
                        onClick={() => void run(() => adminTogglePromo(p.code, !p.is_active), load)}
                      >
                        {!p.is_active ? "Выключен" : expired ? "Истёк" : exhausted ? "Исчерпан" : "Активен"}
                      </button>
                    </td>
                    <td className="flex gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const kind = promoRewardKind(p);
                          setEditing(true);
                          setForm({
                            code: p.code,
                            title: p.title,
                            kind,
                            amount: promoAmount(p, kind),
                            package_id: p.package_id ? String(p.package_id) : "",
                            max_activations: String(p.max_activations ?? 0),
                            expires_at: toLocalInputValue(p.expires_at),
                            is_active: p.is_active,
                          });
                        }}
                      >
                        Изменить
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setHistoryPage(1);
                          setHistoryCode(p.code);
                        }}
                      >
                        История
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {promos.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-gray-500 py-4">
                    Промокодов нет
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="text-sm text-gray-300 font-medium mr-auto">
            История активаций ({historyTotal}){historyCode ? ` · ${historyCode}` : ""}
          </h3>
          <input
            className="adm-field !w-44 uppercase font-mono"
            value={historyCode}
            onChange={(e) => {
              setHistoryPage(1);
              setHistoryCode(e.target.value.toUpperCase());
            }}
            placeholder="Фильтр по коду"
          />
          {historyCode && (
            <Button size="sm" variant="secondary" onClick={() => setHistoryCode("")}>
              Все
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => void loadHistory()} aria-label="Обновить">
            {historyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="adm-donate-table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Игрок</th>
                <th>Код</th>
                <th>Начислено</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={`${h.code}-${h.user_id}`}>
                  <td>{new Date(h.activated_at).toLocaleString("ru-RU")}</td>
                  <td title={h.user_id}>{h.username ?? h.user_id.slice(0, 8)}</td>
                  <td className="font-mono text-white">{h.code}</td>
                  <td>{h.grant ? promoGrantParts(h.grant).join(" · ") || "—" : "—"}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-gray-500 py-4">
                    Активаций пока нет
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {historyPages > 1 && (
          <div className="flex items-center justify-end gap-2 mt-2 text-xs text-gray-400">
            <Button size="sm" variant="secondary" disabled={historyPage <= 1} onClick={() => setHistoryPage(historyPage - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            {historyPage} / {historyPages}
            <Button size="sm" variant="secondary" disabled={historyPage >= historyPages} onClick={() => setHistoryPage(historyPage + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
