"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { adminListSecurityEvents, type ISecurityEventRow } from "@/actions/admin-tools";

export function AdminSecurityLog() {
  const [rows, setRows] = useState<ISecurityEventRow[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminListSecurityEvents(50);
      if (!res) {
        setError("Нет доступа");
        return;
      }
      setRows(res.rows);
      setError(res.error ?? "");
    } catch {
      setError("Ошибка соединения");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="px-panel mb-8">
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-red-dk)" } as React.CSSProperties}>
            <ShieldAlert className="w-4 h-4" />
          </span>
          <span className="px-title text-[10px]">Журнал подозрительных действий</span>
        </div>
        <button type="button" className="px-btn px-btn-sm px-btn-ghost" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
        </button>
      </div>
      {error && <p className="p-3 text-[11px] text-[var(--px-yellow)]">{error}</p>}
      {rows && rows.length === 0 && !error && <p className="p-3 px-label">Событий нет</p>}
      {rows && rows.length > 0 && (
        <ul className="adm-list max-h-[320px] overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id} className="adm-list-row">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-[var(--px-red)]">{r.kind}</div>
                <div className="text-[10px] text-[var(--px-muted)] truncate" title={r.detail}>
                  {r.userId ?? "—"} · {r.detail}
                </div>
              </div>
              <span className="text-[10px] text-[var(--px-muted)] whitespace-nowrap">
                {new Date(r.createdAt).toLocaleString("ru-RU")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
