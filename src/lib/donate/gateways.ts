import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { TPaymentProviderId } from "./catalog";

export function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function isPaymentTestMode(): boolean {
  return env("PAYMENT_TEST_MODE").toLowerCase() === "true";
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export function md5(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function siteOrigin(request: Request): string {
  const configured = env("NEXT_PUBLIC_SITE_URL").replace(/\/+$/, "");
  if (configured) return configured;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  if (forwardedHost) return `${proto}://${forwardedHost}`;
  return new URL(request.url).origin;
}

export function providerConfigured(provider: TPaymentProviderId): boolean {
  switch (provider) {
    case "payme":
      return Boolean(env("PAYME_MERCHANT_ID") && env("PAYME_MERCHANT_KEY"));
    case "click":
      return Boolean(env("CLICK_SERVICE_ID") && env("CLICK_MERCHANT_ID") && env("CLICK_SECRET_KEY"));
    case "uzum":
      return Boolean(env("UZUM_SERVICE_ID") && env("UZUM_SECRET_KEY"));
    case "visa_mc":
      return Boolean(env("STRIPE_SECRET_KEY"));
  }
}

export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export function paymeCheckoutUrl(orderId: string, amountUzs: number, returnUrl: string): string {
  const base = env("PAYME_CHECKOUT_URL") || "https://checkout.paycom.uz";
  const params = `m=${env("PAYME_MERCHANT_ID")};ac.order_id=${orderId};a=${toMinorUnits(amountUzs)};c=${returnUrl}`;
  return `${base.replace(/\/+$/, "")}/${Buffer.from(params, "utf8").toString("base64")}`;
}

export function verifyPaymeAuth(header: string | null): boolean {
  const key = env("PAYME_MERCHANT_KEY");
  if (!key || !header || !header.startsWith("Basic ")) return false;
  let decoded = "";
  try {
    decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return false;
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) return false;
  return decoded.slice(0, sep) === "Paycom" && safeEqual(decoded.slice(sep + 1), key);
}

export function clickCheckoutUrl(orderId: string, amountUzs: number, returnUrl: string): string {
  const url = new URL(env("CLICK_CHECKOUT_URL") || "https://my.click.uz/services/pay");
  url.searchParams.set("service_id", env("CLICK_SERVICE_ID"));
  url.searchParams.set("merchant_id", env("CLICK_MERCHANT_ID"));
  url.searchParams.set("amount", amountUzs.toFixed(2));
  url.searchParams.set("transaction_param", orderId);
  url.searchParams.set("return_url", returnUrl);
  return url.toString();
}

export interface IClickParams {
  click_trans_id: string;
  service_id: string;
  click_paydoc_id: string;
  merchant_trans_id: string;
  merchant_prepare_id: string;
  amount: string;
  action: string;
  error: string;
  error_note: string;
  sign_time: string;
  sign_string: string;
}

export function readClickParams(form: URLSearchParams): IClickParams {
  const get = (key: string) => (form.get(key) ?? "").trim();
  return {
    click_trans_id: get("click_trans_id"),
    service_id: get("service_id"),
    click_paydoc_id: get("click_paydoc_id"),
    merchant_trans_id: get("merchant_trans_id"),
    merchant_prepare_id: get("merchant_prepare_id"),
    amount: get("amount"),
    action: get("action"),
    error: get("error"),
    error_note: get("error_note"),
    sign_time: get("sign_time"),
    sign_string: get("sign_string").toLowerCase(),
  };
}

export function clickSign(p: IClickParams, withPrepareId: boolean): string {
  const parts = [p.click_trans_id, p.service_id, env("CLICK_SECRET_KEY"), p.merchant_trans_id];
  if (withPrepareId) parts.push(p.merchant_prepare_id);
  parts.push(p.amount, p.action, p.sign_time);
  return md5(parts.join(""));
}

export function verifyClickSign(p: IClickParams, withPrepareId: boolean): boolean {
  if (!env("CLICK_SECRET_KEY") || !p.sign_string) return false;
  if (env("CLICK_SERVICE_ID") && p.service_id !== env("CLICK_SERVICE_ID")) return false;
  return safeEqual(clickSign(p, withPrepareId), p.sign_string);
}

export function uzumCheckoutUrl(orderId: string, orderNo: number, amountUzs: number, returnUrl: string): string {
  const url = new URL(env("UZUM_CHECKOUT_URL") || "https://www.uzumbank.uz/open-service");
  url.searchParams.set("serviceId", env("UZUM_SERVICE_ID"));
  url.searchParams.set("orderId", orderId);
  url.searchParams.set("orderNo", String(orderNo));
  url.searchParams.set("amount", String(toMinorUnits(amountUzs)));
  url.searchParams.set("returnUrl", returnUrl);
  return url.toString();
}

export function verifyUzumRequest(rawBody: string, headers: Headers): boolean {
  const secret = env("UZUM_SECRET_KEY");
  if (!secret) return false;
  const signature = (headers.get("x-signature") ?? headers.get("x-uzum-signature") ?? "").trim().toLowerCase();
  if (signature) {
    return safeEqual(hmacSha256Hex(secret, rawBody), signature);
  }
  const auth = headers.get("authorization") ?? "";
  if (!auth.startsWith("Basic ")) return false;
  let decoded = "";
  try {
    decoded = Buffer.from(auth.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return false;
  }
  return safeEqual(decoded, `${env("UZUM_SERVICE_ID")}:${secret}`);
}

export async function createStripeCheckout(params: {
  orderId: string;
  title: string;
  amountUsd: number;
  successUrl: string;
  cancelUrl: string;
  email?: string | null;
}): Promise<{ url: string; sessionId: string }> {
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", params.successUrl);
  body.set("cancel_url", params.cancelUrl);
  body.set("client_reference_id", params.orderId);
  body.set("metadata[order_id]", params.orderId);
  body.set("payment_intent_data[metadata][order_id]", params.orderId);
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", "usd");
  body.set("line_items[0][price_data][unit_amount]", String(toMinorUnits(params.amountUsd)));
  body.set("line_items[0][price_data][product_data][name]", params.title);
  if (params.email) body.set("customer_email", params.email);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { id?: string; url?: string; error?: { message?: string } } | null;
  if (!res.ok || !json?.url || !json.id) {
    throw new Error(json?.error?.message ?? "Stripe не создал платёжную сессию");
  }
  return { url: json.url, sessionId: json.id };
}

export function verifyStripeSignature(rawBody: string, header: string | null, toleranceSec = 300): boolean {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !header) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.split("=", 2).map((s) => s.trim());
    if (key === "t") timestamp = value;
    if (key === "v1" && value) signatures.push(value);
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false;
  const expected = hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  return signatures.some((sig) => safeEqual(sig, expected));
}
