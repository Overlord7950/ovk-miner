import { useState, useEffect, useCallback, useRef } from "react";

interface Position {
  x: number;
  y: number;
}

interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Direction = "left" | "right" | "up" | "down" | "idle";

const MOVE_SPEED = 1.5;
const CHAR_WIDTH_PERCENT = 5;
const CHAR_HEIGHT_PERCENT = 12;

export function useCharacterMovement(
  containerRef: React.RefObject<HTMLDivElement | null>,
  obstacles: Obstacle[] = []
) {
  const [position, setPosition] = useState<Position>({ x: 50, y: 75 });
  const [direction, setDirection] = useState<Direction>("idle");
  const [isWalking, setIsWalking] = useState(false);
  const [walkFrame, setWalkFrame] = useState(0);

  const targetRef = useRef<Position | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const animationRef = useRef<number | null>(null);
  const obstaclesRef = useRef<Obstacle[]>(obstacles);

  useEffect(() => {
    obstaclesRef.current = obstacles;
  }, [obstacles]);

  const checkCollision = useCallback((newX: number, newY: number): boolean => {
    const charLeft = newX;
    const charRight = newX + CHAR_WIDTH_PERCENT;
    const charTop = newY;
    const charBottom = newY + CHAR_HEIGHT_PERCENT;

    for (const obs of obstaclesRef.current) {
      if (
        charLeft < obs.x + obs.width &&
        charRight > obs.x &&
        charTop < obs.y + obs.height &&
        charBottom > obs.y
      ) {
        return true;
      }
    }
    return false;
  }, []);

  const clampPosition = useCallback((x: number, y: number): Position => {
    const maxX = 100 - CHAR_WIDTH_PERCENT;
    const maxY = 100 - CHAR_HEIGHT_PERCENT;
    const minY = 50;

    return {
      x: Math.max(0, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const clickX = ((e.clientX - rect.left) / rect.width) * 100;
      const clickY = ((e.clientY - rect.top) / rect.height) * 100;

      if (clickY < 50) return;

      const targetX = clickX - CHAR_WIDTH_PERCENT / 2;
      const targetY = clickY - CHAR_HEIGHT_PERCENT / 2;

      const clamped = clampPosition(targetX, targetY);

      if (!checkCollision(clamped.x, clamped.y)) {
        targetRef.current = clamped;
        setIsWalking(true);
      }
    },
    [containerRef, clampPosition, checkCollision]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const movementKeys = [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "KeyA",
        "KeyW",
        "KeyS",
        "KeyD",
      ];
      if (movementKeys.includes(e.code)) {
        e.preventDefault();
        keysRef.current.add(e.code);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const gameLoop = () => {
      const keys = keysRef.current;
      const hasKeys = keys.size > 0;
      const hasTarget = targetRef.current !== null;

      if (hasKeys) {
        targetRef.current = null;

        let dx = 0;
        let dy = 0;

        if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= MOVE_SPEED;
        if (keys.has("ArrowRight") || keys.has("KeyD")) dx += MOVE_SPEED;
        if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= MOVE_SPEED;
        if (keys.has("ArrowDown") || keys.has("KeyS")) dy += MOVE_SPEED;

        if (dx !== 0 || dy !== 0) {
          setIsWalking(true);

          if (Math.abs(dx) > Math.abs(dy)) {
            setDirection(dx > 0 ? "right" : "left");
          } else {
            setDirection(dy > 0 ? "down" : "up");
          }

          setPosition((prev) => {
            let newX = prev.x + dx;
            let newY = prev.y + dy;

            const maxX = 100 - CHAR_WIDTH_PERCENT;
            const maxY = 100 - CHAR_HEIGHT_PERCENT;
            const minY = 50;

            newX = Math.max(0, Math.min(maxX, newX));
            newY = Math.max(minY, Math.min(maxY, newY));

            const charLeft = newX;
            const charRight = newX + CHAR_WIDTH_PERCENT;
            const charTop = newY;
            const charBottom = newY + CHAR_HEIGHT_PERCENT;

            let blocked = false;
            for (const obs of obstaclesRef.current) {
              if (
                charLeft < obs.x + obs.width &&
                charRight > obs.x &&
                charTop < obs.y + obs.height &&
                charBottom > obs.y
              ) {
                blocked = true;
                break;
              }
            }

            if (blocked) {
              const testX = prev.x + dx;
              const testY = prev.y;
              let xOk = true;
              for (const obs of obstaclesRef.current) {
                const tLeft = testX;
                const tRight = testX + CHAR_WIDTH_PERCENT;
                const tTop = testY;
                const tBottom = testY + CHAR_HEIGHT_PERCENT;
                if (
                  tLeft < obs.x + obs.width &&
                  tRight > obs.x &&
                  tTop < obs.y + obs.height &&
                  tBottom > obs.y
                ) {
                  xOk = false;
                  break;
                }
              }

              if (xOk) {
                return { x: Math.max(0, Math.min(maxX, testX)), y: prev.y };
              }

              const testX2 = prev.x;
              const testY2 = prev.y + dy;
              let yOk = true;
              for (const obs of obstaclesRef.current) {
                const tLeft = testX2;
                const tRight = testX2 + CHAR_WIDTH_PERCENT;
                const tTop = testY2;
                const tBottom = testY2 + CHAR_HEIGHT_PERCENT;
                if (
                  tLeft < obs.x + obs.width &&
                  tRight > obs.x &&
                  tTop < obs.y + obs.height &&
                  tBottom > obs.y
                ) {
                  yOk = false;
                  break;
                }
              }

              if (yOk) {
                return { x: prev.x, y: Math.max(minY, Math.min(maxY, testY2)) };
              }

              return prev;
            }

            return { x: newX, y: newY };
          });
        }
      } else if (hasTarget) {
        const target = targetRef.current!;

        setPosition((prev) => {
          const dx = target.x - prev.x;
          const dy = target.y - prev.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < MOVE_SPEED) {
            targetRef.current = null;
            setIsWalking(false);
            setDirection("idle");
            return target;
          }

          const moveX = (dx / distance) * MOVE_SPEED;
          const moveY = (dy / distance) * MOVE_SPEED;

          let newX = prev.x + moveX;
          let newY = prev.y + moveY;

          const maxX = 100 - CHAR_WIDTH_PERCENT;
          const maxY = 100 - CHAR_HEIGHT_PERCENT;
          const minY = 50;

          newX = Math.max(0, Math.min(maxX, newX));
          newY = Math.max(minY, Math.min(maxY, newY));

          const charLeft = newX;
          const charRight = newX + CHAR_WIDTH_PERCENT;
          const charTop = newY;
          const charBottom = newY + CHAR_HEIGHT_PERCENT;

          let blocked = false;
          for (const obs of obstaclesRef.current) {
            if (
              charLeft < obs.x + obs.width &&
              charRight > obs.x &&
              charTop < obs.y + obs.height &&
              charBottom > obs.y
            ) {
              blocked = true;
              break;
            }
          }

          if (blocked) {
            targetRef.current = null;
            setIsWalking(false);
            setDirection("idle");
            return prev;
          }

          if (Math.abs(moveX) > Math.abs(moveY)) {
            setDirection(moveX > 0 ? "right" : "left");
          } else {
            setDirection(moveY > 0 ? "down" : "up");
          }

          return { x: newX, y: newY };
        });
      } else {
        setIsWalking(false);
        setDirection("idle");
      }

      animationRef.current = requestAnimationFrame(gameLoop);
    };

    animationRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isWalking) {
      setWalkFrame(0);
      return;
    }

    const interval = setInterval(() => {
      setWalkFrame((prev) => (prev + 1) % 4);
    }, 150);

    return () => clearInterval(interval);
  }, [isWalking]);

  return {
    position,
    direction,
    isWalking,
    walkFrame,
    handleClick,
  };
}
