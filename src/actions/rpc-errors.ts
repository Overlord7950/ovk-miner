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

export function isMissingRpc(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883"));
}

export function firstRow<T>(data: unknown): T | undefined {
  return (Array.isArray(data) ? data[0] : data) as T | undefined;
}
