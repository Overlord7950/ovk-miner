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
  upgrade_level?: number | null;
  miner?: Miner;
}

export interface Generator {
  is_active?: boolean | null;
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
  upgrade_level?: number | null;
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
  rack_count_2?: number | null;
  rack_layout_2?: unknown;
  rack_count_3?: number | null;
  rack_layout_3?: unknown;
  unlocked_gen_slots: number;
  free_name_change_used: boolean;
  player_level: number;
  exp?: number | null;
  current_room: number;
  room_2_unlocked: boolean;
  room_3_unlocked: boolean;
  is_banned: boolean;
  banned_at: string | null;
  ban_reason: string | null;
  buffer_ovk?: number | null;
  buffer_at?: string | null;
  boost_until?: string | null;
  boost_ready_at?: string | null;
  last_claim_at?: string | null;
  pool_mode?: string | null;
  pool_mode_at?: string | null;
  parts?: number | null;
  prestige_level?: number | null;
  cooling_level?: number | null;
  serviced_at?: string | null;
  gems?: number | null;
  vip_until?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IBufferView {
  amount: number;
  cap: number;
  rate: number;
  fill: number;
  isFull: boolean;
  ready: boolean;
  boostActive: boolean;
  boostUntil: number | null;
  boostReadyAt: number | null;
  lastClaimAt: string | null;
  claimable: boolean;
  claimExp: number;
  avgTier: number;
  perMiner: boolean;
  pool: number;
  fullMiners: number;
  syncError: string | null;
  syncing: boolean;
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
  totalOvkPerMinute: number;
  effectiveOvkPerMinute: number;
  totalPowerWatts: number;
  poweredPowerWatts: number;
  availablePowerWatts: number;
  usedSlots: number;
  availableSlots: number;
  placedMiners: UserMiner[];
  inventoryMiners: UserMiner[];
  poweredMinerIds: Set<string>;
  powerEfficiency: number;
  isPowerDeficit: boolean;
  boostPercent: number;
  decorPercent: number;
  systemMultiplier: number;
  incomeMultiplier: number;
}

export interface ActiveBoost {
  id: string;
  game_key: string;
  score: number;
  boost_percent: number;
  finished_at: string;
  boost_expires_at: string;
}

export type DecorKind = "poster" | "rug" | "neon" | "wall" | "floor" | "desk";

export interface DecorItem {
  is_active?: boolean | null;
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
  is_active?: boolean | null;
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
  room_index?: number | null;
  purchased_at: string;
}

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
