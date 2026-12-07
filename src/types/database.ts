export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string | null;
          balance_ovk: number;
          last_sync_at: string;
          office_slots: number;
          rack_count: number;
          unlocked_gen_slots: number;
          role: string;
          free_name_change_used: boolean;
          player_level: number;
          current_room: number;
          room_2_unlocked: boolean;
          room_3_unlocked: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username?: string | null;
          balance_ovk?: number;
          last_sync_at?: string;
          office_slots?: number;
          rack_count?: number;
          unlocked_gen_slots?: number;
          role?: string;
          free_name_change_used?: boolean;
          player_level?: number;
          current_room?: number;
          room_2_unlocked?: boolean;
          room_3_unlocked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string | null;
          balance_ovk?: number;
          last_sync_at?: string;
          office_slots?: number;
          rack_count?: number;
          unlocked_gen_slots?: number;
          role?: string;
          free_name_change_used?: boolean;
          player_level?: number;
          current_room?: number;
          room_2_unlocked?: boolean;
          room_3_unlocked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      admin_otp_codes: {
        Row: {
          id: string;
          user_id: string;
          code_hash: string;
          expires_at: string;
          attempts: number;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          code_hash: string;
          expires_at: string;
          attempts?: number;
          used_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          code_hash?: string;
          expires_at?: string;
          attempts?: number;
          used_at?: string | null;
          created_at?: string;
        };
      };
      miners: {
        Row: {
          id: number;
          name: string;
          tier: number;
          price_ovk: number;
          ovk_per_minute: number;
          power_watts: number;
          image_url: string | null;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id: number;
          name: string;
          tier: number;
          price_ovk: number;
          ovk_per_minute: number;
          power_watts: number;
          image_url?: string | null;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          tier?: number;
          price_ovk?: number;
          ovk_per_minute?: number;
          power_watts?: number;
          image_url?: string | null;
          description?: string | null;
          created_at?: string;
        };
      };
      user_miners: {
        Row: {
          id: string;
          user_id: string;
          miner_id: number;
          slot_index: number | null;
          purchased_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          miner_id: number;
          slot_index?: number | null;
          purchased_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          miner_id?: number;
          slot_index?: number | null;
          purchased_at?: string;
        };
      };
      generators: {
        Row: {
          id: number;
          name: string;
          tier: number;
          price_ovk: number;
          power_output_watts: number;
          is_starter: boolean;
          icon_key: string;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id: number;
          name: string;
          tier: number;
          price_ovk: number;
          power_output_watts: number;
          is_starter?: boolean;
          icon_key: string;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          tier?: number;
          price_ovk?: number;
          power_output_watts?: number;
          is_starter?: boolean;
          icon_key?: string;
          description?: string | null;
          created_at?: string;
        };
      };
      user_generators: {
        Row: {
          id: string;
          user_id: string;
          generator_id: number;
          slot_index: number;
          purchased_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          generator_id: number;
          slot_index: number;
          purchased_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          generator_id?: number;
          slot_index?: number;
          purchased_at?: string;
        };
      };
      game_settings: {
        Row: {
          key: string;
          value: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
    Functions: {
      calculate_offline_earnings: {
        Args: { p_user_id: string };
        Returns: number;
      };
      sync_player_state: {
        Args: { p_user_id: string };
        Returns: {
          balance: number;
          offline_earnings: number;
          minutes_offline: number;
        }[];
      };
    };
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type InsertTables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type UpdateTables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
