import { migrationHintFor } from "@/lib/supabase/schema";

export function rpcErrorMessage(
  error: { code?: string; message?: string } | null,
  fallback: string
): string {
  if (!error) return fallback;
  const schemaHint = migrationHintFor(error);
  if (schemaHint) return schemaHint;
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
