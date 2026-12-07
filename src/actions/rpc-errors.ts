/** Перевод ошибок Supabase RPC в понятное игроку сообщение */
export function rpcErrorMessage(
  error: { code?: string; message?: string } | null,
  fallback: string
): string {
  if (!error) return fallback;
  // PGRST202 — функция не найдена, 42P01 — таблица не найдена
  if (error.code === "PGRST202" || error.code === "42P01" || error.code === "42883") {
    return "Функция ещё не включена на сервере. Выполните supabase/racks-decor-migration.sql";
  }
  // Сообщения из RAISE EXCEPTION написаны для игрока — показываем как есть
  if (error.code === "P0001" && error.message) {
    return error.message;
  }
  return fallback;
}
