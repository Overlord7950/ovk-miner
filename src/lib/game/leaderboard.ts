export const WEEKLY_TOP_GEMS = [500, 300, 200, 100, 100, 50, 50, 50, 50, 50] as const;

export function weeklyPrizeFor(rank: number): number {
  return rank >= 1 && rank <= WEEKLY_TOP_GEMS.length ? WEEKLY_TOP_GEMS[rank - 1] : 0;
}
