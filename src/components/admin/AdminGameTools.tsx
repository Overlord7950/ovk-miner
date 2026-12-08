"use client";

import { useCallback, useEffect, useState } from "react";
import { Cpu, Eye, EyeOff, Loader2, Save, Search, Server, Settings2, Sparkles, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { CatalogDeleteDialog } from "@/components/admin/CatalogDeleteDialog";
import {
  adminSetCatalogActive,
  deleteGameSetting,
  getGameSettings,
  listCatalogForEdit,
  saveGameSetting,
  updateCatalogItem,
  type ICatalogEditRow,
  type IGameSettingRow,
} from "@/actions/admin-tools";
import { CATALOG_FIELDS, PROTECTED_SETTING_KEYS, getCatalogDeletePolicy, type TCatalogKind } from "@/lib/admin/tools";

const KINDS: { key: TCatalogKind; label: string; icon: typeof Cpu }[] = [
  { key: "miners", label: "Майнеры", icon: Cpu },
  { key: "generators", label: "Генераторы", icon: Zap },
  { key: "decor", label: "Декор", icon: Sparkles },
  { key: "racks", label: "Стеллажи", icon: Server },
];

function Notice({ error, message }: { error: string; message: string }) {
  if (error) return <p className="text-xs text-red-400">{error}</p>;
  if (message) return <p className="text-xs text-green-400">{message}</p>;
  return null;
}

function GameSettingsEditor() {
  const [rows, setRows] = useState<IGameSettingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getGameSettings();
    setLoading(false);
    if (!result) {
      setError("Нет доступа");
      return;
    }
    setRows(result.rows);
    setDrafts(Object.fromEntries(result.rows.map((r) => [r.key, r.value])));
    if (result.error) setError(result.error);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (key: string, value: string) => {
    setBusyKey(key || "__new");
    setError("");
    setMessage("");
    const result = await saveGameSetting(key, value);
    setBusyKey(null);
    if (!result.success) {
      setError(result.error ?? "Ошибка");
      return;
    }
    setMessage(result.message ?? "Сохранено");
    if (!key || key === newKey) {
      setNewKey("");
      setNewValue("");
    }
    await load();
  };

  const remove = async (key: string) => {
    if (!window.confirm(`Удалить настройку ${key}?`)) return;
    setBusyKey(key);
    setError("");
    setMessage("");
    const result = await deleteGameSetting(key);
    setBusyKey(null);
    if (!result.success) {
      setError(result.error ?? "Ошибка");
      return;
    }
    setMessage(result.message ?? "Удалено");
    await load();
  };

  return (
    <div className="space-y-3">
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Загрузка…
        </div>
      ) : (
        rows.map((row) => (
          <div key={row.key} className="grid gap-2 md:grid-cols-[180px_1fr_auto] items-start">
            <code className="text-xs text-amber-300 break-all pt-2">{row.key}</code>
            <textarea
              value={drafts[row.key] ?? ""}
              onChange={(e) => setDrafts((d) => ({ ...d, [row.key]: e.target.value }))}
              rows={Math.min(6, Math.max(1, Math.ceil((drafts[row.key] ?? "").length / 70)))}
              className="w-full bg-gray-900 border border-gray-600 px-2 py-1 text-xs font-mono text-white"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => void save(row.key, drafts[row.key] ?? "")}
                disabled={busyKey !== null || drafts[row.key] === row.value}
                className="flex items-center gap-1"
              >
                {busyKey === row.key ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              </Button>
              {!PROTECTED_SETTING_KEYS.includes(row.key) && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => void remove(row.key)}
                  disabled={busyKey !== null}
                  className="flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              )}
            </div>
          </div>
        ))
      )}
      <div className="grid gap-2 md:grid-cols-[180px_1fr_auto] items-start border-t border-gray-700 pt-3">
        <input
          value={newKey}
          onChange={(e) => setNewKey(e.target.value.toLowerCase())}
          placeholder="new_key"
          className="bg-gray-900 border border-gray-600 px-2 py-1 text-xs font-mono text-white"
        />
        <textarea
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder='значение или JSON, например {"enabled":true}'
          rows={2}
          className="w-full bg-gray-900 border border-gray-600 px-2 py-1 text-xs font-mono text-white"
        />
        <Button
          size="sm"
          onClick={() => void save(newKey, newValue)}
          disabled={busyKey !== null || !newKey || !newValue}
          className="flex items-center gap-1"
        >
          {busyKey === "__new" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
          Добавить
        </Button>
      </div>
      <Notice error={error} message={message} />
    </div>
  );
}

function CatalogEditor() {
  const [kind, setKind] = useState<TCatalogKind>("miners");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<ICatalogEditRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async (k: TCatalogKind, term: string) => {
    setLoading(true);
    setError("");
    const result = await listCatalogForEdit(k, term);
    setLoading(false);
    if (!result) {
      setError("Нет доступа");
      return;
    }
    setRows(result.rows);
    setDrafts(
      Object.fromEntries(
        result.rows.map((r) => [r.id, Object.fromEntries(Object.entries(r.values).map(([f, v]) => [f, String(v)]))])
      )
    );
    if (result.error) setError(result.error);
  }, []);

  useEffect(() => {
    void load(kind, "");
  }, [kind, load]);

  const fields = CATALOG_FIELDS[kind];

  const save = async (row: ICatalogEditRow) => {
    const draft = drafts[row.id] ?? {};
    const patch: Record<string, string> = {};
    for (const f of fields) {
      if (draft[f.key] !== undefined && draft[f.key] !== String(row.values[f.key])) patch[f.key] = draft[f.key];
    }
    if (Object.keys(patch).length === 0) return;
    setBusyId(row.id);
    setError("");
    setMessage("");
    const result = await updateCatalogItem(kind, row.id, patch);
    setBusyId(null);
    if (!result.success) {
      setError(result.error ?? "Ошибка");
      return;
    }
    setMessage(`#${row.id}: ${result.message ?? "обновлено"}`);
    await load(kind, search);
  };

  const toggleActive = async (row: ICatalogEditRow) => {
    setBusyId(row.id);
    setError("");
    setMessage("");
    const result = await adminSetCatalogActive(kind, row.id, !row.active);
    setBusyId(null);
    if (!result.success) {
      setError(result.error ?? "Ошибка");
      return;
    }
    setMessage(result.message ?? "Готово");
    await load(kind, search);
  };

  return (
    <div className="space-y-3">
      {deleting && (
        <CatalogDeleteDialog
          kind={kind}
          id={deleting.id}
          name={deleting.name}
          onClose={() => setDeleting(null)}
          onDone={(text) => {
            setDeleting(null);
            setError("");
            setMessage(text);
            void load(kind, search);
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {KINDS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setKind(key)}
            className={cn("px-btn px-btn-sm flex items-center gap-1", kind === key ? "px-btn-primary" : "px-btn-secondary")}
          >
            <Icon className="w-3 h-3" />
            {label}
          </button>
        ))}
        <form
          className="flex gap-2 ml-auto"
          onSubmit={(e) => {
            e.preventDefault();
            void load(kind, search);
          }}
        >
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID от / название"
            className="bg-gray-900 border border-gray-600 px-2 py-1 text-xs text-white"
          />
          <Button size="sm" type="submit" className="flex items-center gap-1">
            <Search className="w-3 h-3" />
          </Button>
        </form>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-gray-500 uppercase">
              <th className="text-left p-1">ID</th>
              {fields.map((f) => (
                <th key={f.key} className="text-left p-1">
                  {f.label}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={fields.length + 2} className="p-3 text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin inline" /> Загрузка…
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const draft = drafts[row.id] ?? {};
                const dirty = fields.some((f) => draft[f.key] !== String(row.values[f.key]));
                return (
                  <tr key={row.id} className={cn("border-t border-gray-800", !row.active && "adm-row-hidden")}>
                    <td className="p-1 text-amber-300 font-mono" title={row.active ? "В продаже" : "Снят с продажи"}>
                      {row.id}
                      {!row.active && <EyeOff className="w-3 h-3 inline ml-1 text-gray-500" />}
                    </td>
                    {fields.map((f) => (
                      <td key={f.key} className="p-1">
                        <input
                          value={draft[f.key] ?? ""}
                          inputMode={f.type === "text" ? "text" : "decimal"}
                          onChange={(e) =>
                            setDrafts((d) => ({ ...d, [row.id]: { ...(d[row.id] ?? {}), [f.key]: e.target.value } }))
                          }
                          className={cn(
                            "w-full min-w-[70px] bg-gray-900 border px-1 py-0.5 text-white",
                            draft[f.key] !== String(row.values[f.key]) ? "border-amber-400" : "border-gray-700"
                          )}
                        />
                      </td>
                    ))}
                    <td className="p-1">
                      <div className="flex gap-1">
                        <Button size="sm" onClick={() => void save(row)} disabled={!dirty || busyId !== null} title="Сохранить">
                          {busyId === row.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void toggleActive(row)}
                          disabled={busyId !== null || (row.active && !getCatalogDeletePolicy(kind, row.id, row.starter).canHide)}
                          title={row.active ? "Снять с продажи" : "Вернуть в продажу"}
                          aria-label={row.active ? "Снять с продажи" : "Вернуть в продажу"}
                        >
                          {row.active ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setDeleting({ id: row.id, name: String(row.values.name ?? "") })}
                          disabled={busyId !== null}
                          title="Удалить"
                          aria-label={`Удалить ${row.values.name ?? row.id}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <Notice error={error} message={message} />
    </div>
  );
}

export function AdminGameTools() {
  const [tab, setTab] = useState<"settings" | "catalog">("catalog");
  return (
    <div className="mb-8 px-panel p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-cyan-500/20 rounded-lg">
          <Settings2 className="w-5 h-5 text-cyan-400" />
        </div>
        <h2 className="px-title text-[10px]">Управление игрой</h2>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={cn("px-btn px-btn-sm", tab === "catalog" ? "px-btn-primary" : "px-btn-secondary")}
          >
            Каталоги
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={cn("px-btn px-btn-sm", tab === "settings" ? "px-btn-primary" : "px-btn-secondary")}
          >
            game_settings
          </button>
        </div>
      </div>
      {tab === "catalog" ? <CatalogEditor /> : <GameSettingsEditor />}
    </div>
  );
}
