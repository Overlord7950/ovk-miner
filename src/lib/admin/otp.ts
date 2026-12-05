import { createHash, randomInt } from "crypto";
import { createClient } from "@supabase/supabase-js";

const OTP_EXPIRY_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60000;

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase service configuration missing");
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function generateOTPCode(): string {
  return String(randomInt(100000, 999999));
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function createOTPCode(userId: string): Promise<{ code: string; canResend: boolean }> {
  const supabase = getServiceClient();

  const { data: existing } = await supabase
    .from("admin_otp_codes")
    .select("created_at")
    .eq("user_id", userId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (existing) {
    const createdAt = new Date(existing.created_at).getTime();
    const elapsed = Date.now() - createdAt;
    if (elapsed < RESEND_COOLDOWN_MS) {
      return { code: "", canResend: false };
    }
  }

  await supabase
    .from("admin_otp_codes")
    .delete()
    .eq("user_id", userId)
    .is("used_at", null);

  const code = generateOTPCode();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  const { error } = await supabase.from("admin_otp_codes").insert({
    user_id: userId,
    code_hash: codeHash,
    expires_at: expiresAt.toISOString(),
    attempts: 0,
  });

  if (error) {
    console.error("OTP insert error:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    if (error.code === "42P01") {
      throw new Error("Table admin_otp_codes not found. Run admin-migration.sql.");
    }
    throw new Error(`OTP error (${error.code || "unknown"}). Check server logs.`);
  }

  return { code, canResend: true };
}

export interface VerifyOTPResult {
  success: boolean;
  error?: string;
  blocked?: boolean;
}

export async function verifyOTPCode(
  userId: string,
  code: string
): Promise<VerifyOTPResult> {
  const supabase = getServiceClient();

  const { data: otpRecord, error } = await supabase
    .from("admin_otp_codes")
    .select("*")
    .eq("user_id", userId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (error || !otpRecord) {
    return { success: false, error: "Code expired or not found" };
  }

  if (otpRecord.attempts >= MAX_ATTEMPTS) {
    return { success: false, error: "Too many attempts", blocked: true };
  }

  const codeHash = hashCode(code);

  if (codeHash !== otpRecord.code_hash) {
    await supabase
      .from("admin_otp_codes")
      .update({ attempts: otpRecord.attempts + 1 })
      .eq("id", otpRecord.id);

    const remaining = MAX_ATTEMPTS - otpRecord.attempts - 1;
    if (remaining <= 0) {
      return { success: false, error: "Too many attempts", blocked: true };
    }
    return { success: false, error: `Invalid code. ${remaining} attempts left` };
  }

  await supabase
    .from("admin_otp_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", otpRecord.id);

  return { success: true };
}

export async function getResendCooldown(userId: string): Promise<number> {
  const supabase = getServiceClient();

  const { data } = await supabase
    .from("admin_otp_codes")
    .select("created_at")
    .eq("user_id", userId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (!data) return 0;

  const createdAt = new Date(data.created_at).getTime();
  const elapsed = Date.now() - createdAt;
  const remaining = RESEND_COOLDOWN_MS - elapsed;

  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}
