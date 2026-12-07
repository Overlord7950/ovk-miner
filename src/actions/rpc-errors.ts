export function rpcErrorMessage(
  error: { code?: string; message?: string } | null,
  fallback: string
): string {
  if (!error) return fallback;
  if (error.code === "PGRST202" || error.code === "42P01" || error.code === "42883") {
    return "Функция ещё не включена на сервере. Выполните supabase/racks-decor-migration.sql";
  }
  if (error.code === "P0001" && error.message) {
    return error.message;
  }
  return fallback;
}
