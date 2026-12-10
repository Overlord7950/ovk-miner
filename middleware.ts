import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { createHmac, timingSafeEqual } from "crypto";

const protectedRoutes = ["/office", "/shop", "/missions", "/donate", "/pass", "/market"];
const authRoutes = ["/login", "/register"];
const adminRoutes = ["/admin"];
const adminPublicRoutes = ["/admin/login"];

function verifyAdminSession(cookieValue: string): boolean {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) return false;

  const parts = cookieValue.split(".");
  if (parts.length !== 2) return false;

  const [encodedPayload, signature] = parts;

  let payload: string;
  try {
    payload = Buffer.from(encodedPayload, "base64").toString("utf-8");
  } catch {
    return false;
  }

  const hmac = createHmac("sha256", secret);
  hmac.update(payload);
  const expected = hmac.digest("hex");

  try {
    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return false;
    }
  } catch {
    return false;
  }

  try {
    const session = JSON.parse(payload);
    if (session.expiresAt < Date.now()) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);
  const { pathname } = request.nextUrl;

  const isAdminRoute = adminRoutes.some((route) => pathname.startsWith(route));
  const isAdminPublic = adminPublicRoutes.some((route) => pathname === route);

  if (isAdminRoute && !isAdminPublic) {
    const adminCookie = request.cookies.get("admin_session")?.value;
    const isValidAdmin = adminCookie && verifyAdminSession(adminCookie);

    if (!isValidAdmin) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
  }

  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );
  const isAuthRoute = authRoutes.some((route) => pathname.startsWith(route));

  const accessToken = request.cookies.get("sb-access-token")?.value;
  const refreshToken = request.cookies.get("sb-refresh-token")?.value;
  const hasSession = accessToken || refreshToken;

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
