"use client";

import { useState } from "react";
import { Crown, Gift, Loader2, RotateCcw, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { adminGrantMiner, adminResetBuffers, adminSetProgress, adminSetSystems, type IAdminToolResult } from "@/actions/admin-tools";

interface AdminPlayerToolsProps {
  playerId: string;
  level?: number | null;
  exp?: number | null;
  parts?: number | null;
  prestige?: number | null;
  cooling?: number | null;
  onChanged?: () => void;
}

export function AdminPlayerTools({ playerId, level, exp, parts, prestige, cooling, onChanged }: AdminPlayerToolsProps) {
  const [partsDraft, setPartsDraft] = useState(String(parts ?? 0));
  const [prestigeDraft, setPrestigeDraft] = useState(String(prestige ?? 0));
  const [coolingDraft, setCoolingDraft] = useState(String(cooling ?? 0));
  const [levelDraft, setLevelDraft] = useState(String(level ?? 1));
  const [expDraft, setExpDraft] = useState(String(exp ?? 0));
  const [minerId, setMinerId] = useState("1");
  const [count, setCount] = useState("1");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const run = async (key: string, action: () => Promise<IAdminToolResult>) => {
    setBusy(key);
    setError("");
    setMessage("");
    const result = await action();
    setBusy(null);
    if (!result.success) {
      setError(result.error ?? "Ошибка");
      return;
    }
    setMessage(result.message ?? "Готово");
    onChanged?.();
  };

  return (
    <div className="border-t border-gray-700 pt-4 space-y-3">
      <div className="text-xs text-gray-500 uppercase">Инструменты игрока</div>

      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
        <label className="text-xs text-gray-400">
          Уровень
          <input
            value={levelDraft}
            onChange={(e) => setLevelDraft(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <label className="text-xs text-gray-400">
          EXP
          <input
            value={expDraft}
            onChange={(e) => setExpDraft(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <Button
          size="sm"
          disabled={busy !== null}
          onClick={() => void run("progress", () => adminSetProgress(playerId, Number(levelDraft), Number(expDraft)))}
          className="flex items-center gap-1"
        >
          {busy === "progress" ? <Loader2 className="w-3 h-3 animate-spin" /> : <TrendingUp className="w-3 h-3" />}
        </Button>
      </div>

      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
        <label className="text-xs text-gray-400">
          Майнер №
          <input
            value={minerId}
            onChange={(e) => setMinerId(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <label className="text-xs text-gray-400">
          Кол-во
          <input
            value={count}
            onChange={(e) => setCount(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <Button
          size="sm"
          disabled={busy !== null}
          onClick={() => void run("grant", () => adminGrantMiner(playerId, Number(minerId), Number(count)))}
          className="flex items-center gap-1"
        >
          {busy === "grant" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Gift className="w-3 h-3" />}
        </Button>
      </div>

      <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
        <label className="text-xs text-gray-400">
          Детали
          <input
            value={partsDraft}
            onChange={(e) => setPartsDraft(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <label className="text-xs text-gray-400">
          Престиж 0–10
          <input
            value={prestigeDraft}
            onChange={(e) => setPrestigeDraft(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <label className="text-xs text-gray-400">
          Кулеры 0–5
          <input
            value={coolingDraft}
            onChange={(e) => setCoolingDraft(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <Button
          size="sm"
          disabled={busy !== null}
          onClick={() =>
            void run("systems", () =>
              adminSetSystems(
                playerId,
                partsDraft.trim() === "" ? null : Number(partsDraft),
                prestigeDraft.trim() === "" ? null : Number(prestigeDraft),
                coolingDraft.trim() === "" ? null : Number(coolingDraft)
              )
            )
          }
          className="flex items-center gap-1"
        >
          {busy === "systems" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crown className="w-3 h-3" />}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={busy !== null}
          onClick={() => void run("credit", () => adminResetBuffers(playerId, true))}
          className="flex items-center justify-center gap-1"
        >
          {busy === "credit" ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
          Буферы → баланс
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={busy !== null}
          onClick={() => {
            if (window.confirm("Обнулить буферы без зачисления?")) void run("wipe", () => adminResetBuffers(playerId, false));
          }}
          className="flex items-center justify-center gap-1"
        >
          {busy === "wipe" ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
          Обнулить буферы
        </Button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
      {message && <p className="text-xs text-green-400">{message}</p>}
    </div>
  );
}
