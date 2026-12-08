import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ENV_FILE_HINT, readSupabasePublicEnv } from "./env";

let reported = false;

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const env = readSupabasePublicEnv();
  if (!env.isValid) {
    if (!reported) {
      reported = true;
      console.error(`[Supabase] ${env.problems.join(" ")} ${ENV_FILE_HINT}`);
    }
    return response;
  }

  const supabase = createServerClient(
    env.url,
    env.key,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value,
            ...options,
          });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value: "",
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value: "",
            ...options,
          });
        },
      },
    }
  );

  try {
    await supabase.auth.getUser();
  } catch (err) {
    console.error("[Supabase] Не удалось обновить сессию:", err instanceof Error ? err.message : String(err));
  }

  return response;
}
