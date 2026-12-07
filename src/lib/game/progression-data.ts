export type TMissionCycle = "daily" | "weekly" | "monthly";
export type TProgressCounter = "buy_miner" | "buy_generator" | "claim" | "earned" | "upgrade" | "merge" | "sell";
export type TAchievementMetric = "miners_owned" | "generators_owned" | "miners_rgb" | "claims_total" | "player_level" | "earned_total";

export interface IMissionDef {
  key: string;
  cycle: TMissionCycle;
  counter: TProgressCounter;
  target: number;
  rewardOvk: number;
  rewardExp: number;
  title: string;
}

export interface IAchievementTier {
  target: number;
  rewardOvk: number;
  rewardExp: number;
}

export interface IAchievementDef {
  key: string;
  title: string;
  description: string;
  metric: TAchievementMetric;
  tiers: IAchievementTier[];
}

export const MISSIONS: IMissionDef[] = [
  { key: "d_buy_miner", cycle: "daily", counter: "buy_miner", target: 1, rewardOvk: 3, rewardExp: 20, title: "Купить майнер" },
  { key: "d_claim", cycle: "daily", counter: "claim", target: 3, rewardOvk: 2, rewardExp: 15, title: "Собрать OVK 3 раза" },
  { key: "d_earn", cycle: "daily", counter: "earned", target: 50, rewardOvk: 5, rewardExp: 25, title: "Заработать 50 OVK" },
  { key: "d_upgrade", cycle: "daily", counter: "upgrade", target: 1, rewardOvk: 5, rewardExp: 30, title: "Прокачать предмет" },
  { key: "w_buy_miner", cycle: "weekly", counter: "buy_miner", target: 10, rewardOvk: 30, rewardExp: 150, title: "Купить 10 майнеров" },
  { key: "w_claim", cycle: "weekly", counter: "claim", target: 20, rewardOvk: 20, rewardExp: 120, title: "Собрать OVK 20 раз" },
  { key: "w_upgrade", cycle: "weekly", counter: "upgrade", target: 5, rewardOvk: 40, rewardExp: 200, title: "Сделать 5 прокачек" },
  { key: "w_earn", cycle: "weekly", counter: "earned", target: 1000, rewardOvk: 60, rewardExp: 250, title: "Заработать 1 000 OVK" },
  { key: "w_buy_generator", cycle: "weekly", counter: "buy_generator", target: 2, rewardOvk: 25, rewardExp: 120, title: "Купить 2 генератора" },
  { key: "m_buy_miner", cycle: "monthly", counter: "buy_miner", target: 40, rewardOvk: 200, rewardExp: 800, title: "Купить 40 майнеров" },
  { key: "m_upgrade", cycle: "monthly", counter: "upgrade", target: 20, rewardOvk: 250, rewardExp: 1000, title: "Сделать 20 прокачек" },
  { key: "m_earn", cycle: "monthly", counter: "earned", target: 20000, rewardOvk: 500, rewardExp: 1500, title: "Заработать 20 000 OVK" },
  { key: "m_merge", cycle: "monthly", counter: "merge", target: 5, rewardOvk: 150, rewardExp: 700, title: "Слить майнеры 5 раз" },
  { key: "m_claim", cycle: "monthly", counter: "claim", target: 80, rewardOvk: 120, rewardExp: 600, title: "Собрать OVK 80 раз" },
];

export const ACHIEVEMENTS: IAchievementDef[] = [
  {
    key: "miners",
    title: "Коллекционер",
    description: "Майнеров в собственности",
    metric: "miners_owned",
    tiers: [
      { target: 1, rewardOvk: 1, rewardExp: 10 },
      { target: 10, rewardOvk: 10, rewardExp: 50 },
      { target: 25, rewardOvk: 40, rewardExp: 150 },
      { target: 50, rewardOvk: 120, rewardExp: 400 },
      { target: 100, rewardOvk: 400, rewardExp: 1000 },
    ],
  },
  {
    key: "generators",
    title: "Энергетик",
    description: "Генераторов установлено",
    metric: "generators_owned",
    tiers: [
      { target: 1, rewardOvk: 5, rewardExp: 20 },
      { target: 2, rewardOvk: 25, rewardExp: 80 },
      { target: 4, rewardOvk: 100, rewardExp: 250 },
    ],
  },
  {
    key: "rgb",
    title: "RGB-мастер",
    description: "Майнеров на +3",
    metric: "miners_rgb",
    tiers: [
      { target: 1, rewardOvk: 30, rewardExp: 100 },
      { target: 5, rewardOvk: 150, rewardExp: 400 },
      { target: 15, rewardOvk: 600, rewardExp: 1200 },
      { target: 30, rewardOvk: 2000, rewardExp: 3000 },
    ],
  },
  {
    key: "claims",
    title: "Сборщик",
    description: "Сборов OVK всего",
    metric: "claims_total",
    tiers: [
      { target: 10, rewardOvk: 5, rewardExp: 30 },
      { target: 100, rewardOvk: 50, rewardExp: 200 },
      { target: 500, rewardOvk: 300, rewardExp: 800 },
      { target: 2000, rewardOvk: 1500, rewardExp: 2500 },
    ],
  },
  {
    key: "level",
    title: "Ветеран",
    description: "Уровень игрока",
    metric: "player_level",
    tiers: [
      { target: 5, rewardOvk: 10, rewardExp: 0 },
      { target: 10, rewardOvk: 50, rewardExp: 0 },
      { target: 25, rewardOvk: 250, rewardExp: 0 },
      { target: 50, rewardOvk: 1500, rewardExp: 0 },
      { target: 100, rewardOvk: 10000, rewardExp: 0 },
    ],
  },
  {
    key: "earned",
    title: "Магнат",
    description: "Заработано OVK всего",
    metric: "earned_total",
    tiers: [
      { target: 100, rewardOvk: 10, rewardExp: 50 },
      { target: 10000, rewardOvk: 200, rewardExp: 400 },
      { target: 1000000, rewardOvk: 5000, rewardExp: 2000 },
      { target: 100000000, rewardOvk: 100000, rewardExp: 8000 },
    ],
  },
];
