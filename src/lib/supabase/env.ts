export interface ISupabaseEnvResult {
  url: string;
  key: string;
  problems: string[];
  isValid: boolean;
}

const PLACEHOLDER_PATTERN = /your[-_]|placeholder|example\.(com|co)\b|[<>]|changeme/i;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "host.docker.internal"]);

export const ENV_FILE_HINT = "Заполните .env.local по образцу .env.local.example и перезапустите dev-сервер.";

export function normalizeEnvValue(raw: string | undefined | null): string {
  return (raw ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

function decodeJwtRole(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export function checkSupabaseUrl(raw: string | undefined | null): { url: string; problem: string | null } {
  const value = normalizeEnvValue(raw).replace(/\/+$/, "");
  if (!value) return { url: "", problem: "NEXT_PUBLIC_SUPABASE_URL не задан." };
  if (PLACEHOLDER_PATTERN.test(value)) {
    return { url: value, problem: "NEXT_PUBLIC_SUPABASE_URL содержит шаблонное значение — укажите Project URL из Supabase Dashboard → Project Settings → API." };
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { url: value, problem: `NEXT_PUBLIC_SUPABASE_URL не является корректным URL: "${value}".` };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { url: value, problem: "NEXT_PUBLIC_SUPABASE_URL должен начинаться с https://." };
  }
  if (parsed.protocol === "http:" && !LOCAL_HOSTS.has(parsed.hostname)) {
    return { url: value, problem: "NEXT_PUBLIC_SUPABASE_URL должен использовать https:// (http допустим только для локального Supabase)." };
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    return { url: value, problem: "NEXT_PUBLIC_SUPABASE_URL должен быть корнем проекта без пути (например https://abcd.supabase.co), без /rest/v1." };
  }
  return { url: parsed.origin, problem: null };
}

export type TSupabaseKeyKind = "public" | "service";

export function checkSupabaseKey(raw: string | undefined | null, kind: TSupabaseKeyKind): { key: string; problem: string | null } {
  const name = kind === "public" ? "NEXT_PUBLIC_SUPABASE_ANON_KEY" : "SUPABASE_SERVICE_ROLE_KEY";
  const key = normalizeEnvValue(raw);
  if (!key) return { key, problem: `${name} не задан.` };
  if (PLACEHOLDER_PATTERN.test(key)) return { key, problem: `${name} содержит шаблонное значение — скопируйте ключ из Supabase Dashboard → Project Settings → API.` };
  if (/\s/.test(key)) return { key, problem: `${name} содержит пробелы или переносы строк.` };

  if (key.startsWith("sb_publishable_")) {
    return kind === "public"
      ? { key, problem: null }
      : { key, problem: `${name} содержит публичный ключ (sb_publishable_…). Нужен секретный ключ sb_secret_… или service_role.` };
  }
  if (key.startsWith("sb_secret_")) {
    return kind === "service"
      ? { key, problem: null }
      : { key, problem: `${name} содержит секретный ключ (sb_secret_…). В браузер можно передавать только публичный ключ sb_publishable_… или anon.` };
  }

  const role = decodeJwtRole(key);
  if (!role) {
    return { key, problem: `${name} имеет неизвестный формат. Ожидается sb_${kind === "public" ? "publishable" : "secret"}_… или JWT (eyJ…).` };
  }
  if (kind === "public" && role === "service_role") {
    return { key, problem: `${name} содержит service_role ключ. В браузер можно передавать только anon / publishable ключ.` };
  }
  if (kind === "service" && role !== "service_role") {
    return { key, problem: `${name} содержит ключ с ролью "${role}", а нужен service_role.` };
  }
  return { key, problem: null };
}

function combine(urlRaw: string | undefined, keyRaw: string | undefined, kind: TSupabaseKeyKind): ISupabaseEnvResult {
  const url = checkSupabaseUrl(urlRaw);
  const key = checkSupabaseKey(keyRaw, kind);
  const problems = [url.problem, key.problem].filter((p): p is string => Boolean(p));
  return { url: url.url, key: key.key, problems, isValid: problems.length === 0 };
}

export function readSupabasePublicEnv(): ISupabaseEnvResult {
  return combine(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, "public");
}

export function readSupabaseServiceEnv(): ISupabaseEnvResult {
  return combine(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, "service");
}

export class SupabaseConfigError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`Supabase не настроен: ${problems.join(" ")} ${ENV_FILE_HINT}`);
    this.name = "SupabaseConfigError";
    this.problems = problems;
  }
}

export function requireSupabasePublicEnv(): { url: string; key: string } {
  const env = readSupabasePublicEnv();
  if (!env.isValid) throw new SupabaseConfigError(env.problems);
  return { url: env.url, key: env.key };
}

export function requireSupabaseServiceEnv(): { url: string; key: string } {
  const env = readSupabaseServiceEnv();
  if (!env.isValid) throw new SupabaseConfigError(env.problems);
  return { url: env.url, key: env.key };
}
