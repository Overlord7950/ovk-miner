export type TMarketItemType = "miner" | "decor" | "parts";
export type TMarketCurrency = "ovk" | "gems";
export type TMarketStatus = "active" | "sold" | "canceled";

export const MARKET_FEE_PERCENT = 5;
export const MARKET_MIGRATION = "Биржа не включена на сервере. Выполните supabase/growth-migration.sql";

export const MARKET_ITEM_LABELS: Record<TMarketItemType, string> = {
  miner: "Майнеры",
  decor: "Декор",
  parts: "Детали",
};

export interface IMarketListing {
  id: string;
  itemType: TMarketItemType;
  minerId: number | null;
  upgradeLevel: number;
  decorKey: string | null;
  partsAmount: number;
  price: number;
  currency: TMarketCurrency;
  status: TMarketStatus;
  createdAt: string;
  closedAt: string | null;
  sellerName: string;
  isMine: boolean;
  boughtByMe: boolean;
}

export function isMarketItemType(value: unknown): value is TMarketItemType {
  return value === "miner" || value === "decor" || value === "parts";
}

export function isMarketCurrency(value: unknown): value is TMarketCurrency {
  return value === "ovk" || value === "gems";
}

export function getMarketFee(price: number, currency: TMarketCurrency): number {
  const raw = (price * MARKET_FEE_PERCENT) / 100;
  return currency === "gems" ? Math.floor(raw) : Math.round(raw * 1e8) / 1e8;
}

export function getSellerPayout(price: number, currency: TMarketCurrency): number {
  return price - getMarketFee(price, currency);
}
