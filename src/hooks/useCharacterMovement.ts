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
const PUSH_OUT_STEP = 0.5;
const MAX_PUSH_ITERATIONS = 50;

function checkCollisionSingle(
  charX: number,
  charY: number,
  obs: Obstacle
): boolean {
  const charLeft = charX;
  const charRight = charX + CHAR_WIDTH_PERCENT;
  const charTop = charY;
  const charBottom = charY + CHAR_HEIGHT_PERCENT;

  return (
    charLeft < obs.x + obs.width &&
    charRight > obs.x &&
    charTop < obs.y + obs.height &&
    charBottom > obs.y
  );
}

function findPushOutDirection(
  charX: number,
  charY: number,
  obs: Obstacle
): { dx: number; dy: number } {
  const charCenterX = charX + CHAR_WIDTH_PERCENT / 2;
  const charCenterY = charY + CHAR_HEIGHT_PERCENT / 2;
  const obsCenterX = obs.x + obs.width / 2;
  const obsCenterY = obs.y + obs.height / 2;

  const overlapLeft = charX + CHAR_WIDTH_PERCENT - obs.x;
  const overlapRight = obs.x + obs.width - charX;
  const overlapTop = charY + CHAR_HEIGHT_PERCENT - obs.y;
  const overlapBottom = obs.y + obs.height - charY;

  const minOverlapX = Math.min(overlapLeft, overlapRight);
  const minOverlapY = Math.min(overlapTop, overlapBottom);

  if (minOverlapX < minOverlapY) {
    return { dx: charCenterX < obsCenterX ? -1 : 1, dy: 0 };
  } else {
    return { dx: 0, dy: charCenterY < obsCenterY ? -1 : 1 };
  }
}

function pushOutOfObstacles(
  startX: number,
  startY: number,
  obstacles: Obstacle[],
  minY: number,
  maxX: number,
  maxY: number
): Position {
  let x = startX;
  let y = startY;

  for (let iter = 0; iter < MAX_PUSH_ITERATIONS; iter++) {
    let colliding = false;

    for (const obs of obstacles) {
      if (checkCollisionSingle(x, y, obs)) {
        colliding = true;
        const { dx, dy } = findPushOutDirection(x, y, obs);
        x += dx * PUSH_OUT_STEP;
        y += dy * PUSH_OUT_STEP;

        x = Math.max(0, Math.min(maxX, x));
        y = Math.max(minY, Math.min(maxY, y));
        break;
      }
    }

    if (!colliding) break;
  }

  return { x, y };
}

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
  const initializedRef = useRef(false);

  useEffect(() => {
    obstaclesRef.current = obstacles;
  }, [obstacles]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const maxX = 100 - CHAR_WIDTH_PERCENT;
    const maxY = 100 - CHAR_HEIGHT_PERCENT;
    const minY = 50;

    const initialPos = pushOutOfObstacles(50, 75, obstacles, minY, maxX, maxY);
    setPosition(initialPos);
  }, [obstacles]);

  const checkCollision = useCallback((newX: number, newY: number): boolean => {
    for (const obs of obstaclesRef.current) {
      if (checkCollisionSingle(newX, newY, obs)) {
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
    const maxX = 100 - CHAR_WIDTH_PERCENT;
    const maxY = 100 - CHAR_HEIGHT_PERCENT;
    const minY = 50;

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
            let newX = Math.max(0, Math.min(maxX, prev.x + dx));
            let newY = Math.max(minY, Math.min(maxY, prev.y + dy));

            const fullMoveBlocked = checkCollisionSingle(newX, newY, obstaclesRef.current[0]) ||
              obstaclesRef.current.some(obs => checkCollisionSingle(newX, newY, obs));

            if (fullMoveBlocked) {
              const xOnlyX = Math.max(0, Math.min(maxX, prev.x + dx));
              const xOnlyY = prev.y;
              const xMoveOk = !obstaclesRef.current.some(obs => checkCollisionSingle(xOnlyX, xOnlyY, obs));

              const yOnlyX = prev.x;
              const yOnlyY = Math.max(minY, Math.min(maxY, prev.y + dy));
              const yMoveOk = !obstaclesRef.current.some(obs => checkCollisionSingle(yOnlyX, yOnlyY, obs));

              if (xMoveOk && dx !== 0) {
                return { x: xOnlyX, y: prev.y };
              } else if (yMoveOk && dy !== 0) {
                return { x: prev.x, y: yOnlyY };
              }

              return prev;
            }

            return { x: newX, y: newY };
          });
        }
      } else if (hasTarget) {
        const target = targetRef.current!;

        setPosition((prev) => {
          const tdx = target.x - prev.x;
          const tdy = target.y - prev.y;
          const distance = Math.sqrt(tdx * tdx + tdy * tdy);

          if (distance < MOVE_SPEED) {
            targetRef.current = null;
            setIsWalking(false);
            setDirection("idle");
            return target;
          }

          const moveX = (tdx / distance) * MOVE_SPEED;
          const moveY = (tdy / distance) * MOVE_SPEED;

          let newX = Math.max(0, Math.min(maxX, prev.x + moveX));
          let newY = Math.max(minY, Math.min(maxY, prev.y + moveY));

          const blocked = obstaclesRef.current.some(obs => checkCollisionSingle(newX, newY, obs));

          if (blocked) {
            const xOnlyX = Math.max(0, Math.min(maxX, prev.x + moveX));
            const xMoveOk = !obstaclesRef.current.some(obs => checkCollisionSingle(xOnlyX, prev.y, obs));

            const yOnlyY = Math.max(minY, Math.min(maxY, prev.y + moveY));
            const yMoveOk = !obstaclesRef.current.some(obs => checkCollisionSingle(prev.x, yOnlyY, obs));

            if (xMoveOk && Math.abs(moveX) > 0.1) {
              if (Math.abs(moveX) > Math.abs(moveY)) {
                setDirection(moveX > 0 ? "right" : "left");
              }
              return { x: xOnlyX, y: prev.y };
            } else if (yMoveOk && Math.abs(moveY) > 0.1) {
              if (Math.abs(moveY) >= Math.abs(moveX)) {
                setDirection(moveY > 0 ? "down" : "up");
              }
              return { x: prev.x, y: yOnlyY };
            }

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
