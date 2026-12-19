"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminClient } from "@/lib/auth/admin";
import { notifyOrder } from "@/lib/email/notify";
import { getSessionUser } from "@/lib/auth/session";
import {
  getMpOrder,
  MpError,
  paymentsEnabled,
  recordPayment,
  refundMpOrder,
  voidOpenCharges,
} from "@/lib/payments/mercadopago";
import type { Enums } from "@/lib/supabase/database.types";

export type ActionResult = { error?: string; notice?: string };

const orderId = z.uuid();
// Carrier tracking codes (Correios: AA123456789BR; others vary), normalized to upper case.
const tracking = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{5,40}$/, "Código de rastreio inválido.");
const step = z.discriminatedUnion("to", [
  z.object({ to: z.literal("preparing") }),
  // Local courier and pickup orders have no tracking code (the database requires one for carriers).
  z.object({ to: z.literal("shipped"), tracking: z.union([z.literal(""), tracking]).optional() }),
  z.object({ to: z.literal("delivered") }),
  z.object({ to: z.literal("canceled") }),
]);
const REFUNDABLE: Enums<"order_status">[] = ["paid", "preparing", "shipped", "delivered"];

function refresh(id: string) {
  revalidatePath(`/admin/pedidos/${id}`);
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin");
}

/**
 * Moves an order along its fulfilment steps. The SQL state machine is the authority: it rejects
 * skipped steps, shipping without tracking and canceling anything already paid (that is a refund).
 */
export async function advanceOrder(id: string, input: unknown): Promise<ActionResult> {
  const supabase = await adminClient();
  const parsed = step.safeParse(input);
  if (!supabase || !orderId.safeParse(id).success) return { error: "Acesso negado. Entre de novo no painel." };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  const change = parsed.data;
  const values =
    change.to === "shipped" && change.tracking
      ? { status: change.to, shipping_tracking_code: change.tracking }
      : { status: change.to };
  const { data, error } = await supabase.from("orders").update(values).eq("id", id).select("id");
  if (error || !data?.length)
    return { error: "Não foi possível mudar o status. Atualize a página e confira o pedido." };
  if (change.to === "canceled") await voidOpenCharges(supabase, id);
  if (change.to === "shipped") notifyOrder("shipped", id);
  refresh(id);
  return {};
}

export async function saveOrderNotes(id: string, notes: unknown): Promise<ActionResult> {
  const supabase = await adminClient();
  const parsed = z.string().trim().max(500).safeParse(notes);
  if (!supabase || !orderId.safeParse(id).success) return { error: "Acesso negado. Entre de novo no painel." };
  if (!parsed.success) return { error: "Use no máximo 500 caracteres." };

  // Admin-only table (order_notes): the customer can read their own order row, not these notes.
  let failed: boolean;
  if (!parsed.data) {
    failed = !!(await supabase.from("order_notes").delete().eq("order_id", id)).error;
  } else {
    const updated = await supabase.from("order_notes").update({ notes: parsed.data }).eq("order_id", id).select("id");
    failed =
      !!updated.error ||
      (!updated.data.length && !!(await supabase.from("order_notes").insert({ order_id: id, notes: parsed.data })).error);
  }
  if (failed) return { error: "Não foi possível salvar as observações." };
  refresh(id);
  return { notice: "Observações salvas." };
}

/**
 * Full refund at Mercado Pago. The order turns "refunded" through record_payment once the gateway
 * confirms (now, or later by webhook); stock returns automatically if it had not shipped.
 */
export async function refundOrder(id: string): Promise<ActionResult> {
  const supabase = await adminClient();
  if (!supabase || !orderId.safeParse(id).success) return { error: "Acesso negado. Entre de novo no painel." };
  if (!paymentsEnabled()) return { error: "Os pagamentos não estão configurados." };

  const { data: order } = await supabase.from("orders").select("status, gateway_payment_id").eq("id", id).maybeSingle();
  if (!order?.gateway_payment_id || !REFUNDABLE.includes(order.status)) {
    return { error: "Este pedido não tem pagamento aprovado para estornar." };
  }

  try {
    console.info("admin refund requested", { orderId: id, adminId: (await getSessionUser())?.id });
    await refundMpOrder(order.gateway_payment_id);
    const outcome = await recordPayment(await getMpOrder(order.gateway_payment_id));
    refresh(id);
    return {
      notice:
        outcome === "refunded"
          ? "Reembolso feito. O valor volta ao cliente pelo mesmo meio de pagamento."
          : "Reembolso pedido ao Mercado Pago. O status muda aqui quando ele confirmar.",
    };
  } catch (err) {
    console.error("admin refund failed", err);
    return {
      error:
        // 422: usually the account balance is short of the full amount (the gateway fee was already taken
        // from what came in), or the charge was not released for refunds yet.
        err instanceof MpError && err.status === 422
          ? "O Mercado Pago recusou: o reembolso devolve o valor cheio, e a taxa já foi descontada do saldo. Confira se a conta do Mercado Pago tem saldo para cobrir o valor e tente de novo."
          : err instanceof MpError && err.status < 500
            ? "O Mercado Pago recusou o reembolso. Confira o pagamento no painel do Mercado Pago."
            : "O Mercado Pago não respondeu. Tente de novo em instantes.",
    };
  }
}

/**
 * Hides a canceled or refunded order from the lists, or brings it back. Owner only: the database
 * checks it again (archive_order) and refuses orders whose money was kept, which are sales records.
 */
export async function archiveOrder(id: string, archive: boolean): Promise<ActionResult> {
  const supabase = await adminClient();
  if (!supabase || !orderId.safeParse(id).success) return { error: "Acesso negado. Entre de novo no painel." };
  const { data, error } = await supabase.rpc("archive_order", { p_order_id: id, p_archive: archive });
  if (error) return { error: "Só a conta dona da loja pode arquivar pedidos." };
  if (!data) return { error: "Só pedidos cancelados ou reembolsados podem ser arquivados." };
  refresh(id);
  revalidatePath("/conta");
  return { notice: archive ? "Pedido arquivado." : "Pedido de volta às listas." };
}

const SWAP_ERRORS: Record<string, string> = {
  order_closed: "Este pedido já saiu ou foi encerrado: não dá mais para trocar itens.",
  same_variant: "Escolha um produto diferente do atual.",
  already_in_order: "Esse produto já está no pedido.",
  unavailable: "Esse produto não está à venda.",
  price_differs: "Só dá para trocar por um produto do mesmo preço.",
  insufficient_stock: "Não há estoque suficiente desse produto.",
  not_found: "Item não encontrado. Atualize a página.",
};

/** Swaps an item for another variant at the same price; the database checks every rule again. */
export async function swapOrderItem(id: string, itemId: string, variantId: string): Promise<ActionResult> {
  const supabase = await adminClient();
  if (!supabase || ![id, itemId, variantId].every((value) => orderId.safeParse(value).success)) {
    return { error: "Acesso negado. Entre de novo no painel." };
  }
  const { data, error } = await supabase.rpc("swap_order_item", { p_item_id: itemId, p_variant_id: variantId });
  if (error) return { error: "Não foi possível trocar o item. Atualize a página e tente de novo." };
  if (data !== "ok") return { error: SWAP_ERRORS[data] ?? "Não foi possível trocar o item." };
  refresh(id);
  return { notice: "Item trocado. Estoque e custo do pedido atualizados." };
}

const SHIPPING_OPTIONS = ["moto", "car", "pickup", "pac", "sedex"] as const;
const SHIPPING_ERRORS: Record<string, string> = {
  order_closed: "Este pedido já saiu ou foi encerrado: não dá mais para mudar a entrega.",
  unchanged: "O pedido já está com essa forma de entrega.",
  not_found: "Pedido não encontrado. Atualize a página.",
};

/** Changes how the order travels (the customer asked for it); the amounts stay as charged. */
export async function changeOrderShipping(id: string, option: string): Promise<ActionResult> {
  const supabase = await adminClient();
  const parsed = z.enum(SHIPPING_OPTIONS).safeParse(option);
  if (!supabase || !orderId.safeParse(id).success || !parsed.success) {
    return { error: "Acesso negado. Entre de novo no painel." };
  }
  const { data, error } = await supabase.rpc("change_order_shipping", { p_order_id: id, p_option: parsed.data });
  if (error) return { error: "Não foi possível mudar a entrega. Atualize a página e tente de novo." };
  if (data !== "ok") return { error: SHIPPING_ERRORS[data] ?? "Não foi possível mudar a entrega." };
  refresh(id);
  return { notice: "Forma de entrega alterada." };
}
