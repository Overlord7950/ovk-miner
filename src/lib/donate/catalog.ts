export const PAYMENT_PROVIDER_IDS = ["payme", "click", "uzum", "visa_mc"] as const;
export type TPaymentProviderId = (typeof PAYMENT_PROVIDER_IDS)[number];
export type TCurrency = "UZS" | "USD";
export type TPackageType = "gems" | "vip" | "season_pass" | "bundle";
export type TOrderStatus = "pending" | "paid" | "canceled" | "failed";
export type TRewardType = "none" | "ovk" | "gems" | "parts" | "miner" | "vip_days";
export type TLootItemType = "miner" | "parts" | "gems" | "ovk";
export type TBoosterKind = "ovk_hour" | "ovk_day" | "parts_pack";

export const PACKAGE_TYPES: TPackageType[] = ["gems", "vip", "season_pass", "bundle"];
export const ORDER_STATUSES: TOrderStatus[] = ["pending", "paid", "canceled", "failed"];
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

export const GEM_BOOSTERS: { kind: TBoosterKind; title: string; description: string; cost: number }[] = [
  { kind: "ovk_hour", title: "Час добычи", description: "Мгновенно +60 минут дохода офиса", cost: 20 },
  { kind: "parts_pack", title: "Ящик деталей", description: "+100 деталей для апгрейдов", cost: 25 },
  { kind: "ovk_day", title: "Сутки добычи", description: "Мгновенно +24 часа дохода офиса", cost: 300 },
];

export const PROVIDER_LABELS: Record<TPaymentProviderId, string> = {
  payme: "Payme",
  click: "Click",
  uzum: "Uzum",
  visa_mc: "Visa / Mastercard",
};

export const STATUS_LABELS: Record<TOrderStatus, string> = {
  pending: "Ожидает",
  paid: "Оплачен",
  canceled: "Отменён",
  failed: "Ошибка",
};

export const REWARD_LABELS: Record<TRewardType, string> = {
  none: "—",
  ovk: "OVK",
  gems: "Gems",
  parts: "Детали",
  miner: "Майнер",
  vip_days: "VIP дн.",
};

export interface IPaymentProvider {
  id: TPaymentProviderId;
  name: string;
  currency: TCurrency;
  is_enabled: boolean;
  min_amount: number;
  sort_order: number;
}

export interface IDonatePackage {
  id: number;
  title: string;
  description: string;
  type: TPackageType;
  gems_amount: number;
  bonus_gems: number;
  vip_days: number;
  includes_pass: boolean;
  price_uzs: number;
  price_usd: number;
  is_active: boolean;
  is_popular: boolean;
  sort_order: number;
}

export interface IDonateOrder {
  id: string;
  order_no: number;
  user_id: string;
  package_id: number;
  provider: TPaymentProviderId;
  amount: number;
  currency: TCurrency;
  status: TOrderStatus;
  provider_tx_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  paid_at: string | null;
}

export interface IPromoCode {
  code: string;
  gems: number;
  ovk: number;
  vip_days: number;
  max_activations: number | null;
  activations: number;
  expires_at: string | null;
  is_active: boolean;
}

export interface ISeason {
  id: number;
  title: string;
  starts_at: string;
  ends_at: string;
  is_active?: boolean;
  pass_price_gems: number;
  pass_price_uzs: number;
  pass_price_usd: number;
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

export function isProviderId(value: unknown): value is TPaymentProviderId {
  return typeof value === "string" && (PAYMENT_PROVIDER_IDS as readonly string[]).includes(value);
}

export function isVipActive(vipUntil: string | null | undefined, now = Date.now()): boolean {
  if (!vipUntil) return false;
  const at = Date.parse(vipUntil);
  return Number.isFinite(at) && at > now;
}

export function packagePrice(pkg: Pick<IDonatePackage, "price_uzs" | "price_usd">, currency: TCurrency): number {
  return Number(currency === "UZS" ? pkg.price_uzs : pkg.price_usd);
}

export function formatMoney(amount: number, currency: TCurrency): string {
  if (currency === "UZS") {
    return `${Math.round(amount).toLocaleString("ru-RU")} сум`;
  }
  return `$${amount.toFixed(2)}`;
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
