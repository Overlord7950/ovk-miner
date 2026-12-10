"use server";

import { SLOTS_PER_RACK, getRackCount } from "@/lib/game/placement";
import { createClient } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/admin/service";
import { readSupabaseServiceEnv } from "@/lib/supabase/env";
import { createAdminSession, clearAdminSession, getAdminSession } from "@/lib/admin/session";
import { createOTPCode, verifyOTPCode, getResendCooldown } from "@/lib/admin/otp";
import { sendEmail, generateOTPEmailHTML } from "@/lib/admin/email";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  DEFAULT_MUSIC_CONFIG,
  parseMusicConfig,
  validateMusicConfigInput,
  type IMusicConfig,
} from "@/lib/game/music-config";

interface AdminAuthResult {
  success: boolean;
  error?: string;
  stage?: "otp";
  userId?: string;
  email?: string;
  cooldown?: number;
}


export async function adminLogin(formData: FormData): Promise<AdminAuthResult> {
  try {
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    if (!email || !password) {
      return { success: false, error: "Email and password required" };
    }

    const serviceEnv = readSupabaseServiceEnv();
    if (!serviceEnv.isValid) {
      return { success: false, error: `Server not configured: ${serviceEnv.problems.join(" ")}` };
    }

    if (!process.env.ADMIN_SESSION_SECRET) {
      return { success: false, error: "Server not configured (session secret)" };
    }

    const supabase = await createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return { success: false, error: "Invalid credentials" };
    }

    const serviceSupabase = getServiceSupabase();
    const { data: profile, error: profileError } = await serviceSupabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profileError) {
      console.error("Admin profile query error:", {
        table: "profiles",
        userId: data.user.id,
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
      });
      await supabase.auth.signOut();
      if (profileError.code === "PGRST116") {
        return { success: false, error: "Profile not found. Register first." };
      }
      if (profileError.code === "42703" || profileError.message?.includes("role")) {
        return { success: false, error: "Column 'role' missing. Run admin-migration.sql." };
      }
      if (profileError.code === "42501") {
        return { success: false, error: "Permission denied. Check RLS or service key." };
      }
      return { success: false, error: `Database error (${profileError.code || "unknown"}). Check server logs.` };
    }

    if (!profile) {
      await supabase.auth.signOut();
      return { success: false, error: "Profile not found for this user." };
    }

    if (profile.role !== "admin") {
      await supabase.auth.signOut();
      return { success: false, error: "User role is not admin. Set role='admin' in profiles table." };
    }

    let otpCode: string;
    let canResend: boolean;

    try {
      const otpResult = await createOTPCode(data.user.id);
      otpCode = otpResult.code;
      canResend = otpResult.canResend;
    } catch (otpErr) {
      console.error("OTP_INSERT_ERROR:", {
        stage: "otp_insert",
        userId: data.user.id,
        error: otpErr instanceof Error ? otpErr.message : String(otpErr),
      });
      return { success: false, error: "OTP_INSERT: " + (otpErr instanceof Error ? otpErr.message : "Unknown error") };
    }

    if (!canResend) {
      const cooldown = await getResendCooldown(data.user.id);
      return {
        success: true,
        stage: "otp",
        userId: data.user.id,
        email: data.user.email!,
        cooldown,
      };
    }

    console.error("EMAIL_CONFIG:", {
      stage: "send_email",
      hasResendKey: !!process.env.RESEND_API_KEY,
      hasSmtpHost: !!process.env.SMTP_HOST,
      emailFrom: process.env.EMAIL_FROM || "noreply@ovk-miner.com",
    });

    const sent = await sendEmail({
      to: data.user.email!,
      subject: "OVK Miner Admin - Verification Code",
      html: generateOTPEmailHTML(otpCode),
    });

    if (!sent) {
      console.error("SEND_EMAIL_FAILED:", {
        stage: "send_email",
        to: data.user.email,
        hasResendKey: !!process.env.RESEND_API_KEY,
        hasSmtpHost: !!process.env.SMTP_HOST,
      });
      return { success: false, error: "SEND_EMAIL: No provider configured. Set RESEND_API_KEY or SMTP_HOST." };
    }

    return {
      success: true,
      stage: "otp",
      userId: data.user.id,
      email: data.user.email!,
    };
  } catch (err) {
    console.error("ADMIN_LOGIN_ERROR:", {
      stage: "unknown",
      error: err instanceof Error ? err.message : String(err),
    });
    return { success: false, error: "SERVER_ERROR: " + (err instanceof Error ? err.message : "Check logs") };
  }
}

export async function adminVerifyOTP(formData: FormData): Promise<AdminAuthResult> {
  try {
    const userId = formData.get("userId") as string;
    const email = formData.get("email") as string;
    const code = formData.get("code") as string;

    if (!userId || !email || !code) {
      return { success: false, error: "Missing required fields" };
    }

    if (!/^\d{6}$/.test(code)) {
      return { success: false, error: "Code must be 6 digits" };
    }

    const result = await verifyOTPCode(userId, code);

    if (!result.success) {
      return {
        success: false,
        error: result.error,
      };
    }

    await createAdminSession(userId, email);

    return { success: true };
  } catch (err) {
    console.error("Admin verify OTP error:", err);
    return { success: false, error: "Server error" };
  }
}

export async function adminResendOTP(formData: FormData): Promise<AdminAuthResult> {
  try {
    const userId = formData.get("userId") as string;
    const email = formData.get("email") as string;

    if (!userId || !email) {
      return { success: false, error: "Missing required fields" };
    }

    const cooldown = await getResendCooldown(userId);
    if (cooldown > 0) {
      return { success: false, error: `Wait ${cooldown}s before resending`, cooldown };
    }

    const { code, canResend } = await createOTPCode(userId);

    if (!canResend) {
      return { success: false, error: "Please wait before requesting new code" };
    }

    const sent = await sendEmail({
      to: email,
      subject: "OVK Miner Admin - Verification Code",
      html: generateOTPEmailHTML(code),
    });

    if (!sent) {
      return { success: false, error: "Failed to send verification email" };
    }

    return { success: true };
  } catch (err) {
    console.error("Admin resend OTP error:", err);
    return { success: false, error: "Server error" };
  }
}

export async function adminLogout() {
  await clearAdminSession();
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

export async function getPlayers(page: number = 1, search: string = "") {
  const session = await getAdminSession();
  if (!session) {
    throw new Error("Unauthorized");
  }

  const serviceSupabase = getServiceSupabase();
  const pageSize = 20;
  const offset = (page - 1) * pageSize;

  const baseColumns = "id, username, balance_ovk, office_slots, role, is_banned, banned_at, ban_reason, created_at, updated_at";
  const term = String(search ?? "").trim().slice(0, 64).replace(/[,()%*\\]/g, "");
  const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term);

  const runQuery = (columns: string) => {
    let query = serviceSupabase.from("profiles").select(columns, { count: "exact" });
    if (term) {
      query = isId ? query.or(`username.ilike.%${term}%,id.eq.${term}`) : query.ilike("username", `%${term}%`);
    }
    return query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);
  };

  const full = await runQuery(`${baseColumns}, player_level, exp, parts, prestige_level, cooling_level`);
  const extended = full.error ? await runQuery(`${baseColumns}, player_level, exp`) : full;
  const { data, error, count } = extended.error ? await runQuery(baseColumns) : extended;

  if (error) {
    throw new Error("Failed to fetch players");
  }

  return {
    players: ((data ?? []) as unknown as Array<{
      id: string;
      username: string | null;
      balance_ovk: number;
      office_slots: number;
      role: string;
      is_banned: boolean;
      banned_at: string | null;
      ban_reason: string | null;
      created_at: string;
      updated_at: string;
      player_level?: number | null;
      exp?: number | null;
      parts?: number | null;
      prestige_level?: number | null;
      cooling_level?: number | null;
    }>),
    total: count || 0,
    page,
    pageSize,
    totalPages: Math.ceil((count || 0) / pageSize),
  };
}

export async function getAdminUserId(): Promise<string | null> {
  const session = await getAdminSession();
  return session?.userId || null;
}

export async function banPlayer(
  playerId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  if (session.userId === playerId) {
    return { success: false, error: "Cannot ban yourself" };
  }

  const serviceSupabase = getServiceSupabase();

  const { data: targetProfile } = await serviceSupabase
    .from("profiles")
    .select("role")
    .eq("id", playerId)
    .single();

  if (targetProfile?.role === "admin") {
    return { success: false, error: "Cannot ban another admin" };
  }

  const { error } = await serviceSupabase
    .from("profiles")
    .update({
      is_banned: true,
      banned_at: new Date().toISOString(),
      ban_reason: reason || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", playerId);

  if (error) {
    return { success: false, error: "Failed to ban player" };
  }

  revalidatePath("/admin");
  return { success: true };
}

export async function unbanPlayer(
  playerId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  const serviceSupabase = getServiceSupabase();

  const { error } = await serviceSupabase
    .from("profiles")
    .update({
      is_banned: false,
      banned_at: null,
      ban_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", playerId);

  if (error) {
    return { success: false, error: "Failed to unban player" };
  }

  revalidatePath("/admin");
  return { success: true };
}

export async function updatePlayerBalance(
  playerId: string,
  newBalance: number
): Promise<{ success: boolean; error?: string }> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  if (newBalance < 0) {
    return { success: false, error: "Balance cannot be negative" };
  }

  const serviceSupabase = getServiceSupabase();

  const { error } = await serviceSupabase
    .from("profiles")
    .update({ balance_ovk: newBalance, updated_at: new Date().toISOString() })
    .eq("id", playerId);

  if (error) {
    return { success: false, error: "Failed to update balance" };
  }

  revalidatePath("/admin");
  return { success: true };
}

export async function updatePlayerSlots(
  playerId: string,
  newSlots: number
): Promise<{ success: boolean; error?: string }> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  if (newSlots < 1 || newSlots > 100) {
    return { success: false, error: "Slots must be between 1 and 100" };
  }

  const serviceSupabase = getServiceSupabase();

  const racks = getRackCount({ office_slots: newSlots });
  const withRacks = await serviceSupabase
    .from("profiles")
    .update({
      office_slots: racks * SLOTS_PER_RACK,
      rack_count: racks,
      updated_at: new Date().toISOString(),
    })
    .eq("id", playerId);
  const { error } = withRacks.error
    ? await serviceSupabase
        .from("profiles")
        .update({ office_slots: newSlots, updated_at: new Date().toISOString() })
        .eq("id", playerId)
    : withRacks;

  if (error) {
    return { success: false, error: "Failed to update slots" };
  }

  revalidatePath("/admin");
  return { success: true };
}

export async function checkAdminAccess(): Promise<boolean> {
  const session = await getAdminSession();
  return !!session;
}

function describeGameSettingsError(code: string | undefined): string {
  if (code === "42P01" || code === "PGRST205") {
    return "Table 'game_settings' missing. Run supabase/game-settings-migration.sql.";
  }
  if (code === "42501") {
    return "Permission denied on game_settings. Check service key / grants.";
  }
  if (code === "42703" || code === "PGRST204") {
    return "game_settings: не хватает колонки. Выполните supabase/rooms-social-migration.sql.";
  }
  return `Database error (${code || "unknown"}). Check server logs.`;
}

export async function getMusicConfig(): Promise<(IMusicConfig & { error?: string }) | null> {
  const session = await getAdminSession();
  if (!session) {
    return null;
  }

  const serviceSupabase = getServiceSupabase();
  const { data, error } = await serviceSupabase
    .from("game_settings")
    .select("value")
    .eq("key", "music_config")
    .maybeSingle();

  if (error) {
    console.error("MUSIC_CONFIG_READ_ERROR:", {
      table: "game_settings",
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    return { ...DEFAULT_MUSIC_CONFIG, error: describeGameSettingsError(error.code) };
  }

  return parseMusicConfig(data?.value);
}

export async function updateMusicConfig(
  preset: string,
  customUrl: string
): Promise<{ success: boolean; error?: string; config?: IMusicConfig }> {
  try {
    const session = await getAdminSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    const validation = validateMusicConfigInput(preset, customUrl);
    if (!validation.ok) {
      return { success: false, error: validation.error };
    }

    const serviceSupabase = getServiceSupabase();
    const payload = JSON.stringify(validation.config);
    const missingColumn = (code: string | undefined) => code === "42703" || code === "PGRST204";
    let { data, error } = await serviceSupabase
      .from("game_settings")
      .upsert(
        {
          key: "music_config",
          value: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      )
      .select("value")
      .single();

    if (error && missingColumn(error.code)) {
      const retry = await serviceSupabase
        .from("game_settings")
        .upsert({ key: "music_config", value: payload }, { onConflict: "key" })
        .select("value")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error && missingColumn(error.code)) {
      const updated = await serviceSupabase.from("game_settings").update({ value: payload }).eq("key", "music_config").select("value");
      if (!updated.error && Array.isArray(updated.data) && updated.data.length > 0) {
        data = updated.data[0];
        error = null;
      } else if (!updated.error) {
        const inserted = await serviceSupabase.from("game_settings").insert({ key: "music_config", value: payload }).select("value").single();
        data = inserted.data;
        error = inserted.error;
      } else {
        error = updated.error;
      }
    }

    if (error) {
      console.error("MUSIC_CONFIG_WRITE_ERROR:", {
        table: "game_settings",
        adminId: session.userId,
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return { success: false, error: describeGameSettingsError(error.code) };
    }

    revalidatePath("/admin");
    return { success: true, config: parseMusicConfig(data?.value) };
  } catch (err) {
    console.error("MUSIC_CONFIG_UPDATE_ERROR:", {
      error: err instanceof Error ? err.message : String(err),
    });
    return { success: false, error: "SERVER_ERROR: " + (err instanceof Error ? err.message : "Check logs") };
  }
}
