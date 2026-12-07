"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { moveMiner, placeMiner, removeMiner } from "@/actions/miners";
import {
  PLACEMENT_ERROR_MESSAGES,
  validatePlacement,
  type TPlacementMode,
  getMinerCapacity,
} from "@/lib/game/placement";

export interface IPlacementNotice {
  ok: boolean;
  text: string;
  key: number;
}

/** Сколько висит сообщение о результате размещения, мс */
const NOTICE_MS = 3000;

/**
 * Установка / перемещение / снятие майнеров:
 * 1) локальная валидация (те же правила, что на сервере);
 * 2) оптимистичное обновление сцены;
 * 3) Server Action; при ошибке — откат и сообщение игроку.
 */
export function useMinerPlacement() {
  const { userMiners, profile, updateUserMiner, refreshProfile, refreshMiners } = useGame();
  const sfx = useSfx();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<IPlacementNotice | null>(null);
  /** Слот, куда только что встал майнер — для анимации установки */
  const [landedSlot, setLandedSlot] = useState<{ slot: number; key: number } | null>(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!landedSlot) return;
    const id = setTimeout(() => setLandedSlot(null), 600);
    return () => clearTimeout(id);
  }, [landedSlot]);

  const notify = useCallback((ok: boolean, text: string) => {
    setNotice({ ok, text, key: Date.now() });
  }, []);

  const run = useCallback(
    async (userMinerId: string, targetSlot: number, mode: TPlacementMode): Promise<boolean> => {
      if (pendingRef.current || !profile) return false;

      const localError = validatePlacement(
        userMiners,
        userMinerId,
        targetSlot,
        getMinerCapacity(profile),
        mode
      );
      if (localError) {
        sfx("error");
        notify(false, PLACEMENT_ERROR_MESSAGES[localError]);
        return false;
      }

      const prevSlot = userMiners.find((m) => m.id === userMinerId)?.slot_index ?? null;
      pendingRef.current = true;
      setPendingId(userMinerId);
      updateUserMiner(userMinerId, { slot_index: targetSlot });

      try {
        const action = mode === "place" ? placeMiner : moveMiner;
        const result = await action(userMinerId, targetSlot);
        if (!result.success) {
          updateUserMiner(userMinerId, { slot_index: prevSlot });
          sfx("error");
          notify(false, result.message);
          // Локальное состояние могло устареть (другая вкладка/устройство)
          await refreshMiners();
          return false;
        }
        sfx("equip");
        setLandedSlot({ slot: targetSlot, key: Date.now() });
        notify(true, result.message);
        await refreshProfile();
        return true;
      } catch (err) {
        console.error("Placement sync error:", err);
        updateUserMiner(userMinerId, { slot_index: prevSlot });
        sfx("error");
        notify(false, "Ошибка соединения — изменения отменены");
        return false;
      } finally {
        pendingRef.current = false;
        setPendingId(null);
      }
    },
    [userMiners, profile, updateUserMiner, refreshProfile, refreshMiners, sfx, notify]
  );

  const place = useCallback(
    (userMinerId: string, slot: number) => run(userMinerId, slot, "place"),
    [run]
  );

  const move = useCallback(
    (userMinerId: string, slot: number) => run(userMinerId, slot, "move"),
    [run]
  );

  const remove = useCallback(
    async (userMinerId: string): Promise<boolean> => {
      if (pendingRef.current) return false;
      const prevSlot = userMiners.find((m) => m.id === userMinerId)?.slot_index ?? null;
      if (prevSlot === null) return false;

      pendingRef.current = true;
      setPendingId(userMinerId);
      updateUserMiner(userMinerId, { slot_index: null });
      try {
        const result = await removeMiner(userMinerId);
        if (!result.success) {
          updateUserMiner(userMinerId, { slot_index: prevSlot });
          sfx("error");
          notify(false, result.message);
          await refreshMiners();
          return false;
        }
        sfx("drop");
        await refreshProfile();
        return true;
      } catch (err) {
        console.error("Remove sync error:", err);
        updateUserMiner(userMinerId, { slot_index: prevSlot });
        sfx("error");
        notify(false, "Ошибка соединения — изменения отменены");
        return false;
      } finally {
        pendingRef.current = false;
        setPendingId(null);
      }
    },
    [userMiners, updateUserMiner, refreshProfile, refreshMiners, sfx, notify]
  );

  return { place, move, remove, notify, pendingId, notice, landedSlot, dismissNotice: () => setNotice(null) };
}

export type TMinerPlacement = ReturnType<typeof useMinerPlacement>;
