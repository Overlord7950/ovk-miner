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

const MOVE_SPEED = 2;
const CHAR_WIDTH = 32;
const CHAR_HEIGHT = 48;

export function useCharacterMovement(
  containerRef: React.RefObject<HTMLElement>,
  obstacles: Obstacle[] = []
) {
  const [position, setPosition] = useState<Position>({ x: 20, y: 60 });
  const [direction, setDirection] = useState<Direction>("idle");
  const [isWalking, setIsWalking] = useState(false);
  const [walkFrame, setWalkFrame] = useState(0);
  const targetRef = useRef<Position | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const animationRef = useRef<number>();

  const checkCollision = useCallback(
    (newX: number, newY: number): boolean => {
      const charRect = {
        x: newX,
        y: newY,
        width: CHAR_WIDTH,
        height: CHAR_HEIGHT,
      };

      for (const obs of obstacles) {
        if (
          charRect.x < obs.x + obs.width &&
          charRect.x + charRect.width > obs.x &&
          charRect.y < obs.y + obs.height &&
          charRect.y + charRect.height > obs.y
        ) {
          return true;
        }
      }
      return false;
    },
    [obstacles]
  );

  const clampPosition = useCallback(
    (x: number, y: number): Position => {
      const container = containerRef.current;
      if (!container) return { x, y };

      const maxX = 100 - (CHAR_WIDTH / container.clientWidth) * 100;
      const maxY = 100 - (CHAR_HEIGHT / container.clientHeight) * 100;
      const minY = 45;

      return {
        x: Math.max(0, Math.min(maxX, x)),
        y: Math.max(minY, Math.min(maxY, y)),
      };
    },
    [containerRef]
  );

  const moveToTarget = useCallback(() => {
    if (!targetRef.current) {
      setIsWalking(false);
      setDirection("idle");
      return;
    }

    setPosition((prev) => {
      const dx = targetRef.current!.x - prev.x;
      const dy = targetRef.current!.y - prev.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < MOVE_SPEED) {
        targetRef.current = null;
        setIsWalking(false);
        setDirection("idle");
        return prev;
      }

      const moveX = (dx / distance) * MOVE_SPEED;
      const moveY = (dy / distance) * MOVE_SPEED;

      let newX = prev.x + moveX;
      let newY = prev.y + moveY;

      const clamped = clampPosition(newX, newY);
      newX = clamped.x;
      newY = clamped.y;

      if (checkCollision(newX, newY)) {
        if (!checkCollision(newX, prev.y)) {
          newY = prev.y;
        } else if (!checkCollision(prev.x, newY)) {
          newX = prev.x;
        } else {
          targetRef.current = null;
          setIsWalking(false);
          setDirection("idle");
          return prev;
        }
      }

      if (Math.abs(moveX) > Math.abs(moveY)) {
        setDirection(moveX > 0 ? "right" : "left");
      } else {
        setDirection(moveY > 0 ? "down" : "up");
      }

      return { x: newX, y: newY };
    });
  }, [checkCollision, clampPosition]);

  const handleKeyboardMovement = useCallback(() => {
    const keys = keysRef.current;
    if (keys.size === 0) {
      if (!targetRef.current) {
        setIsWalking(false);
        setDirection("idle");
      }
      return;
    }

    targetRef.current = null;
    setIsWalking(true);

    let dx = 0;
    let dy = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= MOVE_SPEED;
    if (keys.has("ArrowRight") || keys.has("KeyD")) dx += MOVE_SPEED;
    if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= MOVE_SPEED;
    if (keys.has("ArrowDown") || keys.has("KeyS")) dy += MOVE_SPEED;

    if (dx === 0 && dy === 0) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? "right" : "left");
    } else {
      setDirection(dy > 0 ? "down" : "up");
    }

    setPosition((prev) => {
      let newX = prev.x + dx;
      let newY = prev.y + dy;

      const clamped = clampPosition(newX, newY);
      newX = clamped.x;
      newY = clamped.y;

      if (checkCollision(newX, newY)) {
        if (!checkCollision(newX, prev.y)) {
          newY = prev.y;
        } else if (!checkCollision(prev.x, newY)) {
          newX = prev.x;
        } else {
          return prev;
        }
      }

      return { x: newX, y: newY };
    });
  }, [checkCollision, clampPosition]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;

      if (y < 45) return;

      const clamped = clampPosition(x - 2, y - 4);
      targetRef.current = clamped;
      setIsWalking(true);
    },
    [containerRef, clampPosition]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyW", "KeyS", "KeyD"].includes(
          e.code
        )
      ) {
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
      if (keysRef.current.size > 0) {
        handleKeyboardMovement();
      } else if (targetRef.current) {
        moveToTarget();
      }
      animationRef.current = requestAnimationFrame(gameLoop);
    };

    animationRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [handleKeyboardMovement, moveToTarget]);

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
