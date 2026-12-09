"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle, ChevronLeft, ChevronRight, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  adminCancelOrder,
  adminConfirmOrder,
  adminGetProviders,
  adminListOrders,
  adminUpdateProvider,
  type IAdminOrderRow,
} from "@/actions/admin-donate";
import {
  ORDER_STATUSES,
  PAYMENT_PROVIDER_IDS,
  PROVIDER_LABELS,
  STATUS_LABELS,
  formatMoney,
  type IPaymentProvider,
  type TOrderStatus,
  type TPaymentProviderId,
} from "@/lib/donate/catalog";
import { useAdminFeedback } from "./useAdminFeedback";

export function AdminPayments() {
  const [providers, setProviders] = useState<IPaymentProvider[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [orders, setOrders] = useState<IAdminOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TOrderStatus | "">("");
  const [provider, setProvider] = useState<TPaymentProviderId | "">("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const { busy, run, Feedback } = useAdminFeedback();

  const loadProviders = useCallback(async () => {
    const res = await adminGetProviders();
    if (!res) return;
    setProviders(res.rows);
    setDrafts(Object.fromEntries(res.rows.map((p) => [p.id, String(p.min_amount)])));
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const res = await adminListOrders({ status, provider, search: query, page });
    setLoading(false);
    if (!res) return;
    setOrders(res.rows);
    setTotal(res.total);
  }, [status, provider, query, page]);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const pages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-6">
      <Feedback />
      <div>
        <h3 className="text-sm text-gray-300 font-medium mb-2">Платёжные шлюзы</h3>
        <div className="overflow-x-auto">
          <table className="adm-donate-table">
            <thead>
              <tr>
                <th>Шлюз</th>
                <th>Валюта</th>
                <th>Мин. сумма</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.id}>
                  <td className="text-white">{p.name}</td>
                  <td>{p.currency}</td>
                  <td>
                    <input
                      className="adm-field adm-field-sm"
                      value={drafts[p.id] ?? ""}
                      onChange={(e) => setDrafts({ ...drafts, [p.id]: e.target.value })}
                      inputMode="decimal"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={p.is_enabled ? "adm-status adm-status-paid" : "adm-status adm-status-canceled"}
                      disabled={busy}
                      onClick={() => void run(() => adminUpdateProvider(p.id, { is_enabled: !p.is_enabled }), loadProviders)}
                    >
                      {p.is_enabled ? "Включён" : "Выключен"}
                    </button>
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(() => adminUpdateProvider(p.id, { min_amount: Number(drafts[p.id]) }), loadProviders)}
                    >
                      Сохранить
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <h3 className="text-sm text-gray-300 font-medium mr-auto">Заказы ({total})</h3>
          <select className="adm-field !w-auto" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value as TOrderStatus | ""); }}>
            <option value="">Все статусы</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
          <select className="adm-field !w-auto" value={provider} onChange={(e) => { setPage(1); setProvider(e.target.value as TPaymentProviderId | ""); }}>
            <option value="">Все шлюзы</option>
            {PAYMENT_PROVIDER_IDS.map((p) => (
              <option key={p} value={p}>{PROVIDER_LABELS[p]}</option>
            ))}
          </select>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery(search.trim());
            }}
          >
            <input className="adm-field !w-56" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="№ заказа, UUID, tx id" />
            <Button size="sm" type="submit" variant="secondary">Найти</Button>
          </form>
          <Button size="sm" variant="secondary" onClick={() => void loadOrders()} aria-label="Обновить">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="adm-donate-table">
            <thead>
              <tr>
                <th>№</th>
                <th>Дата</th>
                <th>Игрок</th>
                <th>Пакет</th>
                <th>Шлюз</th>
                <th>Сумма</th>
                <th>Статус</th>
                <th>Tx</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="text-white">{o.order_no}</td>
                  <td>{new Date(o.created_at).toLocaleString("ru-RU")}</td>
                  <td title={o.user_id}>{o.username ?? o.user_id.slice(0, 8)}</td>
                  <td>{o.package_title ?? o.package_id}</td>
                  <td>{PROVIDER_LABELS[o.provider]}</td>
                  <td className="text-amber-400">{formatMoney(o.amount, o.currency)}</td>
                  <td>
                    <span className={`adm-status adm-status-${o.status}`}>{STATUS_LABELS[o.status]}</span>
                  </td>
                  <td className="font-mono text-[10px] max-w-[140px] overflow-hidden text-ellipsis" title={o.provider_tx_id ?? ""}>
                    {o.provider_tx_id ?? "—"}
                  </td>
                  <td className="flex gap-1">
                    {o.status !== "paid" && (
                      <button
                        type="button"
                        className="p-1 text-green-400 hover:text-green-300"
                        title="Подтвердить оплату вручную"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Подтвердить оплату заказа №${o.order_no} и начислить награду?`)) {
                            void run(() => adminConfirmOrder(o.id), loadOrders);
                          }
                        }}
                      >
                        <CheckCircle className="w-4 h-4" />
                      </button>
                    )}
                    {o.status !== "canceled" && (
                      <button
                        type="button"
                        className="p-1 text-red-400 hover:text-red-300"
                        title={o.status === "paid" ? "Отменить и списать награду" : "Отменить заказ"}
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Отменить заказ №${o.order_no}?${o.status === "paid" ? " Награда будет списана." : ""}`)) {
                            void run(() => adminCancelOrder(o.id), loadOrders);
                          }
                        }}
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center text-gray-500 py-6">
                    Заказов нет
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 mt-2 text-xs text-gray-400">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            {page} / {pages}
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
