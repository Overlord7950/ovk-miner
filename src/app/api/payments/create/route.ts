import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/admin/service";
import { isProviderId, packagePrice, type IDonatePackage, type IPaymentProvider } from "@/lib/donate/catalog";
import {
  clickCheckoutUrl,
  createStripeCheckout,
  isPaymentTestMode,
  paymeCheckoutUrl,
  providerConfigured,
  siteOrigin,
  uzumCheckoutUrl,
} from "@/lib/donate/gateways";
import { completeOrder, updateOrder } from "@/lib/donate/server";

export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export async function POST(request: Request) {
  let body: { packageId?: unknown; provider?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Некорректный запрос");
  }

  const packageId = Number(body.packageId);
  if (!Number.isInteger(packageId) || packageId < 1) return fail("Некорректный пакет");
  if (!isProviderId(body.provider)) return fail("Некорректный способ оплаты");
  const providerId = body.provider;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Необходимо войти в аккаунт", 401);

  const service = getServiceSupabase();

  const { data: profile } = await service.from("profiles").select("is_banned").eq("id", user.id).maybeSingle();
  if (!profile) return fail("Профиль не найден", 404);
  if ((profile as { is_banned?: boolean }).is_banned) return fail("Аккаунт заблокирован", 403);

  const { data: providerRow } = await service.from("payment_providers").select("*").eq("id", providerId).maybeSingle();
  const provider = providerRow as IPaymentProvider | null;
  if (!provider || !provider.is_enabled) return fail("Этот способ оплаты сейчас недоступен");

  const testMode = isPaymentTestMode();
  if (!testMode && !providerConfigured(providerId)) return fail("Платёжный шлюз не настроен на сервере", 503);

  const { data: pkgRow } = await service.from("donate_packages").select("*").eq("id", packageId).maybeSingle();
  const pkg = pkgRow as IDonatePackage | null;
  if (!pkg || !pkg.is_active) return fail("Пакет не найден");

  const metadata: Record<string, unknown> = { package_title: pkg.title, package_type: pkg.type };
  let amount = packagePrice(pkg, provider.currency);

  if (pkg.type === "season_pass") {
    const { data: season } = await service
      .from("seasons")
      .select("id, pass_price_uzs, pass_price_usd")
      .eq("is_active", true)
      .maybeSingle();
    if (!season) return fail("Сейчас нет активного сезона");
    const s = season as { id: number; pass_price_uzs: number; pass_price_usd: number };
    const { data: progress } = await service
      .from("user_season_progress")
      .select("has_vip_pass")
      .eq("user_id", user.id)
      .eq("season_id", s.id)
      .maybeSingle();
    if ((progress as { has_vip_pass?: boolean } | null)?.has_vip_pass) return fail("VIP-пропуск уже активирован");
    metadata.season_id = s.id;
    amount = Number(provider.currency === "UZS" ? s.pass_price_uzs : s.pass_price_usd);
  }

  if (!(amount > 0)) return fail("Цена пакета в этой валюте не задана");
  if (amount < Number(provider.min_amount)) return fail("Сумма меньше минимальной для этого способа оплаты");

  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await service
    .from("donate_orders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since);
  if ((count ?? 0) >= 15) return fail("Слишком много заказов. Попробуйте через несколько минут", 429);

  const { data: orderRow, error: orderError } = await service
    .from("donate_orders")
    .insert({
      user_id: user.id,
      package_id: pkg.id,
      provider: providerId,
      amount,
      currency: provider.currency,
      status: "pending",
      metadata: { ...metadata, test_mode: testMode },
    })
    .select("id, order_no")
    .single();
  if (orderError || !orderRow) return fail("Не удалось создать заказ", 500);
  const order = orderRow as { id: string; order_no: number };

  const origin = siteOrigin(request);
  const returnUrl = `${origin}/donate?order=${order.id}`;
  const base = { success: true, orderId: order.id, orderNo: order.order_no, amount, currency: provider.currency, provider: providerId };

  try {
    if (testMode) {
      await completeOrder(order.id, `test-${order.order_no}`);
      return NextResponse.json({ ...base, status: "paid", testMode: true });
    }

    let redirectUrl = "";
    if (providerId === "payme") {
      redirectUrl = paymeCheckoutUrl(order.id, amount, returnUrl);
    } else if (providerId === "click") {
      redirectUrl = clickCheckoutUrl(order.id, amount, returnUrl);
    } else if (providerId === "uzum") {
      redirectUrl = uzumCheckoutUrl(order.id, order.order_no, amount, returnUrl);
    } else {
      const session = await createStripeCheckout({
        orderId: order.id,
        title: pkg.title,
        amountUsd: amount,
        successUrl: returnUrl,
        cancelUrl: `${origin}/donate?canceled=${order.id}`,
        email: user.email,
      });
      redirectUrl = session.url;
      await updateOrder(order.id, { provider_tx_id: session.sessionId });
    }
    return NextResponse.json({ ...base, status: "pending", redirectUrl });
  } catch (err) {
    await updateOrder(order.id, { status: "failed", metadata: { error: err instanceof Error ? err.message : "gateway" } }).catch(() => undefined);
    return fail(err instanceof Error ? err.message : "Ошибка платёжного шлюза", 502);
  }
}
