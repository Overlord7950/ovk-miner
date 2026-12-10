export const SUPABASE_MIGRATION_ORDER = [
  "schema.sql",
  "admin-migration.sql",
  "admin_2fa.sql",
  "admin_ban.sql",
  "game-settings-migration.sql",
  "night-cycle-migration.sql",
  "racks-decor-migration.sql",
  "admin-catalog-migration.sql",
  "sell-miner-migration.sql",
  "progression-migration.sql",
  "economy-hardening-migration.sql",
  "office-systems-migration.sql",
  "catalog-delete-migration.sql",
  "donate-migration.sql",
  "promo-only-migration.sql",
  "growth-migration.sql",
  "rooms-social-migration.sql",
  "bloom-core-sprite.sql",
] as const;

export type TMigrationFile = (typeof SUPABASE_MIGRATION_ORDER)[number];

export const TABLE_SOURCES: Record<string, TMigrationFile> = {
  profiles: "schema.sql",
  miners: "schema.sql",
  user_miners: "schema.sql",
  miner_buffers: "economy-hardening-migration.sql",
  admin_otp_codes: "admin-migration.sql",
  game_settings: "game-settings-migration.sql",
  arcade_sessions: "night-cycle-migration.sql",
  decor_items: "racks-decor-migration.sql",
  user_decor: "racks-decor-migration.sql",
  generators: "admin-catalog-migration.sql",
  user_generators: "admin-catalog-migration.sql",
  rack_items: "admin-catalog-migration.sql",
  security_events: "office-systems-migration.sql",
  payment_providers: "donate-migration.sql",
  donate_packages: "donate-migration.sql",
  donate_orders: "donate-migration.sql",
  promo_codes: "donate-migration.sql",
  promo_activations: "donate-migration.sql",
  seasons: "donate-migration.sql",
  season_levels: "donate-migration.sql",
  user_season_progress: "donate-migration.sql",
  loot_boxes: "donate-migration.sql",
  loot_box_items: "donate-migration.sql",
  loot_box_opens: "donate-migration.sql",
  market_listings: "growth-migration.sql",
  leaderboard_awards: "growth-migration.sql",
  social_missions: "rooms-social-migration.sql",
  user_social_missions: "rooms-social-migration.sql",
};

export const RPC_SOURCES: Record<string, TMigrationFile> = {
  arcade_start: "night-cycle-migration.sql",
  arcade_finish: "night-cycle-migration.sql",
  buy_decor: "racks-decor-migration.sql",
  set_decor_equipped: "racks-decor-migration.sql",
  sell_user_miner: "sell-miner-migration.sql",
  get_leaderboard: "progression-migration.sql",
  get_progression: "progression-migration.sql",
  merge_into_miner: "growth-migration.sql",
  merge_miners: "progression-migration.sql",
  sell_user_generator: "progression-migration.sql",
  track_player_event: "progression-migration.sql",
  claim_mission: "progression-migration.sql",
  claim_achievement: "progression-migration.sql",
  claim_level_reward: "progression-migration.sql",
  activate_boost: "economy-hardening-migration.sql",
  buy_generator: "economy-hardening-migration.sql",
  buy_miner: "economy-hardening-migration.sql",
  buy_rack: "economy-hardening-migration.sql",
  claim_buffer: "economy-hardening-migration.sql",
  release_miner: "economy-hardening-migration.sql",
  get_miner_buffers: "economy-hardening-migration.sql",
  admin_set_progress: "economy-hardening-migration.sql",
  admin_reset_buffers: "economy-hardening-migration.sql",
  admin_grant_miner: "economy-hardening-migration.sql",
  get_office_state: "economy-hardening-migration.sql",
  sync_player_state: "economy-hardening-migration.sql",
  unlock_gen_slot: "economy-hardening-migration.sql",
  unlock_room: "economy-hardening-migration.sql",
  get_office_systems: "office-systems-migration.sql",
  release_full_miners: "office-systems-migration.sql",
  set_pool_mode: "office-systems-migration.sql",
  service_office: "office-systems-migration.sql",
  buy_cooler: "office-systems-migration.sql",
  disassemble_miners: "office-systems-migration.sql",
  upgrade_miner_with_parts: "office-systems-migration.sql",
  auto_fill_slots: "office-systems-migration.sql",
  prestige_migrate: "office-systems-migration.sql",
  get_player_card: "growth-migration.sql",
  admin_set_systems: "office-systems-migration.sql",
  admin_catalog_usage: "catalog-delete-migration.sql",
  admin_delete_catalog_item: "catalog-delete-migration.sql",
  complete_donate_order: "donate-migration.sql",
  revoke_donate_order: "donate-migration.sql",
  add_season_points: "donate-migration.sql",
  apply_vip_claim_bonus: "donate-migration.sql",
  redeem_promo: "donate-migration.sql",
  get_season_pass: "donate-migration.sql",
  claim_season_reward: "donate-migration.sql",
  buy_season_pass_gems: "donate-migration.sql",
  open_loot_box: "donate-migration.sql",
  buy_gem_booster: "donate-migration.sql",
  admin_adjust_gems: "donate-migration.sql",
  admin_grant_vip: "donate-migration.sql",
  admin_set_season_pass: "donate-migration.sql",
  admin_activate_season: "donate-migration.sql",
  admin_create_season: "donate-migration.sql",
  unlock_room_v2: "growth-migration.sql",
  market_create_listing: "growth-migration.sql",
  market_cancel_listing: "growth-migration.sql",
  market_buy_listing: "growth-migration.sql",
  get_market_listings: "growth-migration.sql",
  award_leaderboard: "growth-migration.sql",
  award_weekly_leaderboard_if_due: "growth-migration.sql",
  buy_room_rack: "rooms-social-migration.sql",
  set_decor_in_room: "rooms-social-migration.sql",
  get_social_missions: "rooms-social-migration.sql",
  open_social_mission: "rooms-social-migration.sql",
  claim_social_mission: "rooms-social-migration.sql",
};

export interface ISupabaseErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);
const MISSING_RPC_CODES = new Set(["42883", "PGRST202"]);
const MISSING_COLUMN_CODES = new Set(["42703", "PGRST204"]);
const AUTH_CODES = new Set(["PGRST301", "PGRST302", "401"]);

function textOf(error: ISupabaseErrorLike): string {
  return [error.message, error.details, error.hint].filter(Boolean).join(" ");
}

function findName(text: string, names: Record<string, TMigrationFile>): string | null {
  const keys = Object.keys(names).sort((a, b) => b.length - a.length);
  for (const name of keys) {
    if (new RegExp(`(^|[^a-z_])(public\\.)?${name}([^a-z_]|$)`, "i").test(text)) return name;
  }
  return null;
}

export function missingSchemaKind(error: ISupabaseErrorLike | null | undefined): "table" | "rpc" | "column" | null {
  if (!error?.code) return null;
  if (MISSING_TABLE_CODES.has(error.code)) return "table";
  if (MISSING_RPC_CODES.has(error.code)) return "rpc";
  if (MISSING_COLUMN_CODES.has(error.code)) return "column";
  return null;
}

export function migrationHintFor(error: ISupabaseErrorLike | null | undefined): string | null {
  if (!error) return null;
  const kind = missingSchemaKind(error);
  if (!kind) return null;
  const text = textOf(error);
  if (kind === "table") {
    const table = findName(text, TABLE_SOURCES);
    return table
      ? `Таблица ${table} не найдена. Выполните supabase/${TABLE_SOURCES[table]} в Supabase SQL Editor.`
      : "Таблица не найдена. Выполните supabase/schema.sql и миграции из supabase/ по порядку (см. README).";
  }
  if (kind === "rpc") {
    const rpc = findName(text, RPC_SOURCES);
    return rpc
      ? `Серверная функция ${rpc} не найдена или устарела. Выполните supabase/${RPC_SOURCES[rpc]} в Supabase SQL Editor.`
      : "Серверная функция не найдена. Выполните миграции из supabase/ по порядку (последней — catalog-delete-migration.sql).";
  }
  return "В таблице не хватает колонки. Схема устарела — выполните миграции из supabase/ по порядку (см. README).";
}

export function describeSupabaseError(error: ISupabaseErrorLike | null | undefined, context: string): string {
  if (!error) return `${context}: неизвестная ошибка.`;
  const schemaHint = migrationHintFor(error);
  if (schemaHint) return `${context}: ${schemaHint}`;
  const text = textOf(error);
  if ((error.code && AUTH_CODES.has(error.code)) || /invalid api key|no api key|jwt/i.test(text)) {
    return `${context}: Supabase отклонил ключ. Проверьте NEXT_PUBLIC_SUPABASE_ANON_KEY в .env.local.`;
  }
  if (error.code === "42501") {
    return `${context}: нет прав доступа (RLS/GRANT). Повторно выполните миграции из supabase/.`;
  }
  return `${context}: ${error.message || error.code || "ошибка базы данных"}`;
}
