export type MinerTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type GeneratorTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Miner {
  id: number;
  name: string;
  tier: MinerTier;
  price_ovk: number;
  ovk_per_minute: number;
  power_watts: number;
  image_url?: string | null;
  description?: string | null;
  is_active?: boolean | null;
  rarity?: string | null;
}

export interface UserMiner {
  id: string;
  user_id: string;
  miner_id: number;
  slot_index: number | null;
  purchased_at: string;
  miner?: Miner;
}

export interface Generator {
  id: number;
  name: string;
  tier: GeneratorTier;
  price_ovk: number;
  power_output_watts: number;
  is_starter: boolean;
  icon_key: string;
  description?: string | null;
  image_url?: string | null;
}

export interface UserGenerator {
  id: string;
  user_id: string;
  generator_id: number;
  slot_index: number;
  purchased_at: string;
  generator?: Generator;
}

export interface Profile {
  id: string;
  username: string | null;
  balance_ovk: number;
  last_sync_at: string;
  office_slots: number;
  rack_count?: number | null;
  rack_layout?: unknown;
  unlocked_gen_slots: number;
  free_name_change_used: boolean;
  player_level: number;
  current_room: number;
  room_2_unlocked: boolean;
  room_3_unlocked: boolean;
  is_banned: boolean;
  banned_at: string | null;
  ban_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameState {
  profile: Profile | null;
  miners: Miner[];
  userMiners: UserMiner[];
  generators: Generator[];
  userGenerators: UserGenerator[];
  isLoading: boolean;
  error: string | null;
}

export interface OfficeStats {
  /** Номинальный доход всех размещённых майнеров (без учёта энергии и бонусов) */
  totalOvkPerMinute: number;
  /** Реальный доход: только запитанные майнеры × (1 + бусты + декор) */
  effectiveOvkPerMinute: number;
  /** Суммарное потребление всех размещённых майнеров */
  totalPowerWatts: number;
  /** Потребление только запитанных майнеров */
  poweredPowerWatts: number;
  availablePowerWatts: number;
  usedSlots: number;
  availableSlots: number;
  placedMiners: UserMiner[];
  inventoryMiners: UserMiner[];
  /** id майнеров, получивших питание (остальные отключены) */
  poweredMinerIds: Set<string>;
  /** Доля номинального дохода, приходящаяся на запитанные майнеры (0..1) */
  powerEfficiency: number;
  isPowerDeficit: boolean;
  /** Активный буст аркады, % */
  boostPercent: number;
  /** Бонус декора, % */
  decorPercent: number;
  /** Итоговый множитель дохода (1 + (boost + decor) / 100) */
  incomeMultiplier: number;
}

/** Активный временный буст мощности, полученный в аркаде */
export interface ActiveBoost {
  id: string;
  game_key: string;
  score: number;
  boost_percent: number;
  finished_at: string;
  boost_expires_at: string;
}

export type DecorKind = "poster" | "rug" | "neon" | "wall" | "floor";

export interface DecorItem {
  key: string;
  name: string;
  kind: DecorKind;
  price_ovk: number;
  bonus_percent: number;
  description: string | null;
  sort_order: number;
  image_url?: string | null;
}

export interface RackItem {
  id: number;
  name: string;
  capacity: number;
  price_ovk: number;
  image_url?: string | null;
  sort_order: number;
}

export interface UserDecor {
  user_id: string;
  decor_key: string;
  equipped: boolean;
  purchased_at: string;
}

/** Результат синхронизации при входе (офлайн-доход) */
export interface OfflineReport {
  earnings: number;
  minutes: number;
}

export interface ArcadeFinishResult {
  success: boolean;
  message: string;
  acceptedScore?: number;
  boostPercent?: number;
  boostExpiresAt?: string | null;
  totalBoost?: number;
}

export interface OfflineEarnings {
  balance: number;
  offline_earnings: number;
  minutes_offline: number;
}

export interface PurchaseResult {
  success: boolean;
  message: string;
  newBalance?: number;
  userMiner?: UserMiner;
}

export interface GeneratorPurchaseResult {
  success: boolean;
  message: string;
  newBalance?: number;
  userGenerator?: UserGenerator;
}

export interface SellMinerResult {
  success: boolean;
  message: string;
  amount?: number;
  newBalance?: number;
  freedSlot?: number | null;
}

export interface SlotActionResult {
  success: boolean;
  message: string;
}

export interface UpgradeResult {
  success: boolean;
  message: string;
  newBalance?: number;
  newSlots?: number;
  newRacks?: number;
  newLayout?: Array<{ id: number | null; cap: number }>;
  newGenSlots?: number;
}

export interface SlotUpgradeInfo {
  currentSlots: number;
  nextSlotCost: number;
  canAfford: boolean;
}

export interface GeneratorSlotInfo {
  currentSlots: number;
  maxSlots: number;
  nextSlotCost: number;
  canAfford: boolean;
}
