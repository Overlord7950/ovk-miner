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
  totalOvkPerMinute: number;
  effectiveOvkPerMinute: number;
  totalPowerWatts: number;
  availablePowerWatts: number;
  usedSlots: number;
  availableSlots: number;
  placedMiners: UserMiner[];
  inventoryMiners: UserMiner[];
  powerEfficiency: number;
  isPowerDeficit: boolean;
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

export interface SlotActionResult {
  success: boolean;
  message: string;
}

export interface UpgradeResult {
  success: boolean;
  message: string;
  newBalance?: number;
  newSlots?: number;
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
