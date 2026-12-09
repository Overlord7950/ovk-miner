"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatMoney,
  packagePrice,
  type IDonatePackage,
  type IPaymentProvider,
  type TPaymentProviderId,
} from "@/lib/donate/catalog";

interface PaymentModalProps {
  pkg: IDonatePackage;
  providers: IPaymentProvider[];
  priceOverride?: { uzs: number; usd: number } | null;
  onClose: () => void;
  onPaid: (message: string) => void;
}

const LOGO_TEXT: Record<TPaymentProviderId, string> = {
  payme: "PAY",
  click: "CLK",
  uzum: "UZM",
  visa_mc: "CARD",
};

export function PaymentModal({ pkg, providers, priceOverride, onClose, onPaid }: PaymentModalProps) {
  const [busy, setBusy] = useState<TPaymentProviderId | null>(null);
  const [error, setError] = useState("");

  const priceFor = (p: IPaymentProvider) => {
    if (priceOverride) return p.currency === "UZS" ? priceOverride.uzs : priceOverride.usd;
    return packagePrice(pkg, p.currency);
  };

  const pay = async (provider: IPaymentProvider) => {
    setBusy(provider.id);
    setError("");
    try {
      const res = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkg.id, provider: provider.id }),
      });
      const json = (await res.json().catch(() => null)) as
        | { success: boolean; error?: string; status?: string; redirectUrl?: string; testMode?: boolean }
        | null;
      if (!res.ok || !json?.success) {
        setError(json?.error ?? "Не удалось создать платёж");
        return;
      }
      if (json.status === "paid") {
        onPaid(json.testMode ? "Тестовая оплата прошла — награда начислена" : "Оплата прошла — награда начислена");
        return;
      }
      if (json.redirectUrl) {
        window.location.href = json.redirectUrl;
        return;
      }
      setError("Шлюз не вернул ссылку на оплату");
    } catch {
      setError("Ошибка соединения");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="px-modal-backdrop" onClick={() => !busy && onClose()} role="dialog" aria-modal="true" aria-label="Выбор способа оплаты">
      <div className="px-modal pay-modal px-panel p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="px-label">Оплата</div>
            <h2 className="px-title text-[10px] mt-1">{pkg.title}</h2>
          </div>
          <button type="button" className="px-btn px-btn-ghost px-btn-icon" onClick={onClose} disabled={busy !== null} aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>

        {providers.length === 0 ? (
          <div className="dn-note dn-note-err">Нет доступных способов оплаты</div>
        ) : (
          <div className="pay-list">
            {providers.map((p) => {
              const price = priceFor(p);
              const unavailable = !(price > 0) || price < p.min_amount;
              return (
                <button key={p.id} type="button" className="pay-option" disabled={busy !== null || unavailable} onClick={() => void pay(p)}>
                  <span className={cn("pay-logo", `pay-logo-${p.id}`)}>{LOGO_TEXT[p.id]}</span>
                  <span className="pay-name">{p.name}</span>
                  {busy === p.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span className="pay-sum">{unavailable ? "—" : formatMoney(price, p.currency)}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {error && <div className="dn-note dn-note-err mt-3 mb-0">{error}</div>}
        <p className="text-[11px] text-dark-muted mt-3 leading-snug">
          После оплаты вы вернётесь в игру, а награда начислится автоматически после подтверждения платежа.
        </p>
      </div>
    </div>
  );
}
