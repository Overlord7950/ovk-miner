export type MinerTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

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

export interface Profile {
  id: string;
  username: string | null;
  balance_ovk: number;
  last_sync_at: string;
  office_slots: number;
  max_power_watts: number;
  created_at: string;
  updated_at: string;
}

export interface GameState {
  profile: Profile | null;
  miners: Miner[];
  userMiners: UserMiner[];
  isLoading: boolean;
  error: string | null;
}

export interface OfficeStats {
  totalOvkPerMinute: number;
  totalPowerWatts: number;
  usedSlots: number;
  availableSlots: number;
  placedMiners: UserMiner[];
  inventoryMiners: UserMiner[];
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

export interface SlotActionResult {
  success: boolean;
  message: string;
}

export interface UpgradeResult {
  success: boolean;
  message: string;
  newBalance?: number;
  newSlots?: number;
  newMaxPower?: number;
}

export interface SlotUpgradeInfo {
  currentSlots: number;
  nextSlotCost: number;
  canAfford: boolean;
}
