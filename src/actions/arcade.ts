"use server";

import { createClient } from "@/lib/supabase/server";
import { isArcadeGameKey } from "@/lib/game/arcade";
import type { ArcadeFinishResult } from "@/types/game";
import { rpcErrorMessage } from "./rpc-errors";

export async function startArcadeSession(
  gameKey: string
): Promise<{ success: boolean; message: string; sessionId?: string }> {
  if (!isArcadeGameKey(gameKey)) {
    return { success: false, message: "Неизвестная игра" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("arcade_start", { p_game_key: gameKey });
  if (error || !data) {
    return { success: false, message: rpcErrorMessage(error, "Не удалось начать игру") };
  }

  return { success: true, message: "OK", sessionId: data as string };
}

export async function finishArcadeSession(
  sessionId: string,
  score: number
): Promise<ArcadeFinishResult> {
  if (typeof sessionId !== "string" || !Number.isFinite(score)) {
    return { success: false, message: "Некорректные данные" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("arcade_finish", {
    p_session_id: sessionId,
    p_score: Math.max(0, Math.floor(score)),
  });

  if (error) {
    return { success: false, message: rpcErrorMessage(error, "Не удалось сохранить результат") };
  }

  const row = (data as Array<{
    accepted_score: number;
    boost_percent: number;
    boost_expires_at: string | null;
    total_boost: number;
  }> | null)?.[0];

  if (!row) {
    return { success: false, message: "Пустой ответ сервера" };
  }

  const boost = Number(row.boost_percent);
  return {
    success: true,
    message:
      boost > 0
        ? `+${boost.toFixed(2)}% мощности на 24 часа!`
        : "Слишком мало очков для буста — попробуйте ещё",
    acceptedScore: row.accepted_score,
    boostPercent: boost,
    boostExpiresAt: row.boost_expires_at,
    totalBoost: Number(row.total_boost),
  };
}
