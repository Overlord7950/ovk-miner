import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

const ADMIN_COOKIE_NAME = "admin_session";
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters");
  }
  return secret;
}

function signPayload(payload: string): string {
  const hmac = createHmac("sha256", getSecret());
  hmac.update(payload);
  return hmac.digest("hex");
}

function verifySignature(payload: string, signature: string): boolean {
  const expected = signPayload(payload);
  try {
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

export interface AdminSession {
  userId: string;
  email: string;
  expiresAt: number;
}

export async function createAdminSession(
  userId: string,
  email: string
): Promise<void> {
  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const payload = JSON.stringify({ userId, email, expiresAt });
  const signature = signPayload(payload);
  const cookieValue = `${Buffer.from(payload).toString("base64")}.${signature}`;

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(ADMIN_COOKIE_NAME);

  if (!cookie?.value) {
    return null;
  }

  const parts = cookie.value.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, signature] = parts;

  let payload: string;
  try {
    payload = Buffer.from(encodedPayload, "base64").toString("utf-8");
  } catch {
    return null;
  }

  if (!verifySignature(payload, signature)) {
    return null;
  }

  let session: AdminSession;
  try {
    session = JSON.parse(payload);
  } catch {
    return null;
  }

  if (session.expiresAt < Date.now()) {
    return null;
  }

  return session;
}

export async function clearAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function requireAdminSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new Error("Admin session required");
  }
  return session;
}
