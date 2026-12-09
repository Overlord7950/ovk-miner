import { NextResponse } from "next/server";
import { env, toMinorUnits, verifyUzumRequest } from "@/lib/donate/gateways";
import { completeOrder, findOrderByTx, getOrder, revokeOrder, updateOrder } from "@/lib/donate/server";
import type { IDonateOrder } from "@/lib/donate/catalog";

export const dynamic = "force-dynamic";

type TOperation = "check" | "create" | "confirm" | "reverse" | "status";
const OPERATIONS: TOperation[] = ["check", "create", "confirm", "reverse", "status"];

interface IUzumBody {
  operation?: string;
  serviceId?: number | string;
  timestamp?: number;
  transId?: string;
  amount?: number | string;
  params?: Record<string, unknown>;
}

function base(body: IUzumBody) {
  return { serviceId: Number(body.serviceId ?? env("UZUM_SERVICE_ID")) || null, timestamp: Date.now(), transId: body.transId ?? null };
}

function failed(body: IUzumBody, errorCode: string, status = 400) {
  return NextResponse.json({ ...base(body), status: "FAILED", errorCode }, { status });
}

function orderIdOf(body: IUzumBody): string {
  const params = body.params ?? {};
  return String(params.order_id ?? params.orderId ?? params.account ?? "");
}

async function orderByTrans(body: IUzumBody): Promise<IDonateOrder | null> {
  if (body.transId) {
    const byTx = await findOrderByTx("uzum", String(body.transId));
    if (byTx) return byTx;
  }
  const order = await getOrder(orderIdOf(body));
  return order && order.provider === "uzum" ? order : null;
}

function statusOf(order: IDonateOrder): string {
  if (order.status === "paid") return "CONFIRMED";
  if (order.status === "canceled" || order.status === "failed") return "REVERSED";
  return order.provider_tx_id ? "CREATED" : "OK";
}

export async function POST(request: Request) {
  const raw = await request.text();
  let body: IUzumBody;
  try {
    body = JSON.parse(raw) as IUzumBody;
  } catch {
    return failed({}, "10002");
  }
  if (!verifyUzumRequest(raw, request.headers)) {
    return failed(body, "10001", 401);
  }
  if (env("UZUM_SERVICE_ID") && String(body.serviceId ?? "") !== env("UZUM_SERVICE_ID")) {
    return failed(body, "10006");
  }

  const url = new URL(request.url);
  const op = String(url.searchParams.get("op") ?? body.operation ?? "").toLowerCase() as TOperation;
  if (!OPERATIONS.includes(op)) return failed(body, "10003");

  try {
    if (op === "check" || op === "create") {
      const order = await getOrder(orderIdOf(body));
      if (!order || order.provider !== "uzum") return failed(body, "10007");
      if (order.status === "paid") return failed(body, "10008");
      if (order.status !== "pending") return failed(body, "10009");
      if (body.amount !== undefined && Number(body.amount) !== toMinorUnits(order.amount)) return failed(body, "10011");
      if (op === "check") {
        return NextResponse.json({ ...base(body), status: "OK", data: { order_id: { value: order.id }, amount: { value: toMinorUnits(order.amount) } } });
      }
      if (!body.transId) return failed(body, "10002");
      if (order.provider_tx_id && order.provider_tx_id !== String(body.transId)) return failed(body, "10010");
      await updateOrder(order.id, { provider_tx_id: String(body.transId), metadata: { uzum: { transId: body.transId, created_at: Date.now() } } });
      return NextResponse.json({ ...base(body), status: "CREATED", transTime: Date.now(), amount: toMinorUnits(order.amount) });
    }

    const order = await orderByTrans(body);
    if (!order) return failed(body, "10014");

    if (op === "confirm") {
      if (order.status === "canceled" || order.status === "failed") return failed(body, "10015");
      await completeOrder(order.id, String(body.transId ?? order.provider_tx_id ?? ""));
      return NextResponse.json({ ...base(body), status: "CONFIRMED", confirmTime: Date.now() });
    }
    if (op === "reverse") {
      await revokeOrder(order.id, "uzum:reverse");
      return NextResponse.json({ ...base(body), status: "REVERSED", reverseTime: Date.now() });
    }
    return NextResponse.json({ ...base(body), status: statusOf(order) });
  } catch (err) {
    console.error("UZUM_ERROR:", err instanceof Error ? err.message : String(err));
    return failed(body, "99999", 500);
  }
}
