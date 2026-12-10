export type TRoomUnlockMethod = "level" | "ovk" | "gems";

export interface IRoomInfo {
  room: number;
  name: string;
  theme: string;
  level: number;
  ovk: number;
  gems: number;
}

export const ROOMS: IRoomInfo[] = [
  { room: 1, name: "Гараж", theme: "garage", level: 1, ovk: 0, gems: 0 },
  { room: 2, name: "Серверная", theme: "server", level: 50, ovk: 250_000, gems: 300 },
  { room: 3, name: "Неоновый пентхаус", theme: "neon", level: 100, ovk: 2_500_000, gems: 1_200 },
];

export function getRoomInfo(room: number): IRoomInfo {
  return ROOMS.find((r) => r.room === room) ?? ROOMS[0];
}

export interface IRoomAccess {
  room2: boolean;
  room3: boolean;
}

export function isRoomOpen(room: number, access: IRoomAccess): boolean {
  if (room === 1) return true;
  if (room === 2) return access.room2;
  if (room === 3) return access.room3;
  return false;
}

export function canUnlockRoomWith(
  room: number,
  method: TRoomUnlockMethod,
  state: { level: number; balance: number; gems: number } & IRoomAccess
): boolean {
  if (room !== 2 && room !== 3) return false;
  if (isRoomOpen(room, state)) return false;
  if (room === 3 && !state.room2) return false;
  const info = getRoomInfo(room);
  if (method === "level") return state.level >= info.level;
  if (method === "ovk") return state.balance >= info.ovk;
  return state.gems >= info.gems;
}
