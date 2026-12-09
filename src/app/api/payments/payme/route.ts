import { NextResponse } from "next/server";
import { toMinorUnits, verifyPaymeAuth } from "@/lib/donate/gateways";
import { completeOrder, findOrderByTx, getOrder, listOrdersByMeta, revokeOrder, updateOrder } from "@/lib/donate/server";
import type { IDonateOrder } from "@/lib/donate/catalog";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 12 * 60 * 60 * 1000;

interface IPaymeTx {
  id: string;
  time: number;
  create_time: number;
  perform_time: number;
  cancel_time: number;
  state: number;
  reason: number | null;
}

type TRpcId = string | number | null;

class PaymeError extends Error {
  constructor(public code: number, message: string, public data?: string) {
    super(message);
  }
}

function reply(id: TRpcId, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id, result });
}

function replyError(id: TRpcId, code: number, message: string, data?: string) {
  return NextResponse.json({
    jsonrpc: "2.0",
    id,
    error: { code, message: { ru: message, uz: message, en: message }, data },
  });
}

function paymeOf(order: IDonateOrder): IPaymeTx | null {
  const raw = order.metadata?.payme;
  return raw && typeof raw === "object" ? (raw as IPaymeTx) : null;
}

async function orderForAccount(params: Record<string, unknown>): Promise<IDonateOrder> {
  const account = (params.account ?? {}) as Record<string, unknown>;
  const orderId = String(account.order_id ?? "");
  const order = await getOrder(orderId);
  if (!order || order.provider !== "payme" || order.currency !== "UZS") {
    throw new PaymeError(-31050, "Заказ не найден", "order_id");
  }
  if (order.status === "paid") throw new PaymeError(-31051, "Заказ уже оплачен", "order_id");
  if (order.status !== "pending") throw new PaymeError(-31052, "Заказ отменён", "order_id");
  if (Number(params.amount) !== toMinorUnits(order.amount)) {
    throw new PaymeError(-31001, "Неверная сумма");
  }
  return order;
}

async function txOrder(params: Record<string, unknown>): Promise<{ order: IDonateOrder; tx: IPaymeTx }> {
  const id = String(params.id ?? "");
  const order = id ? await findOrderByTx("payme", id) : null;
  const tx = order ? paymeOf(order) : null;
  if (!order || !tx || tx.id !== id) throw new PaymeError(-31003, "Транзакция не найдена");
  return { order, tx };
}

async function saveTx(order: IDonateOrder, tx: IPaymeTx) {
  await updateOrder(order.id, { provider_tx_id: tx.id, metadata: { payme: tx } });
}

async function cancelTx(order: IDonateOrder, tx: IPaymeTx, reason: number): Promise<IPaymeTx> {
  const wasPerformed = tx.state === 2;
  const next: IPaymeTx = { ...tx, state: wasPerformed ? -2 : -1, cancel_time: Date.now(), reason };
  await saveTx(order, next);
  await revokeOrder(order.id, `payme:${reason}`);
  return next;
}

function txView(order: IDonateOrder, tx: IPaymeTx) {
  return {
    create_time: tx.create_time,
    perform_time: tx.perform_time,
    cancel_time: tx.cancel_time,
    transaction: String(order.order_no),
    state: tx.state,
    reason: tx.reason,
  };
}

async function handle(method: string, params: Record<string, unknown>) {
  switch (method) {
    case "CheckPerformTransaction": {
      const order = await orderForAccount(params);
      const tx = paymeOf(order);
      if (tx && tx.state === 1) throw new PaymeError(-31052, "По заказу уже есть активная транзакция", "order_id");
      return { allow: true };
    }
    case "CreateTransaction": {
      const id = String(params.id ?? "");
      if (!id) throw new PaymeError(-31050, "Нет id транзакции", "order_id");
      const existing = await findOrderByTx("payme", id);
      const existingTx = existing ? paymeOf(existing) : null;
      if (existing && existingTx && existingTx.id === id) {
        if (existingTx.state !== 1) throw new PaymeError(-31008, "Транзакция не может быть выполнена");
        if (Date.now() - existingTx.create_time > TIMEOUT_MS) {
          await cancelTx(existing, existingTx, 4);
          throw new PaymeError(-31008, "Транзакция просрочена");
        }
        return { create_time: existingTx.create_time, transaction: String(existing.order_no), state: 1 };
      }
      const order = await orderForAccount(params);
      const current = paymeOf(order);
      if (current && current.state === 1 && current.id !== id) {
        throw new PaymeError(-31052, "По заказу уже есть активная транзакция", "order_id");
      }
      const tx: IPaymeTx = {
        id,
        time: Number(params.time) || Date.now(),
        create_time: Date.now(),
        perform_time: 0,
        cancel_time: 0,
        state: 1,
        reason: null,
      };
      await saveTx(order, tx);
      return { create_time: tx.create_time, transaction: String(order.order_no), state: 1 };
    }
    case "PerformTransaction": {
      const { order, tx } = await txOrder(params);
      if (tx.state === 2) return { transaction: String(order.order_no), perform_time: tx.perform_time, state: 2 };
      if (tx.state !== 1) throw new PaymeError(-31008, "Транзакция отменена");
      if (Date.now() - tx.create_time > TIMEOUT_MS) {
        await cancelTx(order, tx, 4);
        throw new PaymeError(-31008, "Транзакция просрочена");
      }
      await completeOrder(order.id, tx.id);
      const next: IPaymeTx = { ...tx, state: 2, perform_time: Date.now() };
      await saveTx(order, next);
      return { transaction: String(order.order_no), perform_time: next.perform_time, state: 2 };
    }
    case "CancelTransaction": {
      const { order, tx } = await txOrder(params);
      if (tx.state < 0) return { transaction: String(order.order_no), cancel_time: tx.cancel_time, state: tx.state };
      const next = await cancelTx(order, tx, Number(params.reason) || 0);
      return { transaction: String(order.order_no), cancel_time: next.cancel_time, state: next.state };
    }
    case "CheckTransaction": {
      const { order, tx } = await txOrder(params);
      return txView(order, tx);
    }
    case "GetStatement": {
      const from = Number(params.from);
      const to = Number(params.to);
      if (!Number.isFinite(from) || !Number.isFinite(to)) throw new PaymeError(-32602, "Некорректный период");
      const orders = await listOrdersByMeta("payme", new Date(from - TIMEOUT_MS).toISOString(), new Date(to + TIMEOUT_MS).toISOString());
      const transactions = orders
        .map((order) => ({ order, tx: paymeOf(order) }))
        .filter((r): r is { order: IDonateOrder; tx: IPaymeTx } => Boolean(r.tx) && r.tx!.time >= from && r.tx!.time <= to)
        .map(({ order, tx }) => ({
          id: tx.id,
          time: tx.time,
          amount: toMinorUnits(order.amount),
          account: { order_id: order.id },
          ...txView(order, tx),
        }));
      return { transactions };
    }
    default:
      throw new PaymeError(-32601, "Метод не найден");
  }
}

export async function POST(request: Request) {
  let payload: { id?: TRpcId; method?: string; params?: Record<string, unknown> } = {};
  try {
    payload = await request.json();
  } catch {
    return replyError(null, -32700, "Ошибка разбора JSON");
  }
  const id = payload.id ?? null;
  if (!verifyPaymeAuth(request.headers.get("authorization"))) {
    return replyError(id, -32504, "Недостаточно привилегий");
  }
  try {
    const result = await handle(String(payload.method ?? ""), payload.params ?? {});
    return reply(id, result);
  } catch (err) {
    if (err instanceof PaymeError) return replyError(id, err.code, err.message, err.data);
    console.error("PAYME_ERROR:", err instanceof Error ? err.message : String(err));
    return replyError(id, -32400, "Системная ошибка");
  }
}
