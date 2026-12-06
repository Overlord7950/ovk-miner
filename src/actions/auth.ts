"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

interface AuthResult {
  success: boolean;
  error?: string;
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const username = formData.get("username") as string | null;

  if (!email || !password) {
    return { success: false, error: "Email и пароль обязательны" };
  }

  if (password.length < 6) {
    return { success: false, error: "Пароль должен быть минимум 6 символов" };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: username || email.split("@")[0],
      },
    },
  });

  if (error) {
    console.error("SignUp error:", error);
    return { success: false, error: error.message };
  }

  if (!data.user) {
    return { success: false, error: "Не удалось создать аккаунт" };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { success: false, error: "Email и пароль обязательны" };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    console.error("SignIn error:", error);
    if (error.message.includes("Invalid login credentials")) {
      return { success: false, error: "Неверный email или пароль" };
    }
    if (error.message.includes("Email not confirmed")) {
      return { success: false, error: "Email не подтверждён. Проверьте почту." };
    }
    return { success: false, error: error.message };
  }

  if (!data.user) {
    return { success: false, error: "Не удалось войти" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_banned, ban_reason")
    .eq("id", data.user.id)
    .single();

  if (profile?.is_banned) {
    await supabase.auth.signOut();
    const reason = profile.ban_reason ? `: ${profile.ban_reason}` : "";
    return { success: false, error: `Аккаунт заблокирован${reason}` };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
