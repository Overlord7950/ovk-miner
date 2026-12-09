import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/donate/gateways";
import { completeOrder, getOrder, revokeOrder, updateOrder } from "@/lib/donate/server";

export const dynamic = "force-dynamic";

interface IStripeObject {
  id?: string;
  client_reference_id?: string | null;
  payment_status?: string;
  payment_intent?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  metadata?: Record<string, string> | null;
}

interface IStripeEvent {
  id?: string;
  type?: string;
  data?: { object?: IStripeObject };
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyStripeSignature(raw, request.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  let event: IStripeEvent;
  try {
    event = JSON.parse(raw) as IStripeEvent;
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const obj = event.data?.object ?? {};
  const orderId = obj.metadata?.order_id ?? obj.client_reference_id ?? "";
  const order = await getOrder(orderId);
  if (!order || order.provider !== "visa_mc") {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        if (obj.payment_status && obj.payment_status !== "paid") break;
        if (typeof obj.amount_total === "number" && obj.amount_total !== Math.round(order.amount * 100)) {
          await updateOrder(order.id, { status: "failed", metadata: { stripe_error: "amount_mismatch", stripe_event: event.id } });
          break;
        }
        await completeOrder(order.id, obj.payment_intent ?? obj.id ?? null);
        break;
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        if (order.status === "pending") {
          await updateOrder(order.id, { status: "failed", metadata: { stripe_event: event.type } });
        }
        break;
      }
      case "charge.refunded": {
        if (order.status === "paid") await revokeOrder(order.id, "stripe:refund");
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error("CARD_WEBHOOK_ERROR:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
