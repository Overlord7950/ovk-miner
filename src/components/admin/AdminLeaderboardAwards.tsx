"use client";

import { useCallback, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { adminAwardLeaderboard, adminListLeaderboardAwards, type IAdminAwardRow } from "@/actions/admin-growth";
import { WEEKLY_TOP_GEMS } from "@/lib/game/leaderboard";
import { formatOVK } from "@/lib/utils";

function defaultPeriod(): string {
  const d = new Date();
  return `manual-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function AdminLeaderboardAwards() {
  const [period, setPeriod] = useState(defaultPeriod);
  const [gems, setGems] = useState<string[]>(WEEKLY_TOP_GEMS.map(String));
  const [ovk, setOvk] = useState<string[]>(Array.from({ length: 10 }, () => "0"));
  const [rows, setRows] = useState<IAdminAwardRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await adminListLeaderboardAwards();
    setRows(res.rows);
    if (res.error) setNote({ ok: false, text: res.error });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (busy) return;
    if (!window.confirm(`Выдать призы топ-10 за период «${period}»? Повторно за этот период выдать нельзя.`)) return;
    setBusy(true);
    setNote(null);
    const res = await adminAwardLeaderboard({ period, gems: gems.map(Number), ovk: ovk.map(Number) });
    setNote({ ok: res.success, text: res.success ? res.message ?? "Готово" : res.error ?? "Ошибка" });
    setBusy(false);
    if (res.success) await load();
  };

  return (
    <section className="px-panel p-3 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Trophy className="w-4 h-4 text-px-yellow" />
        <h2 className="px-title text-[10px]">Призы топ-10 лидерборда</h2>
      </div>
      <p className="text-xs text-px-muted">
        Еженедельные призы выдаются автоматически при первом открытии рейтинга после начала недели. Здесь можно выдать сезонные
        или внеочередные призы вручную.
      </p>
      <label className="flex flex-col gap-1">
        <span className="px-label">Период (уникальный ключ)</span>
        <input className="dn-input" value={period} onChange={(e) => setPeriod(e.target.value)} />
      </label>
      <div className="adm-award-grid">
        <span className="px-label">Место</span>
        <span className="px-label">Gems</span>
        <span className="px-label">OVK</span>
        {gems.map((g, i) => (
          <div key={i} className="contents">
            <span className="font-pixel text-[9px] text-px-yellow">#{i + 1}</span>
            <input
              className="dn-input"
              inputMode="numeric"
              value={g}
              onChange={(e) => setGems((prev) => prev.map((v, j) => (j === i ? e.target.value.replace(/[^0-9]/g, "") : v)))}
            />
            <input
              className="dn-input"
              inputMode="numeric"
              value={ovk[i]}
              onChange={(e) => setOvk((prev) => prev.map((v, j) => (j === i ? e.target.value.replace(/[^0-9]/g, "") : v)))}
            />
          </div>
        ))}
      </div>
      <button type="button" className="px-btn px-btn-gold px-btn-md" disabled={busy} onClick={() => void submit()}>
        {busy ? "…" : "Выдать призы топ-10"}
      </button>
      {note && <p className={note.ok ? "text-xs text-px-green" : "text-xs text-px-red"}>{note.text}</p>}

      <h3 className="px-title text-[9px] mt-2">История выдачи</h3>
      {rows.length === 0 && <p className="text-xs text-px-muted">Пока призы не выдавались</p>}
      <div className="flex flex-col gap-1">
        {rows.map((r) => (
          <div key={`${r.period}-${r.rank}`} className="mk-row text-xs">
            <span className="font-pixel text-[9px] text-px-yellow">#{r.rank}</span>
            <span className="flex-1 min-w-0 truncate text-px-text">{r.username}</span>
            <span className="text-px-cyan">{r.gems} Gems</span>
            {r.ovk > 0 && <span className="text-px-yellow">{formatOVK(r.ovk)} OVK</span>}
            <span className="px-label hidden sm:inline">{r.period}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
