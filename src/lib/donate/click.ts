import { NextResponse } from "next/server";
import { readClickParams, verifyClickSign, type IClickParams } from "./gateways";
import { completeOrder, getOrder, revokeOrder, updateOrder } from "./server";

type TStage = "prepare" | "complete";

async function readParams(request: Request): Promise<IClickParams> {
  const raw = await request.text();
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    try {
      const json = JSON.parse(raw) as Record<string, unknown>;
      const form = new URLSearchParams();
      for (const [k, v] of Object.entries(json)) form.set(k, String(v ?? ""));
      return readClickParams(form);
    } catch {
      return readClickParams(new URLSearchParams());
    }
  }
  return readClickParams(new URLSearchParams(raw));
}

function answer(p: IClickParams, stage: TStage, error: number, note: string, localId?: number) {
  const body: Record<string, unknown> = {
    click_trans_id: p.click_trans_id,
    merchant_trans_id: p.merchant_trans_id,
    error,
    error_note: note,
  };
  if (stage === "prepare") body.merchant_prepare_id = localId ?? null;
  else body.merchant_confirm_id = localId ?? null;
  return NextResponse.json(body);
}

export async function handleClick(request: Request, stage: TStage) {
  const p = await readParams(request);
  if (!p.click_trans_id || !p.merchant_trans_id || !p.sign_string) {
    return answer(p, stage, -8, "Error in request from click");
  }
  if (!verifyClickSign(p, stage === "complete")) {
    return answer(p, stage, -1, "SIGN CHECK FAILED!");
  }
  if (p.action !== (stage === "prepare" ? "0" : "1")) {
    return answer(p, stage, -3, "Action not found");
  }

  const order = await getOrder(p.merchant_trans_id);
  if (!order || order.provider !== "click") {
    return answer(p, stage, -5, "User does not exist");
  }
  if (Math.abs(Number(p.amount) - order.amount) > 0.009) {
    return answer(p, stage, -2, "Incorrect parameter amount");
  }

  try {
    if (stage === "prepare") {
      if (order.status === "paid") return answer(p, stage, -4, "Already paid");
      if (order.status !== "pending") return answer(p, stage, -9, "Transaction cancelled");
      await updateOrder(order.id, {
        provider_tx_id: p.click_trans_id,
        metadata: { click: { click_trans_id: p.click_trans_id, click_paydoc_id: p.click_paydoc_id, prepared_at: Date.now() } },
      });
      return answer(p, stage, 0, "Success", order.order_no);
    }

    if (p.merchant_prepare_id !== String(order.order_no)) {
      return answer(p, stage, -6, "Transaction does not exist");
    }
    if (order.status === "paid") return answer(p, stage, -4, "Already paid", order.order_no);
    if (order.status !== "pending") return answer(p, stage, -9, "Transaction cancelled");
    if (Number(p.error) < 0) {
      await revokeOrder(order.id, `click:${p.error}:${p.error_note}`);
      return answer(p, stage, -9, "Transaction cancelled");
    }
    await completeOrder(order.id, p.click_trans_id);
    return answer(p, stage, 0, "Success", order.order_no);
  } catch (err) {
    console.error("CLICK_ERROR:", err instanceof Error ? err.message : String(err));
    return answer(p, stage, -7, "Failed to update user");
  }
}
