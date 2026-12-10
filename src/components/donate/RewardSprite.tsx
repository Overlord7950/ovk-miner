import { cn } from "@/lib/utils";
import type { TRewardType } from "@/lib/donate/catalog";

export type TSpriteKey = Exclude<TRewardType, "none"> | "pass" | "box" | "booster" | "rack" | "package";

interface ISpriteDef {
  palette: Record<string, string>;
  rows: string[];
}

const OUTLINE = "#0d0e17";

const SPRITES: Record<TSpriteKey, ISpriteDef> = {
  ovk: {
    palette: { o: OUTLINE, y: "#ffc93c", d: "#c98a12", w: "#fff4c2", k: "#7a4f06" },
    rows: [
      "....oooo....",
      "..ooyyyyoo..",
      ".oywwyyyydo.",
      ".owyyyyyyddo",
      "oyyyykkyyydo",
      "oyyykyykyydo",
      "oyyykyykyydo",
      "oyyyykkyyydo",
      ".oyyyyyyddo.",
      ".odyyyyyddo.",
      "..ooddddoo..",
      "....oooo....",
    ],
  },
  gems: {
    palette: { o: OUTLINE, a: "#e2c6ff", b: "#a970ff", c: "#6c3cc4", h: "#ffffff" },
    rows: [
      "............",
      "...oooooo...",
      "..oaaaaaao..",
      ".ohbbbbccco.",
      ".obbbbbccco.",
      "..obbbbcco..",
      "...obbbco...",
      "....obco....",
      ".....oo.....",
      "............",
      "............",
      "............",
    ],
  },
  parts: {
    palette: { o: OUTLINE, s: "#c8cde6", m: "#8a90b8", d: "#4a4f72" },
    rows: [
      ".....oo.....",
      "..oo.os.oo..",
      "..osooosmo..",
      ".oosssssmmo.",
      "oossmooomsoo",
      ".osmo..omso.",
      ".osmo..omdo.",
      "oossmooomdoo",
      ".oommmmmddo.",
      "..ododdodo..",
      "..oo.od.oo..",
      ".....oo.....",
    ],
  },
  miner: {
    palette: { o: OUTLINE, c: "#3c416a", k: "#161827", f: "#8a90b8", g: "#3ee07a", y: "#ffc93c" },
    rows: [
      "............",
      "oooooooooooo",
      "occcccccccco",
      "ockkkkkkkkco",
      "ockffkkffkco",
      "ockfkfkfkfco",
      "ockffkkffkco",
      "ockkkkkkkkco",
      "occcccccccco",
      "ocgcycccccco",
      "oooooooooooo",
      ".oo......oo.",
    ],
  },
  vip_days: {
    palette: { o: OUTLINE, y: "#ffc93c", d: "#c98a12", r: "#ff4d5e", p: "#a970ff" },
    rows: [
      "............",
      ".o...oo...o.",
      "oyo.oyyo.oyo",
      "oyyoyyyyoyyo",
      "oyyyyryyyyyo",
      "oyyyyyyyyyyo",
      "oyryyypyyryo",
      "oyyyyyyyyyyo",
      "oddddddddddo",
      "oooooooooooo",
      "............",
      "............",
    ],
  },
  pass: {
    palette: { o: OUTLINE, p: "#a970ff", d: "#6c3cc4", w: "#e2c6ff", y: "#ffc93c" },
    rows: [
      "............",
      "............",
      "oooooooooooo",
      "oppppdpppppo",
      "opwwpdppyppo",
      "oppppdpyyypo",
      "opwwpdppyppo",
      "oppppdpppppo",
      "oooooooooooo",
      "............",
      "............",
      "............",
    ],
  },
  box: {
    palette: { o: OUTLINE, b: "#8a5a2b", d: "#5a3a1b", g: "#ffc93c" },
    rows: [
      "............",
      "............",
      ".oooooooooo.",
      ".obbbbbbbbo.",
      ".obbbbbbbbo.",
      ".odddggdddo.",
      ".obbbggbbbo.",
      ".obbbbbbbbo.",
      ".obbbbbbbbo.",
      ".oooooooooo.",
      "............",
      "............",
    ],
  },
  booster: {
    palette: { o: OUTLINE, y: "#34d1ff" },
    rows: [
      "......oooo..",
      ".....oyyo...",
      "....oyyo....",
      "...oyyo.....",
      "..oyyyyoooo.",
      "..ooooyyyyo.",
      ".....oyyo...",
      "....oyyo....",
      "...oyyo.....",
      "..oyo.......",
      "..oo........",
      "............",
    ],
  },
  rack: {
    palette: { o: OUTLINE, c: "#3c416a", k: "#161827", g: "#3ee07a", b: "#34d1ff" },
    rows: [
      "..oooooooo..",
      "..occcccco..",
      "..okkkkkko..",
      "..okgkbkko..",
      "..occcccco..",
      "..okkkkkko..",
      "..okgkbkko..",
      "..occcccco..",
      "..okkkkkko..",
      "..okgkbkko..",
      "..oooooooo..",
      "..o......o..",
    ],
  },
  package: {
    palette: { o: OUTLINE, r: "#ff4d5e", y: "#ffc93c" },
    rows: [
      "............",
      "...oo..oo...",
      "..oyyooyyo..",
      ".oooooooooo.",
      ".orrryyrrro.",
      ".oooooooooo.",
      ".orrryyrrro.",
      ".orrryyrrro.",
      ".orrryyrrro.",
      ".oooooooooo.",
      "............",
      "............",
    ],
  },
};

function toRects(def: ISpriteDef) {
  const rects: { x: number; y: number; w: number; fill: string }[] = [];
  def.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = def.palette[ch];
      if (!fill) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      rects.push({ x, y, w: end - x, fill });
      x = end;
    }
  });
  return rects;
}

const RECTS = Object.fromEntries(
  (Object.keys(SPRITES) as TSpriteKey[]).map((key) => [key, toRects(SPRITES[key])])
) as Record<TSpriteKey, ReturnType<typeof toRects>>;

export function RewardSprite({ type, size = 36, className }: { type: TRewardType | TSpriteKey; size?: number; className?: string }) {
  if (type === "none") return null;
  const rects = RECTS[type];
  if (!rects) return null;
  return (
    <svg
      viewBox="0 0 12 12"
      width={size}
      height={size}
      className={cn("reward-sprite", className)}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}
