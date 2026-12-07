"use client";

import { AlertTriangle, Coins, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatOVK } from "@/lib/utils";

interface MinerSellConfirmProps {
  minerName: string;
  amount: number;
  isSelling: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function MinerSellConfirm({ minerName, amount, isSelling, error, onConfirm, onCancel }: MinerSellConfirmProps) {
  return (
    <div className="miner-sell-confirm" role="alertdialog" aria-label={`Продать ${minerName}`}>
      <div className="miner-sell-title">Продать «{minerName}»?</div>
      <div className="miner-sell-amount">
        <Coins className="w-4 h-4" />+{formatOVK(amount)} OVK
      </div>
      <p className="miner-sell-warn">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        Экземпляр будет удалён навсегда. Возврат — 50% цены.
      </p>
      {error && (
        <p className="miner-sell-error" role="alert">
          {error}
        </p>
      )}
      <div className="miner-sell-buttons">
        <Button size="sm" variant="danger" onClick={onConfirm} disabled={isSelling} className="flex items-center justify-center gap-1">
          {isSelling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
          Подтвердить
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel} disabled={isSelling}>
          Отмена
        </Button>
      </div>
    </div>
  );
}
