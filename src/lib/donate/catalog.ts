export type TPackageType = "gems" | "vip" | "season_pass" | "bundle";
export type TRewardType = "none" | "ovk" | "gems" | "parts" | "miner" | "vip_days";
export type TLootItemType = "miner" | "parts" | "gems" | "ovk";
export type TBoosterKind = "ovk_hour" | "ovk_day" | "parts_pack";

export const PACKAGE_TYPES: TPackageType[] = ["gems", "vip", "season_pass", "bundle"];
export const REWARD_TYPES: TRewardType[] = ["none", "ovk", "gems", "parts", "miner", "vip_days"];
export const LOOT_ITEM_TYPES: TLootItemType[] = ["miner", "parts", "gems", "ovk"];
export const LOOT_BOX_COLORS = ["cyan", "green", "purple", "yellow", "red"] as const;

export const SEASON_LEVELS = 30;
export const VIP_BUFFER_BONUS_PERCENT = 20;
export const VIP_EXP_BONUS_PERCENT = 20;
export const VIP_AUTO_COLLECT_FILL = 0.9;

export const SEASON_POINTS = {
  claimBuffer: 5,
  mission: 20,
  merge: 10,
} as const;

export const PASS_EXP_REWARDS = {
  daily: 20,
  weekly: 60,
  monthly: 150,
  achievement: 50,
} as const;

export type TPassExpSource = keyof typeof PASS_EXP_REWARDS;

export function passExpFor(source: TPassExpSource): number {
  return PASS_EXP_REWARDS[source];
}

export const GEM_BOOSTERS: { kind: TBoosterKind; title: string; description: string; cost: number }[] = [
  { kind: "ovk_hour", title: "Час добычи", description: "Мгновенно +60 минут дохода офиса", cost: 20 },
  { kind: "parts_pack", title: "Ящик деталей", description: "+100 деталей для апгрейдов", cost: 25 },
  { kind: "ovk_day", title: "Сутки добычи", description: "Мгновенно +24 часа дохода офиса", cost: 300 },
];

export const REWARD_LABELS: Record<TRewardType, string> = {
  none: "—",
  ovk: "OVK",
  gems: "Gems",
  parts: "Детали",
  miner: "Майнер",
  vip_days: "VIP дн.",
};

export interface IDonatePackage {
  id: number;
  title: string;
  description: string;
  type: TPackageType;
  gems_amount: number;
  bonus_gems: number;
  vip_days: number;
  includes_pass: boolean;
  is_active: boolean;
  is_popular: boolean;
  sort_order: number;
}

export type TPromoRewardKind = "gems" | "vip" | "season_pass" | "ovk" | "package";

export const PROMO_REWARD_KINDS: { kind: TPromoRewardKind; label: string; amountLabel: string; defaultAmount: number }[] = [
  { kind: "gems", label: "Gems", amountLabel: "Количество Gems", defaultAmount: 100 },
  { kind: "vip", label: "VIP-статус", amountLabel: "Дней VIP", defaultAmount: 30 },
  { kind: "season_pass", label: "Season Pass VIP", amountLabel: "", defaultAmount: 0 },
  { kind: "ovk", label: "OVK", amountLabel: "Количество OVK", defaultAmount: 1000 },
  { kind: "package", label: "Набор", amountLabel: "", defaultAmount: 0 },
];

export interface IPromoCode {
  code: string;
  title: string;
  gems: number;
  ovk: number;
  vip_days: number;
  season_pass: boolean;
  package_id: number | null;
  max_activations: number | null;
  activations: number;
  expires_at: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface IPromoGrant {
  gems: number;
  ovk: number;
  vip_days: number;
  season_pass: boolean;
  package_title?: string | null;
}

export function promoRewardKind(p: Pick<IPromoCode, "gems" | "ovk" | "vip_days" | "season_pass" | "package_id">): TPromoRewardKind {
  if (p.package_id) return "package";
  if (p.season_pass) return "season_pass";
  if (p.vip_days > 0) return "vip";
  if (p.ovk > 0) return "ovk";
  return "gems";
}

export function promoGrantParts(g: IPromoGrant): string[] {
  return [
    g.package_title ? `Набор «${g.package_title}»` : "",
    g.gems > 0 ? `+${g.gems.toLocaleString("ru-RU")} Gems` : "",
    g.ovk > 0 ? `+${formatShort(g.ovk)} OVK` : "",
    g.vip_days > 0 ? `VIP +${g.vip_days} дн.` : "",
    g.season_pass ? "VIP-дорожка Сезонного пропуска" : "",
  ].filter(Boolean);
}

export interface ISeason {
  id: number;
  title: string;
  starts_at: string;
  ends_at: string;
  is_active?: boolean;
  pass_price_gems: number;
  points_per_level: number;
}

export interface ISeasonLevel {
  level: number;
  free_reward_type: TRewardType;
  free_reward_amount: number;
  vip_reward_type: TRewardType;
  vip_reward_amount: number;
}

export interface ISeasonProgress {
  points: number;
  has_vip_pass: boolean;
  claimed_free: number[];
  claimed_vip: number[];
}

export interface ISeasonPassView {
  season: ISeason | null;
  levels: ISeasonLevel[];
  progress: ISeasonProgress | null;
}

export interface ILootBoxItem {
  id: number;
  box_id: number;
  item_type: TLootItemType;
  item_value: number;
  label: string;
  weight: number;
}

export interface ILootBox {
  id: number;
  title: string;
  description: string;
  price_ovk: number;
  price_gems: number;
  color: (typeof LOOT_BOX_COLORS)[number];
  is_active: boolean;
  sort_order: number;
  items: ILootBoxItem[];
}

export function isVipActive(vipUntil: string | null | undefined, now = Date.now()): boolean {
  if (!vipUntil) return false;
  const at = Date.parse(vipUntil);
  return Number.isFinite(at) && at > now;
}

export function seasonLevelFor(points: number, perLevel: number): number {
  if (!Number.isFinite(points) || perLevel <= 0) return 0;
  return Math.min(SEASON_LEVELS, Math.floor(points / perLevel));
}

export function rewardText(type: TRewardType, amount: number): string {
  if (type === "none" || amount <= 0) return "—";
  if (type === "miner") return `Майнер №${Math.floor(amount)}`;
  if (type === "vip_days") return `VIP ${Math.floor(amount)} дн.`;
  if (type === "ovk") return `${formatShort(amount)} OVK`;
  return `${Math.floor(amount)} ${REWARD_LABELS[type]}`;
}

export function lootItemText(type: TLootItemType, value: number, label?: string): string {
  if (label) return label;
  return rewardText(type, value);
}

export function lootChances(items: Pick<ILootBoxItem, "id" | "weight">[]): Map<number, number> {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  const map = new Map<number, number>();
  for (const item of items) {
    map.set(item.id, total > 0 ? (Math.max(0, item.weight) / total) * 100 : 0);
  }
  return map;
}

function formatShort(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value * 100) / 100);
}

export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
