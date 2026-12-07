"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Визуальный "блок" сети: каждые BLOCK_SECONDS секунд находится блок,
 * и игрок получает награду, равную своей доле. Доход начисляется
 * непрерывно (тик раз в секунду), а блок — это наглядный ритм добычи
 * для HUD и всплывающих чисел.
 */
export const BLOCK_SECONDS = 60;

export function useBlockTimer(onBlock?: (blockNumber: number) => void) {
  const [progress, setProgress] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BLOCK_SECONDS);
  const lastBlockRef = useRef<number | null>(null);
  const onBlockRef = useRef(onBlock);

  useEffect(() => {
    onBlockRef.current = onBlock;
  }, [onBlock]);

  useEffect(() => {
    const update = () => {
      const now = Date.now();
      const periodMs = BLOCK_SECONDS * 1000;
      const blockNumber = Math.floor(now / periodMs);
      const inBlock = now % periodMs;

      setProgress(inBlock / periodMs);
      setSecondsLeft(Math.ceil((periodMs - inBlock) / 1000));

      if (lastBlockRef.current !== null && blockNumber !== lastBlockRef.current) {
        onBlockRef.current?.(blockNumber);
      }
      lastBlockRef.current = blockNumber;
    };

    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, []);

  return { progress, secondsLeft };
}
