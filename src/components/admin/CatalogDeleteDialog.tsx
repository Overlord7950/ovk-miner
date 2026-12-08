"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, EyeOff, Loader2, Trash2, X } from "lucide-react";
import {
  adminDeleteCatalogItem,
  adminSetCatalogActive,
  getCatalogUsage,
  type ICatalogUsage,
} from "@/actions/admin-tools";
import type { TCatalogKind } from "@/lib/admin/tools";

const KIND_LABELS: Record<TCatalogKind, string> = {
  miners: "Майнер",
  generators: "Генератор",
  decor: "Декор",
  racks: "Стеллаж",
};

interface CatalogDeleteDialogProps {
  kind: TCatalogKind;
  id: string;
  name?: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function CatalogDeleteDialog({ kind, id, name, onClose, onDone }: CatalogDeleteDialogProps) {
  const [usage, setUsage] = useState<ICatalogUsage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<"hide" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [confirmText, setConfirmText] = useState("");

  useEffect(() => {
    let alive = true;
    void getCatalogUsage(kind, id)
      .then((res) => {
        if (!alive) return;
        if (res.data) setUsage(res.data);
        else setLoadError(res.error ?? "Не удалось проверить позицию");
      })
      .catch(() => alive && setLoadError("Ошибка соединения"));
    return () => {
      alive = false;
    };
  }, [kind, id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const title = usage?.name || name || "";
  const label = kind === "decor" ? `ключ ${id}` : `#${id}`;
  const inUse = (usage?.items ?? 0) > 0;
  const needsTyping = inUse;
  const typed = confirmText.trim() === id;

  const run = async (action: "hide" | "delete") => {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      const result =
        action === "hide" ? await adminSetCatalogActive(kind, id, false) : await adminDeleteCatalogItem(kind, id, inUse);
      if (!result.success) {
        setError(result.error ?? "Ошибка");
        return;
      }
      onDone(result.message ?? "Готово");
    } catch {
      setError("Ошибка соединения");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="px-modal-backdrop" onClick={() => !busy && onClose()} role="dialog" aria-modal="true" aria-label="Удаление позиции">
      <div className="px-panel px-modal cdel" onClick={(e) => e.stopPropagation()}>
        <div className="px-panel-head">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-icon" style={{ "--px-icon": "var(--px-red-dk)" } as React.CSSProperties}>
              <Trash2 className="w-4 h-4" />
            </span>
            <span className="px-title text-[10px] truncate">Удалить позицию?</span>
          </div>
          <button type="button" className="px-btn px-btn-ghost px-btn-icon" onClick={onClose} disabled={!!busy} aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-sm">
          <div className="cdel-target">
            <span className="cdel-kind">{KIND_LABELS[kind]}</span>
            <span className="cdel-name">{title || "без названия"}</span>
            <span className="cdel-id">{label}</span>
          </div>

          {!usage && !loadError && (
            <p className="flex items-center gap-2 text-xs text-[var(--px-muted)]">
              <Loader2 className="w-3 h-3 animate-spin" /> Проверяю, есть ли позиция у игроков…
            </p>
          )}
          {loadError && <p className="text-xs text-[var(--px-red)]">{loadError}</p>}

          {usage && (
            <>
              <p className="text-xs text-[var(--px-muted)]">
                {inUse
                  ? `Используется: игроков ${usage.players}, всего ${usage.items} шт.${
                      usage.placed > 0 ? `, ${kind === "decor" ? "надето" : "установлено"} ${usage.placed}` : ""
                    }.`
                  : "Ни у одного игрока этой позиции нет — её можно удалить без последствий."}
                {!usage.active && " Сейчас снята с продажи."}
              </p>

              {usage.policy.reason && (
                <p className="cdel-warn">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  {usage.policy.reason}
                </p>
              )}

              {usage.policy.canDelete && inUse && (
                <div className="cdel-warn cdel-warn-red">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>
                    {kind === "racks"
                      ? "Удаление с очисткой: у игроков стеллаж станет стандартным с той же вместимостью, майнеры останутся на местах."
                      : `Удаление с очисткой: позиция исчезнет у всех владельцев, накопленные буферы сохранятся, каждому вернётся цена каталога (${usage.price} OVK за шт., всего ${usage.price * usage.items} OVK).`}{" "}
                    Безопаснее снять с продажи.
                  </span>
                </div>
              )}

              {usage.policy.canDelete && needsTyping && (
                <label className="block text-xs text-[var(--px-muted)]">
                  Для удаления введите «{id}»
                  <input
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white"
                    autoComplete="off"
                  />
                </label>
              )}
            </>
          )}

          {error && <p className="text-xs text-[var(--px-red)]" role="alert">{error}</p>}

          <div className="flex flex-col gap-2">
            {usage?.policy.canHide && usage.active && (
              <button
                type="button"
                className="px-btn px-btn-secondary px-btn-md w-full"
                disabled={!!busy}
                onClick={() => void run("hide")}
              >
                {busy === "hide" ? <Loader2 className="w-4 h-4 animate-spin" /> : <EyeOff className="w-4 h-4" />}
                Снять с продажи{inUse ? " (рекомендуется)" : ""}
              </button>
            )}
            {usage?.policy.canDelete && (
              <button
                type="button"
                className="px-btn px-btn-danger px-btn-md w-full"
                disabled={!!busy || (needsTyping && !typed)}
                onClick={() => void run("delete")}
              >
                {busy === "delete" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {inUse ? "Удалить у всех и из каталога" : "Удалить навсегда"}
              </button>
            )}
            <button type="button" className="px-btn px-btn-ghost px-btn-md w-full" onClick={onClose} disabled={!!busy}>
              Отмена
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
