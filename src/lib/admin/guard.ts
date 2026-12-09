import { getAdminSession, type AdminSession } from "./session";
import { getServiceSupabase } from "./service";

export async function getVerifiedAdmin(): Promise<AdminSession | null> {
  const session = await getAdminSession();
  if (!session) return null;
  try {
    const { data, error } = await getServiceSupabase()
      .from("profiles")
      .select("role, is_banned")
      .eq("id", session.userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { role?: string | null; is_banned?: boolean | null };
    if (row.role !== "admin" || row.is_banned) return null;
    return session;
  } catch {
    return null;
  }
}
